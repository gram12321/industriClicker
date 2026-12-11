import { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Card, Divider, Surface, Text } from "react-native-paper";
import type { FacilityCollection } from "@/game/facilities";
import { FINANCE_REPORT_PERIODS, type Finance, type FinanceStatementData } from "@/game/finance";
import type { Inventory } from "@/game/inventory";
import type { Market } from "@/game/market";
import type { ResearchLedger } from "@/game/research";
import { getResource } from "@/game/resources";
import { colors } from "@/theme";
import { formatCurrency, formatElapsedTime, formatNumber } from "@/utils";
import { useFinanceStatementData } from "./finance/useFinanceStatementData";

type Page = "overview" | "statement" | "assets" | "cash-flow";
type StatementData = FinanceStatementData;
type Props = {
  companyStartedAtGameTimeMs: number;
  currentGameTimeMs: number;
  facilities: FacilityCollection;
  finance: Finance;
  inventory: Inventory;
  market: Market;
  research: ResearchLedger;
  onWorkspaceChange?: () => void;
};

export function FinanceView(props: Props) {
  const [page, setPage] = useState<Page>("overview");
  const workspaceChange = useRef(props.onWorkspaceChange);
  workspaceChange.current = props.onWorkspaceChange;
  const openPage = (next: Page) => { setPage(next); workspaceChange.current?.(); };
  useEffect(() => {
    if (page === 'overview') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage('overview');
      workspaceChange.current?.();
      return true;
    });
    return () => subscription.remove();
  }, [page]);
  const [period, setPeriod] = useState<(typeof FINANCE_REPORT_PERIODS)[number]["id"]>("all-time");
  const [cashFlowGroupMs, setCashFlowGroupMs] = useState(60_000);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [expandedDetails, setExpandedDetails] = useState<ReadonlySet<string>>(new Set());
  const data = useFinanceStatementData({
    cashFlowGroupDurationMs: cashFlowGroupMs,
    companyStartedAtGameTimeMs: props.companyStartedAtGameTimeMs,
    currentGameTimeMs: props.currentGameTimeMs,
    facilities: props.facilities,
    finance: props.finance,
    inventory: props.inventory,
    market: props.market,
    period,
    research: props.research,
  });
  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const toggleDetail = (id: string) => setExpandedDetails((current) => {
    const next = new Set(current);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  return (
    <View style={s.screen}>
      {page !== 'overview' && <Pressable accessibilityLabel="Back to finance overview" accessibilityRole="button" onPress={() => openPage('overview')} style={s.back}><MaterialCommunityIcons color={colors.primary} name="arrow-left" size={20} /><Text style={s.backLabel}>Finance overview</Text></Pressable>}
      <View style={s.heading}><Text style={s.eyebrow}>FINANCE / {page === 'overview' ? 'CONTROL ROOM' : page === 'statement' ? 'INCOME STATEMENT' : page === 'assets' ? 'ASSETS' : 'CASH FLOW'}</Text><Text accessibilityRole="header" style={s.title}>{page === 'overview' ? 'Company finance' : page === 'statement' ? 'Income statement' : page === 'assets' ? 'Asset register' : 'Cash-flow ledger'}</Text><Text style={s.subtitle}>{page === 'overview' ? 'Income, assets, and cash movement.' : page === 'statement' ? 'Income and expenses for the selected period.' : page === 'assets' ? 'Current company assets and facility valuation.' : 'Cash movements grouped by foreground time.'}</Text></View>
      <Text style={s.periodLabel}>REPORT PERIOD</Text>
      <PeriodPicker period={period} setPeriod={setPeriod} />
      {page === "overview" && <Overview data={data} onOpen={openPage} />}
      {page === "statement" && <Summary data={data} />}
      {page === "assets" && <Assets data={data} />}
      {page === "cash-flow" && (
        <CashFlow
          companyStartedAtGameTimeMs={props.companyStartedAtGameTimeMs}
          data={data}
          expanded={expanded}
          expandedDetails={expandedDetails}
          groupMs={cashFlowGroupMs}
          setGroupMs={setCashFlowGroupMs}
          toggle={toggle}
          toggleDetail={toggleDetail}
        />
      )}
    </View>
  );
}

function Overview({ data, onOpen }: { data: StatementData; onOpen: (page: Page) => void }) {
  const { assets, incomeStatement } = data;
  const destinations: Array<{ page: Page; icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; caption: string; value: string }> = [
    { page: 'statement', icon: 'chart-line', title: 'Income statement', caption: 'Income and expense detail', value: formatCurrency(incomeStatement.netIncome) },
    { page: 'assets', icon: 'bank-outline', title: 'Asset register', caption: 'Cash, inventory, facilities and research', value: formatCurrency(assets.totalAssets) },
    { page: 'cash-flow', icon: 'format-list-bulleted', title: 'Cash-flow ledger', caption: 'Explore grouped transactions and details', value: `${formatNumber(data.cashFlowRows.length)} groups` },
  ];
  return <View style={s.content}>
    <View style={s.balancePanel}><Text style={s.balanceLabel}>AVAILABLE CASH</Text><Text style={s.balanceValue}>{formatCurrency(assets.cash)}</Text><Text style={s.balanceHint}>Current company balance</Text></View>
    <View style={s.overviewMetrics}><View style={s.overviewMetric}><Text style={s.metricLabel}>INCOME</Text><Text style={s.metricValue}>{formatCurrency(incomeStatement.income)}</Text></View><View style={s.overviewMetric}><Text style={s.metricLabel}>EXPENSES</Text><Text style={s.metricValue}>{formatCurrency(incomeStatement.expenses)}</Text></View></View>
    <View style={s.directory}><Text style={s.directoryTitle}>Financial reports</Text><Text style={s.directoryHint}>Choose a report to inspect the details</Text>
      {destinations.map(({ page, icon, title, caption, value }) => <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${caption}, ${value}`} key={page} onPress={() => onOpen(page)} style={s.destination}>
        <View style={s.destinationIcon}><MaterialCommunityIcons color={colors.accent} name={icon} size={22} /></View><View style={s.destinationCopy}><Text style={s.destinationTitle}>{title}</Text><Text style={s.hint}>{caption}</Text><Text style={s.destinationValue}>{value}</Text></View><MaterialCommunityIcons color={colors.muted} name="chevron-right" size={22} />
      </Pressable>)}
    </View>
  </View>;
}
function PeriodPicker({
  period,
  setPeriod,
}: {
  period: (typeof FINANCE_REPORT_PERIODS)[number]["id"];
  setPeriod: (period: (typeof FINANCE_REPORT_PERIODS)[number]["id"]) => void;
}) {
  return (
    <View style={s.choices}>
      {FINANCE_REPORT_PERIODS.map((option) => (
        <Button
          compact
          key={option.id}
          mode={period === option.id ? "contained" : "outlined"}
          onPress={() => setPeriod(option.id)}
        >
          {option.label}
        </Button>
      ))}
    </View>
  );
}
function Row({
  label,
  value,
  negative = false,
  strong = false,
  valueColor,
}: {
  label: string;
  value: string;
  negative?: boolean;
  strong?: boolean;
  valueColor?: string;
}) {
  return (
    <View style={s.row}>
      <Text style={[s.rowLabel, strong && s.strong]}>{label}</Text>
      <Text style={[s.rowValue, strong ? s.strong : s.value, negative && s.negative, valueColor ? { color: valueColor } : undefined]}>
        {value}
      </Text>
    </View>
  );
}

function Panel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <Card mode="contained" style={s.panel}>
      <Card.Content style={s.card}>
        <Text style={s.kicker}>{title}</Text>
        {children}
      </Card.Content>
    </Card>
  );
}
function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: readonly { label: string; amount: number }[];
}) {
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <Text style={s.hint}>Nothing recorded in this period.</Text>
      ) : (
        rows.map((row) => (
          <Row
            key={row.label}
            label={row.label}
            value={formatCurrency(row.amount)}
          />
        ))
      )}
    </Panel>
  );
}
function Summary({ data }: { data: StatementData }) {
  const { incomeStatement, assets } = data;
  return (
    <View style={s.content}>
      <Panel title="INCOME STATEMENT">
        <Row label="Income" value={formatCurrency(incomeStatement.income)} />
        <Row
          label="Expenses"
          negative
          value={formatCurrency(incomeStatement.expenses)}
        />
        <Divider />
        <Row
          label="Net income"
          negative={incomeStatement.netIncome < 0}
          strong
          value={formatCurrency(incomeStatement.netIncome)}
        />
      </Panel>
      <Panel title="ASSET SUMMARY">
        <Row label="Cash" value={formatCurrency(assets.cash)} />
        <Row label="Total assets" strong value={formatCurrency(assets.totalAssets)} />
      </Panel>
      <Breakdown title="INCOME DETAIL" rows={incomeStatement.incomeDetails} />
      <Breakdown title="EXPENSE DETAIL" rows={incomeStatement.expenseDetails} />
    </View>
  );
}
function Assets({ data }: { data: StatementData }) {
  const { assets } = data;
  return (
    <View style={s.content}>
      <Panel title="ASSETS">
        <Row label="Cash" value={formatCurrency(assets.cash)} />
        <Row
          label="Inventory at local prices"
          value={formatCurrency(assets.inventory)}
        />
        <Row
          label="Facility book value"
          value={formatCurrency(assets.facilities)}
        />
        <Text style={s.hint}>
          Historical construction and upgrades, less current condition wear.
        </Text>
        <Row label="Facility capital invested" value={formatCurrency(assets.facilityCapitalInvestment)} />
        <Row label="Facility wear & tear" value={`-${formatCurrency(assets.facilityWearAndTear)}`} />
        <Row label="Facility market revaluation" value={`${assets.facilityMarketRevaluation < 0 ? '-' : '+'}${formatCurrency(Math.abs(assets.facilityMarketRevaluation))}`} />
        <Row label="Current facility market value" value={formatCurrency(assets.facilityMarketValue)} />
        <Row label="Lifetime facility maintenance" value={formatCurrency(assets.facilityMaintenanceExpense)} />
        <Row
          label="Capitalized research"
          value={formatCurrency(assets.research)}
        />
        <Divider />
        <Row
          label="Total assets"
          strong
          value={formatCurrency(assets.totalAssets)}
        />
      </Panel>
    </View>
  );
}
function CashFlow({
  companyStartedAtGameTimeMs,
  data,
  expanded,
  expandedDetails,
  groupMs,
  setGroupMs,
  toggle,
  toggleDetail,
}: {
  companyStartedAtGameTimeMs: number;
  data: StatementData;
  expanded: ReadonlySet<string>;
  expandedDetails: ReadonlySet<string>;
  groupMs: number;
  setGroupMs: (value: number) => void;
  toggle: (id: string) => void;
  toggleDetail: (id: string) => void;
}) {
  return (
    <View style={s.content}>
      <View style={s.choices}>
        <Button
          compact
          mode={groupMs === 60_000 ? "contained" : "outlined"}
          onPress={() => setGroupMs(60_000)}
        >
          1 min groups
        </Button>
        <Button
          compact
          mode={groupMs === 15 * 60_000 ? "contained" : "outlined"}
          onPress={() => setGroupMs(15 * 60_000)}
        >
          15 min groups
        </Button>
      </View>
      {data.cashFlowRows.length === 0 ? (
        <Surface elevation={0} style={s.empty}>
          <Text>No transactions in this period.</Text>
        </Surface>
      ) : (
        data.cashFlowRows.map((row) => (
          <View key={row.id} style={s.cash}>
          <Pressable
            accessibilityLabel={`${expanded.has(row.id) ? "Hide" : "Show"} ${row.description} details`}
            accessibilityRole="button"
            accessibilityState={{ expanded: expanded.has(row.id) }}
            onPress={() => toggle(row.id)}
          >
            <View style={s.row}>
              <View style={s.cashName}>
                <Text variant="bodyLarge">{row.description}</Text>
                <Text style={s.hint}>
                  {formatElapsedTime(
                    Math.max(0, row.atGameTimeMs - companyStartedAtGameTimeMs),
                  )}{" "}
                  · {row.type} ·{" "}
                  {expanded.has(row.id) ? "Hide details" : "Show details"}
                </Text>
              </View>
              <Text style={row.amount < 0 ? s.negative : s.available}>
                {formatCurrency(row.amount)}
              </Text>
            </View>
          </Pressable>
            {expanded.has(row.id) && (
              <View style={s.details}>
                {row.detailGroups.map((group) => {
                  const transactionCount = group.details.reduce(
                    (total, detail) => total + detail.count,
                    0,
                  );
                  return (
                    <View key={group.id} style={s.group}>
                      <Row
                        label={`${group.label} (${transactionCount})`}
                        negative={group.amount < 0}
                        value={formatCurrency(group.amount)}
                      />
                      {group.details.map((detail) => {
                        const totalQuantity = detail.totalQuantity ?? 0;
                        const totalAbsoluteAmount = detail.totalAbsoluteAmount ?? 0;
                        const totalQualityQuantity = detail.totalQualityQuantity ?? 0;
                        const totalQualityAmount = detail.totalQualityAmount ?? 0;
                        const hasMarketTotals = totalQuantity > 0 && totalAbsoluteAmount > 0;
                        const hasQualityTotals = totalQualityQuantity > 0 && totalQualityAmount > 0;
                        return (
                          <View key={detail.id} style={s.detailStack}>
                            <Text accessibilityRole="button" accessibilityState={{ expanded: expandedDetails.has(detail.id) }} onPress={() => toggleDetail(detail.id)}>
                              <Text style={s.detail}>
                                • {detail.resourceType ? `${getResource(detail.resourceType).icon} ` : ""}{detail.description}
                                {detail.count > 1 ? ` ×${detail.count}` : ""}
                              </Text>
                            </Text>
                            {expandedDetails.has(detail.id) ? hasMarketTotals ? (
                              <>
                                <Text style={s.detailSubline}>
                                  Total quantity:{" "}
                                  {formatNumber(totalQuantity, {
                                    smartDecimals: true,
                                  })}
                                </Text>
                                <Text style={s.detailSubline}>
                                  Average unit price:{" "}
                                  {formatCurrency(totalAbsoluteAmount / totalQuantity)}
                                </Text>
                                {hasQualityTotals && (
                                  <Text style={s.detailSubline}>
                                    Average quality: Q
                                    {formatNumber(totalQualityAmount / totalQualityQuantity, { decimals: 2, forceDecimals: true })}
                                  </Text>
                                )}
                              </>
                            ) : (
                              detail.detailLines.map((line, index) => (
                                <Text
                                  key={`${detail.id}-${index}`}
                                  style={s.detailSubline}
                                >
                                  {line}
                                </Text>
                              ))
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            )}
            <Text style={s.hint}>
              Balance after: {formatCurrency(row.balance)}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}
const s = StyleSheet.create({
  screen: { gap: 10 },
  content: { gap: 10 },
  back: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 6, minHeight: 44, paddingRight: 12 },
  backLabel: { color: colors.primary, fontWeight: '700' },
  heading: { borderBottomColor: colors.charcoal, borderBottomWidth: 2, gap: 5, marginBottom: 4, paddingBottom: 14 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: colors.charcoal, fontSize: 30, fontWeight: '800' },
  subtitle: { color: colors.muted, lineHeight: 20 },
  periodLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  balancePanel: { backgroundColor: colors.primary, gap: 4, padding: 18 },
  balanceLabel: { color: '#E8B09A', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  balanceValue: { color: colors.onDark, fontSize: 28, fontWeight: '800' },
  balanceHint: { color: '#E3E4DC', fontSize: 12 },
  overviewMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  overviewMetric: { backgroundColor: colors.surface, borderColor: '#D8CBB7', borderWidth: 1, flexBasis: '47%', flexGrow: 1, gap: 4, padding: 12 },
  metricLabel: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  metricValue: { color: colors.charcoal, fontSize: 16, fontWeight: '800' },
  directory: { borderTopColor: colors.charcoal, borderTopWidth: 2, gap: 4, marginTop: 6, paddingTop: 12 },
  directoryTitle: { color: colors.charcoal, fontSize: 20, fontWeight: '800' },
  directoryHint: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  destination: { alignItems: 'center', backgroundColor: colors.surface, borderBottomColor: '#D8CBB7', borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 82, padding: 12 },
  destinationIcon: { alignItems: 'center', backgroundColor: colors.paleGreen, height: 44, justifyContent: 'center', width: 44 },
  destinationCopy: { flex: 1, gap: 3 },
  destinationTitle: { color: colors.charcoal, fontSize: 16, fontWeight: '800' },
  destinationValue: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  panel: { backgroundColor: colors.surface, borderColor: '#CFC2AE', borderRadius: 4, borderWidth: 1 },
  card: { gap: 9 },
  kicker: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  rowLabel: { flex: 1, minWidth: 0 },
  rowValue: { flexShrink: 1, textAlign: 'right' },
  value: { color: colors.charcoal, fontWeight: "700" },
  strong: { color: colors.charcoal, fontSize: 16, fontWeight: "800" },
  negative: { color: colors.error, fontWeight: "700" },
  available: { color: colors.primary, fontWeight: "700" },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  cash: {
    backgroundColor: colors.surface,
    borderColor: '#D9CDBA',
    borderRadius: 4,
    borderWidth: 1,
    gap: 8,
    padding: 13,
  },
  cashName: { flex: 1, gap: 2 },
  details: {
    borderTopColor: "#D5DEDA",
    borderTopWidth: 1,
    gap: 8,
    paddingTop: 8,
  },
  group: { gap: 3 },
  detailStack: { gap: 1 },
  detail: { color: colors.charcoal, fontSize: 12, lineHeight: 18 },
  detailSubline: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    paddingLeft: 12,
  },
  empty: { backgroundColor: colors.surface, borderRadius: 4, padding: 14 },

});
