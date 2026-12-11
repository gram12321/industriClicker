import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Checkbox,
  Dialog,
  Menu,
  Portal,
  Text,
  TextInput,
} from 'react-native-paper';
import type { Finance } from '@/game/finance';
import {
  INVENTORY_FLOW_PERIODS,
  type Inventory,
  type ResourceFlowLedger,
} from '@/game/inventory';
import type { FacilityCollection } from '@/game/facilities/facilityCollection';
import { getRecipe } from '@/game/recipes';
import { getSalesResourceProfile } from '@/game/sales';
import {
  MARKET_AUTOTRADE_DEFAULT_INTERVAL_MS,
  MARKET_AUTOTRADE_INTERVAL_OPTIONS,
  type Market,
  type MarketAutomation,
  type MarketTradeMultiplier,
} from '@/game/market';
import { RESOURCE_GROUPS, RESOURCE_TYPES, getResource } from '@/game/resources';
import { APP_ICONS } from '@/icons';
import { formatCurrency, formatNumber, getColorClass } from '@/utils';
import { colors } from '@/theme';
import { TooltipMaterialIcon, TooltipResourceIcon } from '@/ui/dashboard/components/Tooltip';
import { styles } from '@/ui/dashboard/helpers/dashboard.styles';

const multiplierSteps = [1, 10, 100, 1000] as const;

const sliderMinimum = 1;
const sliderMaximum = 1000;

function sliderPosition(value: number) {
  return Math.log10(value / sliderMinimum) / Math.log10(sliderMaximum / sliderMinimum);
}

function sliderValue(position: number) {
  const clamped = Math.max(0, Math.min(1, position));
  return Math.max(sliderMinimum, Math.min(sliderMaximum, Math.round(sliderMinimum * (sliderMaximum / sliderMinimum) ** clamped)));
}

export function InventoryView({
  buyMarketResource,
  currentGameTimeMs,
  facilities,
  finance,
  inventory,
  isTutorial = false,
  isTutorialResourceStep = false,
  tutorialResource,
  market,
  onWorkspaceChange,
  onlyInStock,
  resourceFlow,
  showActiveRecipeInputs,
  sellMarketResource,
  setMarketAutomation,
  setOnlyInStock,
  setShowActiveRecipeInputs,
}: {
  buyMarketResource: (resourceType: (typeof RESOURCE_TYPES)[number], amount: number) => boolean;
  currentGameTimeMs: number;
  facilities: FacilityCollection;
  finance: Finance;
  inventory: Inventory;
  isTutorial?: boolean;
  isTutorialResourceStep?: boolean;
  market: Market;
  onWorkspaceChange?: () => void;
  onlyInStock: boolean;
  resourceFlow: ResourceFlowLedger;
  showActiveRecipeInputs: boolean;
  sellMarketResource: (resourceType: (typeof RESOURCE_TYPES)[number], amount: number) => boolean;
  setMarketAutomation: (resourceType: (typeof RESOURCE_TYPES)[number], updates: Partial<MarketAutomation>) => boolean;
  setOnlyInStock: (value: boolean) => void;
  setShowActiveRecipeInputs: (value: boolean) => void;
  tutorialResource?: (typeof RESOURCE_TYPES)[number] | null;
}) {
  const [multiplier, setMultiplier] = useState<MarketTradeMultiplier>(1);
  const [selectedResource, setSelectedResource] = useState<(typeof RESOURCE_TYPES)[number] | null>(null);
  const [resourceSearch, setResourceSearch] = useState('');
  const [resourceSection, setResourceSection] = useState<'trade' | 'markets' | 'flow' | 'automation'>('trade');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [settingsResource, setSettingsResource] = useState<(typeof RESOURCE_TYPES)[number] | null>(null);
  const [flowPeriodId, setFlowPeriodId] = useState<(typeof INVENTORY_FLOW_PERIODS)[number]['id']>('1-minute');
  const [intervalMenuOpen, setIntervalMenuOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState({
    minKeep: '',
    maxSell: '',
    maxBuyPrice: '',
    minSellPrice: '',
    buyAt: '',
    buyTo: '',
    tradeIntervalMs: MARKET_AUTOTRADE_DEFAULT_INTERVAL_MS,
  });
  const sliderWidthRef = useRef(0);
  const workspaceChangeRef = useRef(onWorkspaceChange);
  workspaceChangeRef.current = onWorkspaceChange;
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderGrant: (event) => {
        if (sliderWidthRef.current > 0) {
          setMultiplier(sliderValue(event.nativeEvent.locationX / sliderWidthRef.current));
        }
      },
      onPanResponderMove: (event) => {
        if (sliderWidthRef.current > 0) {
          setMultiplier(sliderValue(event.nativeEvent.locationX / sliderWidthRef.current));
        }
      },
    }),
  ).current;
  useEffect(() => {
    if (isTutorialResourceStep && tutorialResource) {
      setResourceSearch('');
      setSelectedResource(tutorialResource);
      setResourceSection('trade');
    } else if (isTutorial) {
      setSelectedResource(null);
    }
  }, [isTutorial, isTutorialResourceStep, tutorialResource]);
  useEffect(() => { workspaceChangeRef.current?.(); }, [selectedResource, resourceSection]);
  useEffect(() => {
    if (!selectedResource) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (intervalMenuOpen) { setIntervalMenuOpen(false); return true; }
      if (settingsResource) { setSettingsResource(null); return true; }
      if (resourceSection !== 'trade') { setResourceSection('trade'); return true; }
      if (isTutorialResourceStep) return true;
      setSelectedResource(null);
      return true;
    });
    return () => subscription.remove();
  }, [selectedResource, resourceSection, settingsResource, intervalMenuOpen, isTutorialResourceStep]);
  const sliderAmount = multiplier === 'all' ? sliderMaximum : multiplier;
  const sliderProgress = sliderPosition(sliderAmount);
  const flowPeriod =
    INVENTORY_FLOW_PERIODS.find((period) => period.id === flowPeriodId) ??
    INVENTORY_FLOW_PERIODS[1];
  const activeRecipeInputs = new Set(facilities.getAll().flatMap((facility) => {
    const view = facility.getView();
    return view.isActive && view.activeRecipeName ? getRecipe(view.activeRecipeName).inputs.map((input) => input.resourceType) : [];
  }));
  const resourceIsVisible = (resourceType: (typeof RESOURCE_TYPES)[number]) =>
    getResource(resourceType).name.toLowerCase().includes(resourceSearch.trim().toLowerCase()) && (
      (!isTutorial && !onlyInStock) ||
      inventory.getAmount(resourceType) > 0 ||
      ((isTutorial || showActiveRecipeInputs) && activeRecipeInputs.has(resourceType)) ||
      (isTutorial && tutorialResource === resourceType));
  const openSettings = (resourceType: (typeof RESOURCE_TYPES)[number]) => {
    const automation = market.getAutomation(resourceType);
    setSettingsDraft({
      minKeep: String(automation.autoSellMinKeep || getSalesResourceProfile(resourceType).standardOrderLot),
      maxSell: String(automation.autoSellMaxPerMinute),
      maxBuyPrice: String(automation.autoBuyMaxUnitPrice),
      minSellPrice: String(automation.autoSellMinUnitPrice),
      buyAt: automation.autoBuyAtInventory === 'any' ? 'Any' : String(automation.autoBuyAtInventory),
      buyTo: String(automation.autoBuyToInventory),
      tradeIntervalMs: automation.autoTradeIntervalMs,
    });
    setSettingsResource(resourceType);
  };
  const saveSettings = () => {
    if (!settingsResource) return;
    const values = Object.fromEntries(
      Object.entries(settingsDraft).map(([key, value]) => [key, Number(value)]),
    );
    const buyAt = settingsDraft.buyAt.trim().toLowerCase() === 'any' ? 'any' : Number(settingsDraft.buyAt);
    if (Object.entries(values).some(([key, value]) => key !== 'buyAt' && (!Number.isFinite(value) || value < 0))
      || (buyAt !== 'any' && (!Number.isFinite(buyAt) || buyAt < 0))) return;
    setMarketAutomation(settingsResource, {
      autoSellMinKeep: values.minKeep,
      autoTradeIntervalMs: settingsDraft.tradeIntervalMs,
      autoSellMaxPerMinute: values.maxSell,
      autoBuyMaxUnitPrice: values.maxBuyPrice,
      autoBuyAtInventory: buyAt,
      autoBuyToInventory: values.buyTo,
      autoSellMinUnitPrice: values.minSellPrice,
    });
    setSettingsResource(null);
  };

  return (
    <>
      {!selectedResource && <>
      <View style={localStyles.directoryHeader}>
        <Text style={localStyles.directoryEyebrow}>MATERIALS / STOCKROOM</Text>
        <Text accessibilityRole="header" style={localStyles.directoryTitle}>Your resources</Text>
        <Text style={localStyles.directoryCopy}>Choose a resource to inspect its flow, trade on the local market, or configure automation.</Text>
      </View>
      <TextInput accessibilityLabel="Search resources" mode="outlined" label="Find a resource" value={resourceSearch} onChangeText={setResourceSearch} style={localStyles.searchInput} />
    {!isTutorial && <View style={localStyles.controls}>
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: onlyInStock }}
      onPress={() => setOnlyInStock(!onlyInStock)}
      style={localStyles.filterRow}
    >
      <Checkbox status={onlyInStock ? 'checked' : 'unchecked'} />
      <Text style={localStyles.filterText}>Only show resources with inventory</Text>
    </Pressable>
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: showActiveRecipeInputs }}
      onPress={() => setShowActiveRecipeInputs(!showActiveRecipeInputs)}
      style={localStyles.filterRow}
    >
      <Checkbox status={showActiveRecipeInputs ? 'checked' : 'unchecked'} />
      <Text style={localStyles.filterText}>Always show active recipe inputs</Text>
    </Pressable></View>}
    {!RESOURCE_TYPES.some(resourceIsVisible) && <Text style={localStyles.emptyDirectory}>No resources match these filters.</Text>}
    {RESOURCE_GROUPS.map((group) => {
      const visibleResources = group.resources.filter(resourceIsVisible);
      if (visibleResources.length === 0) return null;
      const isCollapsed = collapsedGroups[group.id] === true;
      return (
        <View key={group.id} style={localStyles.group}>
          <Pressable
            accessibilityLabel={`${isCollapsed ? 'Expand' : 'Collapse'} ${group.label} resource group`}
            accessibilityRole="button"
            accessibilityState={{ expanded: !isCollapsed }}
            onPress={() =>
              setCollapsedGroups((current) => ({
                ...current,
                [group.id]: !isCollapsed,
              }))
            }
            style={localStyles.groupHeader}
          >
            <Text style={localStyles.groupTitle}>{group.label}</Text>
            <MaterialCommunityIcons
              color={colors.muted}
              name={isCollapsed ? APP_ICONS.expand : APP_ICONS.collapse}
              size={18}
            />
          </Pressable>
          {!isCollapsed && visibleResources.map((resourceType) => {
      const resource = getResource(resourceType);
      const entry = inventory.getEntry(resourceType);
      return (
        <View key={resourceType}>
          <Pressable
            accessibilityLabel={`${resource.name}: ${formatNumber(entry.quantity, {
              smartDecimals: true,
            })} units, quality ${formatNumber(entry.quality, { smartDecimals: true })}`}
            accessibilityRole="button"
            onPress={() => { setSelectedResource(resourceType); setResourceSection('trade'); }}
            style={[localStyles.resourceRow, isTutorialResourceStep && tutorialResource === resourceType && styles.tutorialFirstFacilityCard]}
          >
          <Text style={localStyles.resourceName}>{resource.icon} {resource.name}</Text>
            <View style={localStyles.resourceValues}>
              <Text style={localStyles.quantity}>
                {`${formatNumber(entry.quantity, { smartDecimals: true })} units`}
              </Text>
              <MaterialCommunityIcons
                color={colors.muted}
                name={APP_ICONS.quality}
                size={16}
              />
              <Text
                style={[localStyles.resourceMeta, { color: getColorClass(entry.quality) }]}
              >
                {formatNumber(entry.quality, { smartDecimals: true })}
              </Text>
              <Text style={localStyles.resourceMeta}>
                {formatCurrency(entry.sourceCostPerUnit)}/unit
              </Text>
            </View>
          </Pressable>

        </View>
      );
          })}
        </View>
      );
    })}
    </>}
    {selectedResource && <>
      <View style={[localStyles.workspaceHeader, isTutorialResourceStep && selectedResource === tutorialResource && styles.tutorialFirstFacilityCard]}>
        {!isTutorialResourceStep && <Button accessibilityLabel="Back to resource directory" icon="arrow-left" onPress={() => setSelectedResource(null)} style={localStyles.backButton} textColor="#FFFFFF">All resources</Button>}
        <Text style={localStyles.directoryEyebrow}>RESOURCE WORKSPACE</Text>
        <Text accessibilityRole="header" style={localStyles.workspaceTitle}>{getResource(selectedResource).name}</Text>
        <Text style={localStyles.workspaceSummary}>{`${formatNumber(inventory.getAmount(selectedResource), { smartDecimals: true })} units in stock | Q${formatNumber(inventory.getQuality(selectedResource), { smartDecimals: true })} | ${formatCurrency(inventory.getEntry(selectedResource).sourceCostPerUnit)}/unit source cost`}</Text>
      </View>
      <View accessibilityLabel="Resource sections" style={localStyles.workspaceNav}>
        {(['trade', 'markets', 'flow', 'automation'] as const).map((section) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: resourceSection === section }} key={section} onPress={() => setResourceSection(section)} style={[localStyles.workspaceTab, resourceSection === section && localStyles.workspaceTabActive]}><Text style={[localStyles.workspaceTabLabel, resourceSection === section && localStyles.workspaceTabLabelActive]}>{section.toUpperCase()}</Text></Pressable>)}
      </View>
      {resourceSection === 'trade' && !isTutorial && <View style={localStyles.controls}>
    <View style={localStyles.controlsHeader}><Text style={localStyles.controlLabel}>TRADE QUANTITY</Text><Text style={localStyles.controlValue}>{multiplier === 'all' ? 'ALL AVAILABLE' : formatNumber(multiplier)}</Text></View>
    <View accessibilityLabel={`Trade amount ${multiplier === 'all' ? 'all' : multiplier}`} style={localStyles.slider}>
      <View
        onLayout={(event) => {
          sliderWidthRef.current = event.nativeEvent.layout.width;
        }}
        style={localStyles.sliderTouchArea}
        {...panResponder.panHandlers}
      >
        <View pointerEvents="none" style={localStyles.sliderTrack} />
        <View pointerEvents="none" style={[localStyles.sliderFill, { width: `${sliderProgress * 100}%` }]} />
        <View pointerEvents="none" style={[localStyles.sliderThumb, { left: `${sliderProgress * 100}%` }]} />
      </View>
      <View style={localStyles.sliderLabels}>
        {multiplierSteps.map((step) => (
          <Pressable
            accessibilityLabel={`Set trade amount to ${step}`}
            accessibilityRole="button"
            key={step}
            onPress={() => setMultiplier(step)}
            style={localStyles.sliderStep}
          >
            <View
              style={[
                localStyles.sliderMarker,
                multiplier === step && localStyles.sliderMarkerActive,
              ]}
            />
            <Text
              style={[
                localStyles.sliderLabel,
                multiplier === step && localStyles.sliderLabelActive,
              ]}
            >
              {step}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityLabel="Set trade amount to all"
          accessibilityRole="button"
          onPress={() => setMultiplier('all')}
          style={localStyles.sliderStep}
        >
          <Text
            style={[
              localStyles.sliderLabel,
              multiplier === 'all' && localStyles.sliderLabelActive,
            ]}
          >
            All
          </Text>
        </Pressable>
      </View>
    </View>
      </View>}
      {resourceSection === 'flow' && !isTutorial && <View accessibilityLabel="Inventory flow period" style={localStyles.flowPeriodPicker}>
        {INVENTORY_FLOW_PERIODS.map((period) => <Button compact key={period.id} mode={period.id === flowPeriod.id ? 'contained' : 'outlined'} onPress={() => setFlowPeriodId(period.id)}>{period.label}</Button>)}
      </View>}
      <MarketCard buyMarketResource={buyMarketResource} currentGameTimeMs={currentGameTimeMs} finance={finance} flowPeriod={flowPeriod} inventory={inventory} market={market} multiplier={multiplier} openSettings={openSettings} resourceFlow={resourceFlow} resourceType={selectedResource} section={resourceSection} sellMarketResource={sellMarketResource} setMarketAutomation={setMarketAutomation} />
    </>}
    <Portal>
      <Dialog
        dismissable
        onDismiss={() => {
          setIntervalMenuOpen(false);
          setSettingsResource(null);
        }}
        visible={settingsResource !== null}
        style={localStyles.automationDialog}
      >
        <Dialog.Title>{settingsResource ? `${getResource(settingsResource).name} automation` : 'Automation settings'}</Dialog.Title>
        <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput
            dense
            keyboardType="decimal-pad"
            label="Minimum inventory to keep"
            mode="outlined"
            onChangeText={(value) =>
              setSettingsDraft((draft) => ({ ...draft, minKeep: value }))
            }
            style={styles.marketAutomationInput}
            value={settingsDraft.minKeep}
          />
          <Button
            compact
            onPress={() => {
              if (settingsResource) {
                setSettingsDraft((draft) => ({
                  ...draft,
                  minKeep: String(getSalesResourceProfile(settingsResource).standardOrderLot),
                }));
              }
            }}
          >
            Use standard order lot
          </Button>
          <TextInput
            dense
            keyboardType="decimal-pad"
            label="Maximum autosell per minute"
            mode="outlined"
            onChangeText={(value) =>
              setSettingsDraft((draft) => ({ ...draft, maxSell: value }))
            }
            style={styles.marketAutomationInput}
            value={settingsDraft.maxSell}
          />
          <View style={localStyles.marketAutomationRow}>
            <TextInput
              dense
              keyboardType="decimal-pad"
              label="Autobuy buy at"
              mode="outlined"
              onChangeText={(value) =>
                setSettingsDraft((draft) => ({ ...draft, buyAt: value }))
              }
              style={[styles.marketAutomationInput, localStyles.marketAutomationInput]}
              value={settingsDraft.buyAt}
            />
            <TextInput
              dense
              keyboardType="decimal-pad"
              label="Autobuy buy to"
              mode="outlined"
              onChangeText={(value) =>
                setSettingsDraft((draft) => ({ ...draft, buyTo: value }))
              }
              style={[styles.marketAutomationInput, localStyles.marketAutomationInput]}
              value={settingsDraft.buyTo}
            />
          </View>
          <Button
            compact
            mode={settingsDraft.buyAt.trim().toLowerCase() === 'any' ? 'contained' : 'outlined'}
            onPress={() => setSettingsDraft((draft) => ({ ...draft, buyAt: 'Any' }))}
          >
            Buy at Any inventory level
          </Button>
          <Text variant="labelLarge">Autotrade interval</Text>
          <Menu
            anchor={
              <Button
                compact
                icon="chevron-down"
                mode="outlined"
                onPress={() => setIntervalMenuOpen(true)}
              >
                {MARKET_AUTOTRADE_INTERVAL_OPTIONS.find(
                  (option) => option.milliseconds === settingsDraft.tradeIntervalMs,
                )?.label ?? 'Select interval'}
              </Button>
            }
            onDismiss={() => setIntervalMenuOpen(false)}
            visible={intervalMenuOpen}
          >
            {MARKET_AUTOTRADE_INTERVAL_OPTIONS.map((option) => (
              <Menu.Item
                key={option.milliseconds}
                onPress={() => {
                  setSettingsDraft((draft) => ({
                    ...draft,
                    tradeIntervalMs: option.milliseconds,
                  }));
                  setIntervalMenuOpen(false);
                }}
                title={option.label}
              />
            ))}
          </Menu>
          <View style={localStyles.marketAutomationRow}>
            <TextInput
              dense
              keyboardType="decimal-pad"
              label="Maximum autobuy price"
              mode="outlined"
              onChangeText={(value) =>
                setSettingsDraft((draft) => ({ ...draft, maxBuyPrice: value }))
              }
              style={[styles.marketAutomationInput, localStyles.marketAutomationInput]}
              value={settingsDraft.maxBuyPrice}
            />
            <TextInput
              dense
              keyboardType="decimal-pad"
              label="Minimum autosell price"
              mode="outlined"
              onChangeText={(value) =>
                setSettingsDraft((draft) => ({ ...draft, minSellPrice: value }))
              }
              style={[styles.marketAutomationInput, localStyles.marketAutomationInput]}
              value={settingsDraft.minSellPrice}
            />
          </View>
        </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={() => setSettingsResource(null)}>Cancel</Button>
          <Button onPress={saveSettings}>Save</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
    </>
  );
}

const localStyles = StyleSheet.create({
  directoryHeader: { backgroundColor: '#172C35', gap: 8, padding: 20 },
  directoryEyebrow: { color: '#F3B399', fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  directoryTitle: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  directoryCopy: { color: '#E8E3D8', fontSize: 14, lineHeight: 21 },
  searchInput: { backgroundColor: '#FFFCF5' },
  emptyDirectory: { color: '#526067', paddingVertical: 16 },
  workspaceHeader: { backgroundColor: '#172C35', gap: 8, padding: 18 },
  workspaceTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  workspaceSummary: { color: '#E8E3D8', lineHeight: 21 },
  backButton: { alignSelf: 'flex-start', marginLeft: -12 },
  workspaceNav: { backgroundColor: '#E5D9C6', flexDirection: 'row', flexWrap: 'wrap', gap: 2, padding: 3 },
  workspaceTab: { alignItems: 'center', flexBasis: '24%', flexGrow: 1, justifyContent: 'center', minHeight: 48, paddingHorizontal: 5 },
  workspaceTabActive: { backgroundColor: '#172C35' },
  workspaceTabLabel: { color: '#526067', fontSize: 11, fontWeight: '800' },
  workspaceTabLabelActive: { color: '#FFFFFF' },
  heading: { borderBottomColor: '#172C35', borderBottomWidth: 2, gap: 5, marginBottom: 18, paddingBottom: 16 },
  headingIndex: { color: '#B64D2B', fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  headingTitle: { color: '#172C35', fontSize: 34, fontWeight: '900', letterSpacing: -1 },
  headingCopy: { color: '#526067', fontSize: 14, lineHeight: 20 },
  controls: { backgroundColor: '#FFFCF5', borderColor: '#D8CFC0', borderWidth: 1, gap: 2, marginBottom: 20, padding: 14 },
  controlsHeader: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  controlLabel: { color: '#526067', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  controlValue: { color: '#B64D2B', fontSize: 16, fontWeight: '900' },
  slider: { marginBottom: 8, minHeight: 70 },
  sliderTouchArea: { height: 38, justifyContent: 'center', marginHorizontal: 10, position: 'relative' },
  sliderTrack: { backgroundColor: '#D8CFC0', height: 4, left: 0, position: 'absolute', right: 0, top: 17 },
  sliderFill: { backgroundColor: '#B64D2B', height: 4, left: 0, position: 'absolute', top: 17 },
  sliderThumb: { backgroundColor: '#B64D2B', borderColor: '#FFFCF5', borderRadius: 12, borderWidth: 3, height: 24, marginLeft: -12, position: 'absolute', top: 7, width: 24 },
  sliderLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  sliderStep: { alignItems: 'center', minHeight: 44, minWidth: 40 },
  sliderMarker: { backgroundColor: '#B9AC9D', height: 6, width: 2 },
  sliderMarkerActive: { backgroundColor: '#B64D2B', height: 6, width: 4 },
  sliderLabel: { color: '#526067', fontSize: 11, fontWeight: '700', marginTop: 4 },
  sliderLabelActive: { color: '#B64D2B' },
  filterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginHorizontal: -8,
    minHeight: 44,
  },
  filterText: { color: '#172C35', flex: 1, fontSize: 13 },
  flowPeriodPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  groupHeader: {
    alignItems: 'center',
    borderBottomColor: '#172C35',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  group: { marginBottom: 20 },
  groupTitle: { color: '#172C35', fontSize: 13, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  resourceRow: { backgroundColor: '#FFFCF5', borderBottomColor: '#D8CFC0', borderBottomWidth: 1, gap: 7, minHeight: 66, paddingHorizontal: 12, paddingVertical: 11 },
  resourceRowSelected: { borderLeftColor: '#B64D2B', borderLeftWidth: 4, paddingLeft: 8 },
  resourceName: { color: '#172C35', fontSize: 16, fontWeight: '800' },
  resourceValues: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  resourceMeta: { color: '#526067', fontSize: 12, fontWeight: '600' },
  quantity: { color: '#172C35', fontSize: 13, fontWeight: '800', marginRight: 8 },
  automationDialog: { backgroundColor: '#FFFCF5', borderRadius: 4 },
  resourceFlow: {
    backgroundColor: '#FFFCF5',
    borderColor: '#D8CFC0',
    borderWidth: 1,
    gap: 6,
    padding: 10,
  },
  resourceFlowHeader: {
    color: '#526067',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  resourceFlowNet: {
    borderTopColor: colors.muted,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
    paddingTop: 6,
  },
  resourceFlowRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  resourceFlowValue: { fontWeight: '800' },
  marketInfo: {
    backgroundColor: '#F5F0E5',
    gap: 8,
    padding: 10,
  },
  tradeQuote: { backgroundColor: '#FFFCF5', borderColor: '#D8CFC0', borderWidth: 1, gap: 8, minWidth: 0, padding: 14 },
  tradeQuoteAmount: { color: '#172C35', fontSize: 12, fontWeight: '700' },
  tradeQuotePrice: { color: '#B64D2B', fontSize: 13, fontWeight: '800' },
  tradeQuotes: {
    backgroundColor: '#F5F0E5',
    flexDirection: 'column',
    gap: 10,
    padding: 10,
  },
  marketRows: { gap: 6 },
  marketRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  marketAutomationRow: { flexDirection: 'row', gap: 8 },
  marketAutomationInput: { flex: 1, minWidth: 0 },
  automationTasks: { gap: 12 },
  automationTask: { alignItems: 'center', backgroundColor: '#F5F0E5', flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 },
  automationTaskText: { flexGrow: 1, flexShrink: 1, gap: 3, minWidth: 130 },
  taskTitle: { color: '#172C35', fontSize: 16, fontWeight: '800' },
  taskCopy: { color: '#526067', lineHeight: 20 },
  marketCard: { backgroundColor: '#FFFCF5', borderColor: '#B64D2B', borderRadius: 0, borderWidth: 1, marginBottom: 8 },
  marketCardContent: { gap: 12 },
  marketHeader: { alignItems: 'center', borderBottomColor: '#D8CFC0', borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10 },
  marketName: { color: '#172C35', flex: 1, fontSize: 18, fontWeight: '900' },
  marketInventory: { color: '#B64D2B', fontSize: 21, fontWeight: '900' },
  metricLabel: { color: '#526067', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  metricValue: { color: '#172C35', fontSize: 13, fontWeight: '700' },
});

function MarketCard({
  buyMarketResource,
  currentGameTimeMs,
  finance,
  flowPeriod,
  inventory,
  market,
  multiplier,
  openSettings,
  resourceFlow,
  resourceType,
  section,
  sellMarketResource,
  setMarketAutomation,
}: {
  buyMarketResource: (resourceType: (typeof RESOURCE_TYPES)[number], amount: number) => boolean;
  currentGameTimeMs: number;
  finance: Finance;
  flowPeriod: (typeof INVENTORY_FLOW_PERIODS)[number];
  inventory: Inventory;
  market: Market;
  multiplier: MarketTradeMultiplier;
  openSettings: (resourceType: (typeof RESOURCE_TYPES)[number]) => void;
  resourceFlow: ResourceFlowLedger;
  resourceType: (typeof RESOURCE_TYPES)[number];
  section: 'trade' | 'markets' | 'flow' | 'automation';
  sellMarketResource: (resourceType: (typeof RESOURCE_TYPES)[number], amount: number) => boolean;
  setMarketAutomation: (resourceType: (typeof RESOURCE_TYPES)[number], updates: Partial<MarketAutomation>) => boolean;
}) {
  const local = market.getLocalEntry(resourceType);
  const regional = market.getRegionalEntry(resourceType);
  const global = market.getGlobalEntry(resourceType);
  const automation = market.getAutomation(resourceType);
  const localPrice = market.getLocalPrice(resourceType);
  const regionalPrice = market.getRegionalPrice(resourceType);
  const globalPrice = market.getGlobalPrice(resourceType);
  const buyAmount =
    multiplier === 'all'
      ? market.getMaximumLocalPurchaseAmountAtCash(resourceType, finance.getBalance())
      : multiplier;
  const sellAmount = multiplier === 'all' ? inventory.getAmount(resourceType) : multiplier;
  const inventoryQuality = inventory.getQuality(resourceType);
  const buyQuote = market.getLocalBuyQuote(resourceType, buyAmount);
  const sellQuoteAmount = Math.min(sellAmount, inventory.getAmount(resourceType));
  const sellQuote = market.getLocalSellQuote(resourceType, sellQuoteAmount, inventoryQuality);
  const localRegionalDiffusion = market.getLocalRegionalDiffusionInfo(resourceType);
  const regionalGlobalDiffusion = market.getRegionalGlobalDiffusionInfo(resourceType);
  const localSupplyTrend =
    localRegionalDiffusion.direction === 'to-local'
      ? 'up'
      : localRegionalDiffusion.direction === 'to-regional'
        ? 'down'
        : 'none';
  const globalSupplyTrend =
    regionalGlobalDiffusion.direction === 'to-global'
      ? 'up'
      : regionalGlobalDiffusion.direction === 'to-regional'
        ? 'down'
        : 'none';
  const localPriceTrend =
    localSupplyTrend === 'up'
      ? 'down'
      : localSupplyTrend === 'down'
        ? 'up'
        : 'none';
  const globalPriceTrend =
    globalSupplyTrend === 'up'
      ? 'down'
      : globalSupplyTrend === 'down'
        ? 'up'
        : 'none';
  const resourceName = getResource(resourceType).name;
  return (
    <Card mode="contained" style={localStyles.marketCard}>
      <Card.Content style={localStyles.marketCardContent}>
        <View style={localStyles.marketHeader}>
          <Text variant="titleMedium" style={localStyles.marketName}>
            <TooltipResourceIcon resourceType={resourceType} /> {resourceName}
          </Text>
          <Text style={localStyles.marketInventory}>
            {formatNumber(inventory.getAmount(resourceType), { smartDecimals: true })}
          </Text>
        </View>
        {section === 'flow' && <View style={localStyles.marketInfo}>
          <ResourceFlowCard
            currentGameTimeMs={currentGameTimeMs}
            flowPeriod={flowPeriod}
            resourceFlow={resourceFlow}
            resourceType={resourceType}
          />
        </View>}
        {section === 'markets' && <View style={localStyles.marketInfo}>
        <View style={styles.marketMetrics}>
          <View style={localStyles.marketRows}>
            <View style={localStyles.marketRow}>
              <MarketMetric
                color={colors.marketGold}
                icon={APP_ICONS.marketLocalPrice}
                trend={localPriceTrend}
                label="Local price"
                value={formatCurrency(localPrice)}
              />
              <MarketMetric
                color={colors.charcoal}
                icon={APP_ICONS.localMarket}
                trend={localSupplyTrend}
                label="Local supply"
                value={formatNumber(local.supply, { smartDecimals: true })}
              />
              <MarketMetric
                color={colors.charcoal}
                icon={APP_ICONS.quality}
                label="Local quality"
                value={`Q${formatNumber(local.quality, { decimals: 2, forceDecimals: true })}`}
              />
            </View>
            <View style={localStyles.marketRow}>
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.marketRegionalPrice}
                label="Regional price"
                value={formatCurrency(regionalPrice)}
              />
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.regionalMarket}
                label="Regional supply"
                value={formatNumber(regional.supply, { smartDecimals: true })}
              />
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.quality}
                label="Regional quality"
                value={`Q${formatNumber(regional.quality, { decimals: 2, forceDecimals: true })}`}
              />
            </View>
            <View style={localStyles.marketRow}>
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.marketGlobalPrice}
                trend={globalPriceTrend}
                label="Global price"
                value={formatCurrency(globalPrice)}
              />
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.globalMarket}
                trend={globalSupplyTrend}
                label="Global supply"
                value={formatNumber(global.supply, { smartDecimals: true })}
              />
              <MarketMetric
                color={colors.muted}
                icon={APP_ICONS.quality}
                label="Global quality"
                value={`Q${formatNumber(global.quality, { decimals: 2, forceDecimals: true })}`}
              />
            </View>
          </View>
          <View style={styles.marketMetricFlowColumn}>
            <MarketMetric
              color={colors.marketGreen}
              label="Local ↔ Regional"
              value={
                localRegionalDiffusion.direction === 'none'
                  ? '—'
                  : `${formatNumber(localRegionalDiffusion.amount, { smartDecimals: true })}/m`
              }
            />
            <MarketMetric
              color={colors.marketGreen}
              label="Regional ↔ Global"
              value={
                regionalGlobalDiffusion.direction === 'none'
                  ? '—'
                  : `${formatNumber(regionalGlobalDiffusion.amount, { smartDecimals: true })}/m`
              }
            />
          </View>
        </View>
        </View>}
        {section === 'trade' && <>
        <View style={localStyles.tradeQuotes}>
          <TradeQuote
            actionLabel="Buy"
            onAction={() => buyMarketResource(resourceType, buyQuote.amount)}
            label="Buy from local"
            quality={buyQuote.quality}
            resourceName={resourceName}
            total={buyQuote.success ? buyQuote.unitPrice * buyQuote.amount : null}
            unitPrice={buyQuote.unitPrice}
            amount={buyQuote.amount}
          />
          <TradeQuote
            actionLabel="Sell"
            onAction={() => sellMarketResource(resourceType, sellQuote.amount)}
            label="Sell from inventory"
            quality={inventoryQuality}
            resourceName={resourceName}
            total={sellQuote.success ? sellQuote.unitPrice * sellQuote.amount : null}
            unitPrice={sellQuote.unitPrice}
            amount={sellQuote.amount}
          />
        </View>
        </>}
        {section === 'automation' && <View style={localStyles.automationTasks}>
          <Text style={localStyles.taskTitle}>Automatic trading</Text>
          <Text style={localStyles.taskCopy}>Set your rules, then enable buying or selling independently. Trades use the configured interval and price limits.</Text>
          <View style={localStyles.automationTask}><View style={localStyles.automationTaskText}><Text style={localStyles.taskTitle}>Automatic buying</Text><Text style={localStyles.taskCopy}>{automation.autoBuyEnabled ? 'Enabled' : 'Disabled'}</Text></View><Button accessibilityLabel={`${automation.autoBuyEnabled ? 'Disable' : 'Enable'} autobuy for ${resourceName}`} mode={automation.autoBuyEnabled ? 'contained' : 'outlined'} onPress={() => setMarketAutomation(resourceType, { autoBuyEnabled: !automation.autoBuyEnabled })}>{automation.autoBuyEnabled ? 'Turn off' : 'Turn on'}</Button></View>
          <View style={localStyles.automationTask}><View style={localStyles.automationTaskText}><Text style={localStyles.taskTitle}>Automatic selling</Text><Text style={localStyles.taskCopy}>{automation.autoSellEnabled ? 'Enabled' : 'Disabled'}</Text></View><Button accessibilityLabel={`${automation.autoSellEnabled ? 'Disable' : 'Enable'} autosell for ${resourceName}`} mode={automation.autoSellEnabled ? 'contained' : 'outlined'} onPress={() => setMarketAutomation(resourceType, { autoSellEnabled: !automation.autoSellEnabled })}>{automation.autoSellEnabled ? 'Turn off' : 'Turn on'}</Button></View>
          <Button accessibilityLabel={`Automation settings for ${resourceName}`} icon={APP_ICONS.settings} mode="outlined" onPress={() => openSettings(resourceType)}>Edit trading rules</Button>
        </View>}
      </Card.Content>
    </Card>
  );
}

function ResourceFlowCard({
  currentGameTimeMs,
  flowPeriod,
  resourceFlow,
  resourceType,
}: {
  currentGameTimeMs: number;
  flowPeriod: (typeof INVENTORY_FLOW_PERIODS)[number];
  resourceFlow: ResourceFlowLedger;
  resourceType: (typeof RESOURCE_TYPES)[number];
}) {
  const summary = resourceFlow.getSummary(resourceType, currentGameTimeMs, flowPeriod.milliseconds);
  const rows = [
    { label: 'Facility output', value: summary.facilityOutput },
    { label: 'Production inputs', value: summary.facilityInput },
    {
      label: 'Market (net)',
      value: summary.market,
      suffix:
        summary.market === 0 && summary.marketVolume > 0
          ? ` · ${formatNumber(summary.marketVolume, { smartDecimals: true })} traded`
          : '',
    },
    { label: 'Customer orders', value: summary.customerOrders },
    { label: 'Facility spending', value: summary.facilitySpending },
    { label: 'Rewards', value: summary.rewards },
  ].filter((row) => row.value !== 0 || row.suffix);

  return <View style={localStyles.resourceFlow}>
    <Text style={localStyles.resourceFlowHeader}>{`Inventory flow · ${flowPeriod.label}`}</Text>
    {rows.length === 0 && <Text style={styles.marketMetricLabel}>No inventory changes in this period.</Text>}
    {rows.map((row) => (
      <ResourceFlowRow
        key={row.label}
        label={row.label}
        suffix={row.suffix}
        value={row.value}
      />
    ))}
    <View style={localStyles.resourceFlowNet}>
      <ResourceFlowRow label="Net change" strong value={summary.netChange} />
    </View>
  </View>;
}

function ResourceFlowRow({
  label,
  strong = false,
  suffix = '',
  value,
}: {
  label: string;
  strong?: boolean;
  suffix?: string;
  value: number;
}) {
  const color = value > 0 ? colors.marketGreen : value < 0 ? colors.error : colors.muted;
  const formattedValue = `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), { smartDecimals: true })}${suffix}`;
  return (
    <View
      accessibilityLabel={`${label}: ${formattedValue}`}
      style={localStyles.resourceFlowRow}
    >
      <Text style={strong ? localStyles.resourceFlowValue : undefined}>{label}</Text>
      <Text style={[localStyles.resourceFlowValue, { color }]}>
        {formattedValue}
      </Text>
    </View>
  );
}

function TradeQuote({
  actionLabel,
  onAction,
  amount,
  label,
  quality,
  resourceName,
  total,
  unitPrice,
}: {
  actionLabel: string;
  onAction: () => void;
  amount: number;
  label: string;
  quality: number;
  resourceName: string;
  total: number | null;
  unitPrice: number;
}) {
  const isAvailable = total !== null;
  return (
    <View accessibilityLabel={`${label}: ${isAvailable ? `${formatNumber(amount)} ${resourceName} at ${formatCurrency(unitPrice)} per unit` : 'quote unavailable'}`} style={localStyles.tradeQuote}>
      <Text style={styles.marketMetricLabel}>{label}</Text>
      {isAvailable ? <>
        <Text style={localStyles.tradeQuoteAmount}>{`${formatNumber(amount, { smartDecimals: true })} Q${formatNumber(quality, { decimals: 2, forceDecimals: true })} ${resourceName}`}</Text>
        <Text style={localStyles.tradeQuotePrice}>{`${formatCurrency(total)} · ${formatCurrency(unitPrice)}/unit`}</Text>
      </> : <Text style={styles.marketMetricValue}>Quote unavailable</Text>}
      <Button accessibilityLabel={`${actionLabel} ${formatNumber(amount)} ${resourceName}`} disabled={!isAvailable} mode={actionLabel === 'Buy' ? 'contained' : 'outlined'} onPress={onAction}>{actionLabel}</Button>
    </View>
  );
}

function MarketMetric({
  color,
  icon,
  label,
  trend = 'none',
  value,
}: {
  color: string;
  icon?: string;
  label: string;
  trend?: 'up' | 'down' | 'none';
  value: string;
}) {
  const trendIcon =
    trend === 'up'
      ? APP_ICONS.marketTrendUp
      : trend === 'down'
        ? APP_ICONS.marketTrendDown
        : undefined;

  return (
    <View
      accessibilityLabel={`${label}: ${value}`}
      style={styles.marketMetric}
    >
      <Text style={styles.marketMetricLabel}>{label}</Text>
      <View style={styles.marketMetricValueRow}>
        {icon && (
          <TooltipMaterialIcon
            color={color}
            label={label}
            name={icon}
            size={14}
          />
        )}
        <Text style={[styles.marketMetricValue, { color }]}>{value}</Text>
        {trendIcon && (
          <TooltipMaterialIcon
            color={colors.marketGreen}
            label={`${label} trend`}
            name={trendIcon}
            size={13}
          />
        )}
      </View>
    </View>
  );
}
