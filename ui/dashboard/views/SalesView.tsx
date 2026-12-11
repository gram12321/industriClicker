import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, List, ProgressBar, Text } from 'react-native-paper';
import { colors } from '@/theme';
import type { Inventory } from '@/game/inventory';
import type { Market } from '@/game/market';
import { getResource } from '@/game/resources';
import { ECONOMY_PHASE_SCORES } from '@/game/finance';
import { RESEARCH_PROJECTS, type ResearchChainId, type ResearchLedger, type ResearchProjectDefinition, type ResearchProjectId } from '@/game/research';
import type { ResearchAvailability, SalesOrderAcquisitionStatus } from '@/game/core/stores';
import { calculateSalesOrderEstimatedWaitMinutes, calculateSalesOrderMarketComparison, getSalesCustomerRelationshipLabel, SALES_ACQUISITION_PROTECTION, SALES_CUSTOMER_DOMAIN_PROFILES, SALES_CUSTOMER_TYPE_PROFILES, SALES_ORDER_BID_BONUS_COLOR_MAX_PERCENT, SALES_ORDER_BID_BONUS_COLOR_MIN_PERCENT, SALES_ORDER_LOCAL_COMPARISON_COLOR_MAX_PERCENT, SALES_ORDER_LOCAL_COMPARISON_COLOR_MIN_PERCENT, SALES_ORDER_QUALITY_BONUS_COLOR_MAX_PERCENT, SALES_ORDER_QUALITY_BONUS_COLOR_MIN_PERCENT, type SalesOrders } from '@/game/sales';
import { calculateSalesOrderPrestige, PRESTIGE_SALES_ORDER_PRESENTATION_SCALE } from '@/game/prestige';
import { formatCurrency, formatNumber, getColorClass, normalizeToUnitInterval } from '@/utils';
import { APP_ICONS, ECONOMY_PHASE_ICONS, SALES_CUSTOMER_DOMAIN_ICONS, SALES_CUSTOMER_TYPE_ICONS } from '@/icons';
import { DetailRow } from '@/ui/dashboard/components/DashboardPrimitives';
import { Tooltip, TooltipMaterialIcon, TooltipResourceIcon, TooltipRow, TooltipSection } from '@/ui/dashboard/components/Tooltip';
import { styles } from '@/ui/dashboard/helpers/dashboard.styles';

const SALES_RESEARCH_CHAINS: readonly ResearchChainId[] = ['sales-capacity', 'sales-order-value-limit', 'sales-targeting', 'bid-value', 'relationship-management', 'sales-intelligence', 'local-market-network', 'market-diffusion-network'];

export function SalesView({ companyPrestige, customerPipelineProgress, currentGameTimeMs, economyPhase, fulfillSalesOrder, getResearchAvailability, initialSelectedOrderId, inventory, market, maximumOpenOrders, onOpenCustomer, onOpenCustomerType, onSelectedOrderChange, onWorkspaceChange, rejectSalesOrder, research, salesOrderAcquisition, salesOrders, startResearch }: { companyPrestige: number; customerPipelineProgress: number; currentGameTimeMs: number; economyPhase: 'crash' | 'recession' | 'stable' | 'expansion' | 'boom'; fulfillSalesOrder: (id: string) => boolean; getResearchAvailability: (projectId: ResearchProjectId) => ResearchAvailability; initialSelectedOrderId?: string | null; inventory: Inventory; market: Market; maximumOpenOrders: number; onOpenCustomer: (customerId: string) => void; onOpenCustomerType: (customerType: ReturnType<SalesOrders['getOfferedOrders']>[number]['customerType']) => void; onSelectedOrderChange?: (id: string | null) => void; onWorkspaceChange?: () => void; rejectSalesOrder: (id: string) => boolean; research: ResearchLedger; salesOrderAcquisition: SalesOrderAcquisitionStatus; salesOrders: SalesOrders; startResearch: (projectId: ResearchProjectId) => boolean }) {
  const [page, setPage] = useState<'inbox' | 'order' | 'acquisition' | 'research'>(initialSelectedOrderId ? 'order' : 'inbox');
  const [statusFilter, setStatusFilter] = useState<'offered' | 'fulfilled' | 'rejected' | 'expired'>('offered');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(initialSelectedOrderId ?? null);
  const selectedOrderChangeRef = useRef(onSelectedOrderChange);
  selectedOrderChangeRef.current = onSelectedOrderChange;
  const returnToInbox = () => { setSelectedOrderId(null); selectedOrderChangeRef.current?.(null); setPage('inbox'); };
  const workspaceChangeRef = useRef(onWorkspaceChange);
  workspaceChangeRef.current = onWorkspaceChange;
  useEffect(() => { workspaceChangeRef.current?.(); }, [page, selectedOrderId]);
  useEffect(() => {
    if (page === 'inbox') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { returnToInbox(); return true; });
    return () => subscription.remove();
  }, [page]);
  const openOrders = salesOrders.getOfferedOrders();
  const closedOrders = salesOrders.getCompletedOrders();
  const count = openOrders.length;
  const isAtCapacity = count >= maximumOpenOrders;
  const { hasOfferableResources } = salesOrderAcquisition;
  const acquisition = salesOrderAcquisition;
  const acquisitionProgress = salesOrders.getAcquisitionProgress();
  const firstOffersRemaining = Math.max(0, SALES_ACQUISITION_PROTECTION.earlyOfferCount - acquisitionProgress.generatedOffers);
  const nextFirstOfferGuaranteeMinutes = formatNumber((acquisitionProgress.generatedOffers + 1) * SALES_ACQUISITION_PROTECTION.earlyDeadlineStepMs / 60_000, { smartDecimals: true });
  const protectionInfo = <>
    <TooltipSection title="Current adjustment">
      <TooltipRow label="Offer balance" monospaced value={formatNumber(acquisitionProgress.balance, { smartDecimals: true })} />
      <TooltipRow label="Luck adjustment" tone="positive" value={`${formatNumber(acquisition.balanceMultiplier * 100, { smartDecimals: true })}%`} />
    </TooltipSection>
    <TooltipSection title="Guarantees">
      <TooltipRow label="First offers" value={firstOffersRemaining > 0 ? `${firstOffersRemaining} remaining · next in ${nextFirstOfferGuaranteeMinutes} min` : 'Complete'} />
      <TooltipRow label="Baseline" tone="warning" value={`${formatNumber(SALES_ACQUISITION_PROTECTION.hardCap * 100, { decimals: 0 })}% · ${formatNumber(SALES_ACQUISITION_PROTECTION.hardCap * calculateSalesOrderEstimatedWaitMinutes(acquisition.rate), { smartDecimals: true })} min`} />
    </TooltipSection>
  </>;
  const pipelineProgress = Math.min(customerPipelineProgress / SALES_ACQUISITION_PROTECTION.hardCap, 1);
  const orders = statusFilter === 'offered' ? openOrders : closedOrders.filter((order) => order.status === statusFilter);
  const selectedOrder = [...openOrders, ...closedOrders].find((order) => order.id === selectedOrderId);
  const salesResearch = SALES_RESEARCH_CHAINS.map((chainId) => RESEARCH_PROJECTS.filter((project) => project.chainId === chainId).sort((left, right) => left.tier - right.tier).find((project) => !research.hasCompleted(project.id)) ?? null).filter((project): project is ResearchProjectDefinition => project !== null);
  const economyColor = getColorClass(ECONOMY_PHASE_SCORES[economyPhase]);

  return <>
    {page === 'inbox' ? <>
      <View style={localStyles.inboxHero}>
        <Text style={localStyles.heroEyebrow}>COMMERCIAL OFFICE</Text>
        <Text accessibilityRole="header" style={localStyles.heroTitle}>Order inbox</Text>
        <Text style={localStyles.heroCopy}>Orders are shaped by customer demand, inventory coverage, production, relationships, prestige, and the economy.</Text>
        <Text style={localStyles.heroCount}>{`${formatNumber(count)} / ${formatNumber(maximumOpenOrders)} open`}</Text>
      </View>
      <View style={localStyles.taskLinks}>
        <Button mode="outlined" onPress={() => setPage('acquisition')} style={localStyles.taskLink}>Acquisition analysis</Button>
        <Button mode="outlined" onPress={() => setPage('research')} style={localStyles.taskLink}>{`Quick research (${formatNumber(salesResearch.length)})`}</Button>
      </View>
      <Text style={localStyles.inboxLabel}>ORDER STATUS</Text>
      <View style={localStyles.filters}>
        {(['offered', 'fulfilled', 'rejected', 'expired'] as const).map((status) => <Button accessibilityState={{ selected: statusFilter === status }} key={status} mode={statusFilter === status ? 'contained' : 'outlined'} onPress={() => setStatusFilter(status)} style={localStyles.filterButton}>{status === 'offered' ? `Open (${count})` : `${status[0].toUpperCase()}${status.slice(1)} (${closedOrders.filter((order) => order.status === status).length})`}</Button>)}
      </View>
      <Text style={localStyles.inboxLabel}>{statusFilter === 'offered' ? 'OPEN REQUESTS' : `${statusFilter.toUpperCase()} ORDERS`}</Text>
      {orders.length === 0 ? <DetailRow label={statusFilter === 'offered' ? 'Open orders' : 'Order history'} value={statusFilter === 'offered' ? 'No requests yet' : `No ${statusFilter} orders yet`} /> : orders.map((order) => <Pressable accessibilityLabel={`Open order from ${order.customerName}, ${formatCurrency(order.reward)}`} accessibilityRole="button" key={order.id} onPress={() => { setSelectedOrderId(order.id); selectedOrderChangeRef.current?.(order.id); setPage('order'); }} style={localStyles.inboxRow}>
        <View style={localStyles.inboxRowMain}><Text style={localStyles.inboxCustomer}>{order.customerName}</Text><Text style={localStyles.inboxResources}>{order.lines.map((line) => `${formatNumber(line.quantity)} ${getResource(line.resourceType).name}`).join(' / ')}</Text><Text style={localStyles.inboxMeta}>{statusFilter === 'offered' ? `Expires in ${formatNumber(Math.max(0, order.expiresAtGameTimeMs - currentGameTimeMs) / 60_000, { smartDecimals: true })} min` : statusFilter.toUpperCase()}</Text></View><Text style={localStyles.inboxReward}>{formatCurrency(order.reward)}</Text>
      </Pressable>)}
    </> : <>
      <Button accessibilityLabel="Back to order inbox" icon="arrow-left" onPress={returnToInbox} style={localStyles.backButton}>Order inbox</Button>
      <View style={localStyles.pageHeading}><Text style={localStyles.pageEyebrow}>COMMERCIAL OFFICE</Text><Text accessibilityRole="header" style={localStyles.pageTitle}>{page === 'order' ? 'Order decision' : page === 'acquisition' ? 'Customer acquisition' : 'Quick sales research'}</Text></View>
      {page === 'order' && (selectedOrder ? <OrderCard canFulfill={selectedOrder.lines.every((line) => inventory.getAmount(line.resourceType) >= line.quantity)} companyPrestige={companyPrestige} currentGameTimeMs={currentGameTimeMs} inventory={inventory} key={selectedOrder.id} market={market} onOpenCustomer={onOpenCustomer} onOpenCustomerType={onOpenCustomerType} order={selectedOrder} rejectSalesOrder={rejectSalesOrder} salesList={selectedOrder.status === 'offered' ? 'open' : 'closed'} salesOrders={salesOrders} fulfillSalesOrder={fulfillSalesOrder} /> : <DetailRow label="Order" value="No longer available" />)}
      {page === 'acquisition' && <>
    <Card mode="contained" style={[styles.featureCard, localStyles.paperCard]}><Card.Content style={styles.cardContent}>
      <View style={localStyles.acquisitionHeading}><Text style={styles.cardKicker}>CUSTOMER ACQUISITION</Text><TooltipMaterialIcon color={colors.muted} content={protectionInfo} label="Acquisition protection" name="shield-check-outline" size={18} title="ACQUISITION PROTECTION" /></View>
      {isAtCapacity ? <Text variant="titleMedium">Capacity full · 0 orders / min</Text> : hasOfferableResources ? <Tooltip label="Base rate combines prestige, capacity, economy and inventory readiness. The random arrival rate adjusts with offer balance. The bar tracks progress toward the 150% baseline interval limit; early and poor-economy protection can trigger sooner while acquisition is eligible."><Text variant="titleMedium"><Text style={{ color: getColorClass(Math.min(1, acquisition.rate)) }}>{formatNumber(acquisition.rate, { smartDecimals: true })}</Text>{` base orders / min; ${formatNumber(calculateSalesOrderEstimatedWaitMinutes(acquisition.rate), { smartDecimals: true })} min base interval`}</Text></Tooltip> : <Text variant="titleMedium">No resources available for offers</Text>}
      <View style={localStyles.factorRow}><Factor detail={`Base (1%) + [Prestige ${formatNumber(companyPrestige, { smartDecimals: true })} ÷ (Prestige ${formatNumber(companyPrestige, { smartDecimals: true })} + Scale constant (120))] × Max discovery (999%) = ${formatNumber(acquisition.prestigeDiscoveryMultiplier * 100, { smartDecimals: true })}%`} description="Prestige discovery" icon={APP_ICONS.prestige} value={acquisition.prestigeDiscoveryMultiplier} /><Factor detail={`Open-order capacity: ${count} of ${maximumOpenOrders} slots are occupied. Each open order removes 13 percentage points: 100% − (${count} × 13%) = ${formatNumber(acquisition.pendingMultiplier * 100, { smartDecimals: true })}%.`} description="Open-order capacity" icon={APP_ICONS.openOrders} value={acquisition.pendingMultiplier} /><Factor color={economyColor} description={`${economyPhase} economy`} icon={ECONOMY_PHASE_ICONS[economyPhase]} value={acquisition.economyMultiplier} /><Factor detail={`Inventory readiness compares inventory market value ${formatCurrency(acquisition.inventoryValue)} with the maximum order value ${formatCurrency(acquisition.maximumOrderValue)}. Formula: 1% + √(inventory value ÷ maximum order value) = ${formatNumber(acquisition.inventoryReadinessMultiplier * 100, { smartDecimals: true })}%.`} description="Inventory readiness" icon={APP_ICONS.package} value={acquisition.inventoryReadinessMultiplier} /></View>
      {hasOfferableResources && !isAtCapacity && <View accessibilityLabel={`Progress toward the 150% baseline interval limit: ${formatNumber(pipelineProgress * 100, { decimals: 0 })}%`} style={styles.customerPipelineProgressTrack}><ProgressBar accessible={false} color={getColorClass(pipelineProgress)} progress={pipelineProgress} style={styles.customerPipelineProgressBar} /></View>}
    </Card.Content></Card>
        <DetailRow label="Open orders" value={`${formatNumber(count)} / ${formatNumber(maximumOpenOrders)}`} />
      </>}
      {page === 'research' && <Card mode="contained" style={[styles.featureCard, localStyles.paperCard]}>
        <Card.Content><Text style={styles.cardDescription}>Start the next available project in each sales and market research chain.</Text></Card.Content>
      {salesResearch.map((project) => { const availability = getResearchAvailability(project.id); const icon = project.chainId === 'bid-value' ? APP_ICONS.bid : project.chainId === 'sales-order-value-limit' ? 'scale-balance' : project.chainId === 'local-market-network' ? APP_ICONS.localMarket : project.chainId === 'market-diffusion-network' ? 'transit-connection-variant' : APP_ICONS.salesOrders; return <List.Item key={project.id} title={project.name} description={availability.startable ? `${formatCurrency(availability.cost)} · ready to start` : availability.unmetReasons[0] ?? 'Requirements not met'} left={(props) => <List.Icon {...props} icon={icon} />} right={() => <Button compact disabled={!availability.startable} onPress={() => startResearch(project.id)}>Start</Button>} />; })}
      </Card>}
    </>}
  </>;
}

function OrderCard({ canFulfill, companyPrestige, currentGameTimeMs, fulfillSalesOrder, inventory, market, onOpenCustomer, onOpenCustomerType, order, rejectSalesOrder, salesList, salesOrders }: { canFulfill: boolean; companyPrestige: number; currentGameTimeMs: number; fulfillSalesOrder: (id: string) => boolean; inventory: Inventory; market: Market; onOpenCustomer: (customerId: string) => void; onOpenCustomerType: (customerType: ReturnType<SalesOrders['getOfferedOrders']>[number]['customerType']) => void; order: ReturnType<SalesOrders['getOfferedOrders']>[number]; rejectSalesOrder: (id: string) => boolean; salesList: 'open' | 'closed'; salesOrders: SalesOrders }) {
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const comparison = salesList === 'open' ? calculateSalesOrderMarketComparison(order, (resourceType) => market.getLocalSalePrice(resourceType, inventory.getQuality(resourceType))) : null;
  const expiresInMinutes = Math.max(0, order.expiresAtGameTimeMs - currentGameTimeMs) / 60_000;
  const relationship = salesOrders.getCustomerState(order.customerId, currentGameTimeMs, companyPrestige).relationship;
  const relationshipColor = getColorClass(relationship);
  const comparisonColor = comparison ? getColorClass(normalizeToUnitInterval(comparison.gainPercent, SALES_ORDER_LOCAL_COMPARISON_COLOR_MIN_PERCENT, SALES_ORDER_LOCAL_COMPARISON_COLOR_MAX_PERCENT)) : colors.muted;
  const prestigeReward = calculateSalesOrderPrestige(order.reward, order.premiumPercent);
  const prestigeRewardColor = getColorClass(normalizeToUnitInterval(prestigeReward, 0, PRESTIGE_SALES_ORDER_PRESENTATION_SCALE));
  const bidValue = order.lines.reduce((sum, line) => sum + line.quantity * line.bidUnitPrice, 0);
  const bidBonus = bidValue - order.globalReferenceValue;
  const qualityBonus = order.reward - bidValue;
  const bidBonusColor = getColorClass(normalizeToUnitInterval(order.premiumPercent, SALES_ORDER_BID_BONUS_COLOR_MIN_PERCENT, SALES_ORDER_BID_BONUS_COLOR_MAX_PERCENT));
  const qualityBonusPercent = bidValue > 0 ? qualityBonus / bidValue * 100 : 0;
  const qualityBonusColor = getColorClass(normalizeToUnitInterval(qualityBonusPercent, SALES_ORDER_QUALITY_BONUS_COLOR_MIN_PERCENT, SALES_ORDER_QUALITY_BONUS_COLOR_MAX_PERCENT));
  return <Card mode="contained" style={[styles.featureCard, localStyles.paperCard, localStyles.orderCard]}><Card.Content style={styles.cardContent}>
    <View style={localStyles.contractHeader}><View style={localStyles.customerIdentity}><Pressable accessibilityLabel={`Open ${order.customerName} in the customer directory`} accessibilityRole="button" onPress={() => onOpenCustomer(order.customerId)}><Text variant="titleMedium" style={localStyles.referenceLink}>{order.customerName}</Text></Pressable><View style={localStyles.iconRow}><TooltipMaterialIcon color={colors.muted} label={SALES_CUSTOMER_DOMAIN_PROFILES[order.customerDomain].label} name={SALES_CUSTOMER_DOMAIN_ICONS[order.customerDomain]} size={14} /><Text style={styles.cardDescription}>{SALES_CUSTOMER_DOMAIN_PROFILES[order.customerDomain].label}</Text><TooltipMaterialIcon color={colors.muted} label={SALES_CUSTOMER_TYPE_PROFILES[order.customerType].label} name={SALES_CUSTOMER_TYPE_ICONS[order.customerType]} size={14} /><Pressable accessibilityLabel={`Open ${SALES_CUSTOMER_TYPE_PROFILES[order.customerType].label} parameters`} accessibilityRole="button" onPress={() => onOpenCustomerType(order.customerType)}><Text style={[styles.cardDescription, localStyles.referenceLink]}>{SALES_CUSTOMER_TYPE_PROFILES[order.customerType].label}</Text></Pressable></View>{salesList === 'open' && <View style={localStyles.relationshipMeta}><TooltipMaterialIcon color={colors.muted} label="Relationship" name={APP_ICONS.relationship} size={15} /><Text style={[styles.salesComparison, { color: relationshipColor }]}>{getSalesCustomerRelationshipLabel(relationship)}</Text><TooltipMaterialIcon color={colors.muted} label="Prestige" name={APP_ICONS.prestige} size={15} /><Text style={[styles.salesComparison, { color: prestigeRewardColor }]}>{`+${formatNumber(prestigeReward, { smartDecimals: true })}`}</Text></View>}</View><View><Text style={styles.salesReward}>{formatCurrency(order.reward)}</Text><Text style={localStyles.payoutLabel}>TOTAL PAYOUT</Text></View></View>
    {salesList === 'open' && <View style={localStyles.decisionPanel}>
      <Text style={localStyles.expiry}>Expires in {formatNumber(expiresInMinutes, { smartDecimals: true })} min</Text>
      {!canFulfill && <Text style={styles.salesComparisonNegative}>Insufficient inventory</Text>}
      <View style={localStyles.decisionActions}>
        <Button accessibilityLabel={`Fulfill order for ${order.customerName}`} disabled={!canFulfill} mode="contained" onPress={() => fulfillSalesOrder(order.id)} style={localStyles.decisionButton}>Fulfil order</Button>
        <Button accessibilityLabel={`Reject order for ${order.customerName}`} mode="outlined" onPress={() => rejectSalesOrder(order.id)} style={localStyles.decisionButton}>Reject</Button>
      </View>
    </View>}
    <View style={localStyles.offerSection}>
      <Text style={localStyles.offerLabel}>RESOURCES REQUESTED</Text>
      <View style={localStyles.resourceList}>{order.lines.map((line) => <View key={line.resourceType} style={localStyles.resourcePill}><TooltipResourceIcon resourceType={line.resourceType} /><Text style={localStyles.resourcePillText}>{`${formatNumber(line.quantity)} ${getResource(line.resourceType).name}`}</Text></View>)}</View>
    </View>
    <View style={localStyles.offerSection}>
      <Text style={localStyles.offerLabel}>OFFER CALCULATION</Text>
      <View style={localStyles.calculationRow}><OfferMetric icon={APP_ICONS.globalMarket} label="Global reference" value={formatCurrency(order.globalReferenceValue)} /><OfferMetric color={bidBonusColor} icon={APP_ICONS.bid} label="Bid bonus" value={`${bidBonus >= 0 ? '+' : ''}${formatCurrency(bidBonus)} (${order.premiumPercent >= 0 ? '+' : ''}${formatNumber(order.premiumPercent, { smartDecimals: true })}%)`} /><OfferMetric color={qualityBonusColor} icon={APP_ICONS.quality} label="Quality bonus" value={`${qualityBonus >= 0 ? '+' : ''}${formatCurrency(qualityBonus)} (${qualityBonusPercent >= 0 ? '+' : ''}${formatNumber(qualityBonusPercent, { smartDecimals: true })}%)`} /></View>
    </View>
    {comparison && <View style={localStyles.marketComparison}><View style={localStyles.iconRow}><TooltipMaterialIcon color={colors.muted} label="Local market" name={APP_ICONS.localMarket} size={15} /><Text style={localStyles.marketComparisonLabel}>Compared with selling locally</Text></View><View style={localStyles.marketComparisonValues}><Text style={localStyles.marketComparisonBase}>{formatCurrency(comparison.normalSaleValue)}</Text><Text style={localStyles.marketComparisonArrow}>→</Text><Text style={localStyles.marketComparisonBase}>{formatCurrency(order.reward)}</Text><Text style={[localStyles.marketComparisonGain, { color: comparisonColor }]}>{`(${comparison.gainPercent >= 0 ? '+' : ''}${formatNumber(comparison.gainPercent, { smartDecimals: true })}%)`}</Text></View></View>}
    <Button compact icon={detailsExpanded ? 'chevron-up' : 'chevron-down'} mode="text" onPress={() => setDetailsExpanded((current) => !current)} style={localStyles.detailsButton}>{detailsExpanded ? 'Hide offer details' : 'View offer details'}</Button>
    {detailsExpanded && <View style={localStyles.detailsContent}>{order.lines.map((line) => { const bidColor = getColorClass(normalizeToUnitInterval(line.premiumPercent, SALES_ORDER_BID_BONUS_COLOR_MIN_PERCENT, SALES_ORDER_BID_BONUS_COLOR_MAX_PERCENT)); const qualityMultiplier = line.qualityMultiplier ?? 1; const qualityAdjustedUnitPrice = line.bidUnitPrice * qualityMultiplier; return <View key={line.resourceType} style={localStyles.lineDetail}><View style={localStyles.lineDetailHeader}><Text variant="bodyLarge"><TooltipResourceIcon resourceType={line.resourceType} /> {`${formatNumber(line.quantity)} ${getResource(line.resourceType).name}`}</Text><Text style={[localStyles.lineDetailReward, { color: bidColor }]}>{formatCurrency(line.reward)}</Text></View><Text style={styles.salesAvailability}>{`${formatCurrency(line.globalReferenceUnitPrice)} global + ${line.premiumPercent >= 0 ? '+' : ''}${formatNumber(line.premiumPercent, { smartDecimals: true })}% bid = ${formatCurrency(line.bidUnitPrice)} / unit`}</Text><Text style={styles.salesAvailability}>{`Locked quality Q${formatNumber(qualityMultiplier, { decimals: 2, smartDecimals: true, adaptiveNearInteger: true })} → ${formatCurrency(qualityAdjustedUnitPrice)} / unit · ${formatNumber(line.marketVolumeMultiplier * 100, { decimals: 0 })}% market volume`}</Text></View>; })}</View>}
    {salesList === 'closed' && <Text style={styles.salesAvailability}>{order.status === 'fulfilled' ? 'Fulfilled' : order.status === 'expired' ? 'Expired — relationship reduced' : 'Rejected'}</Text>}
  </Card.Content></Card>;
}

function Factor({ color = colors.muted, description, detail, icon, value }: { color?: string; description: string; detail?: string; icon: string; value: number }) { return <View accessibilityLabel={`${description}: ${formatNumber(value * 100, { smartDecimals: true })}%`} style={localStyles.factor}><TooltipMaterialIcon color={colors.muted} label={description} name={icon} size={14} title={description.toUpperCase()} /><Tooltip label={detail ?? `${description}: ${formatNumber(value * 100, { smartDecimals: true })}%`} title={description.toUpperCase()}><Text style={[styles.salesAvailability, { color }]}>{`${formatNumber(value * 100, { smartDecimals: true })}%`}</Text></Tooltip></View>; }

function OfferMetric({ color = colors.charcoal, icon, label, value }: { color?: string; icon: string; label: string; value: string }) { return <View style={localStyles.offerMetric}><View style={localStyles.iconRow}><TooltipMaterialIcon color={colors.muted} label={label} name={icon} size={14} /><Text style={localStyles.offerMetricLabel}>{label}</Text></View><Text style={[localStyles.offerMetricValue, { color }]}>{value}</Text></View>; }

const localStyles = StyleSheet.create({
  inboxHero: { backgroundColor: '#172C35', gap: 8, padding: 20 },
  heroEyebrow: { color: '#F3B399', fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  heroTitle: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  heroCopy: { color: '#E8E3D8', lineHeight: 21 },
  heroCount: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 6 },
  taskLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  taskLink: { flexBasis: 140, flexGrow: 1, minHeight: 44 },
  inboxLabel: { color: '#A44428', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  inboxRow: { alignItems: 'flex-start', backgroundColor: '#FFFCF5', borderBottomColor: '#D5CABB', borderBottomWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', minHeight: 72, padding: 14 },
  inboxRowMain: { flexBasis: 170, flexGrow: 1, flexShrink: 1, gap: 4 },
  inboxCustomer: { color: '#172C35', fontSize: 16, fontWeight: '800' },
  inboxResources: { color: '#526067', lineHeight: 19 },
  inboxMeta: { color: '#A44428', fontSize: 11, fontWeight: '700' },
  inboxReward: { color: '#172C35', fontSize: 17, fontWeight: '800' },
  backButton: { alignSelf: 'flex-start', marginLeft: -12 },
  decisionPanel: { backgroundColor: '#F1E9DD', gap: 8, padding: 12 },
  decisionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  decisionButton: { flexBasis: 110, flexGrow: 1, minHeight: 44 },
  pageHeading: { borderBottomColor: '#B64D2B', borderBottomWidth: 3, gap: 5, marginBottom: 8, paddingBottom: 16 },
  pageEyebrow: { color: '#A44428', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  pageTitle: { color: '#172C35', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38 },
  pageIntro: { color: '#59666A', fontSize: 14, lineHeight: 21 },
  paperCard: { backgroundColor: '#FFFCF5', borderColor: '#D5CABB', borderRadius: 2, borderWidth: 1, elevation: 0 },
  orderCard: { borderLeftColor: '#B64D2B', borderLeftWidth: 4 },
  registerHeading: { alignItems: 'baseline', borderBottomColor: '#C9BCAE', borderBottomWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', marginTop: 12, paddingBottom: 8 },
  registerTitle: { color: '#172C35', fontSize: 21, fontWeight: '800' },
  registerCaption: { color: '#766B61', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterButton: { flexBasis: 140, flexGrow: 1, minHeight: 44 },
  contractHeader: { alignItems: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', paddingRight: 28 },
  customerIdentity: { flexGrow: 1, flexShrink: 1, minWidth: 130 },
  acquisitionHeading: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  calculationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  factor: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  factorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  detailsButton: { alignSelf: 'flex-start', marginLeft: -8 },
  detailsContent: { borderTopColor: '#D5CABB', borderTopWidth: 1, gap: 8, paddingTop: 8 },
  expiry: { color: colors.muted, fontSize: 12 },
  lineDetail: { gap: 3 },
  lineDetailHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  lineDetailReward: { fontSize: 14, fontWeight: '700' },
  marketComparison: { borderLeftColor: '#B64D2B', borderLeftWidth: 2, gap: 4, paddingLeft: 8 },
  marketComparisonBase: { color: colors.muted, fontSize: 12 },
  marketComparisonGain: { fontSize: 14, fontWeight: '700' },
  marketComparisonLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  marketComparisonArrow: { color: colors.muted, fontSize: 12 },
  marketComparisonValues: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  offerLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  offerMetric: { flexBasis: '30%', flexGrow: 1, gap: 3, minWidth: 88 },
  offerMetricLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  offerMetricValue: { fontSize: 12, fontWeight: '700' },
  offerSection: { borderTopColor: '#E4DACE', borderTopWidth: 1, gap: 7, paddingTop: 10 },
  payoutLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.7, textAlign: 'right' },
  quickResearchTitle: { fontSize: 15, fontWeight: '700' },
  resourceList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  resourcePill: { alignItems: 'center', backgroundColor: '#F1E9DD', borderRadius: 2, flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  resourcePillText: { color: colors.charcoal, fontSize: 12, fontWeight: '700' },
  referenceLink: { color: '#A44428', textDecorationLine: 'underline' },
  relationshipMeta: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
});
