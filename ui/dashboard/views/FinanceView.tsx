import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Card, Divider, Surface, Text } from "react-native-paper";
import type { FacilityCollection } from "@/game/facilities";
import { FINANCE_REPORT_PERIODS, type Finance, type FinanceStatementData } from "@/game/finance";
import type { Inventory } from "@/game/inventory";
import type { Market } from "@/game/market";
import type { ResearchLedger } from "@/game/research";
import { getResource } from "@/game/resources";
import { colors } from "@/theme";
import { formatCurrency, formatElapsedTime, formatNumber } from "@/utils";
import { SectionHeading } from "@/ui/dashboard/components/DashboardPrimitives";
import { useFinanceStatementData } from "./finance/useFinanceStatementData";

type Page = "summary" | "assets" | "cash-flow";
type StatementData = FinanceStatementData;
type Props = {
  companyStartedAtGameTimeMs: number;
  currentGameTimeMs: number;
  facilities: FacilityCollection;
  finance: Finance;
  inventory: Inventory;
  market: Market;
  research: ResearchLedger;
};

export function FinanceView(props: Props) {
  const [page, setPage] = useState<Page>("summary");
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
      <SectionHeading eyebrow="FINANCE" title="Company finance" subtitle="Income, assets, and cash movement." />
      <Nav page={page} setPage={setPage} />
      <PeriodPicker period={period} setPeriod={setPeriod} />
      {page === "summary" && <Summary data={data} />}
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

function Nav({ page, setPage }: { page: Page; setPage: (page: Page) => void }) {
  return (
    <View style={s.nav}>
      {(
        [
          ["summary", "Summary"],
          ["assets", "Assets"],
          ["cash-flow", "Cash flow"],
        ] as const
      ).map(([id, label]) => (
        <Pressable
          key={id}
          onPress={() => setPage(id)}
          style={[s.tab, page === id && s.tabActive]}
        >
          <Text style={[s.tabLabel, page === id && s.tabLabelActive]}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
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
      <Text style={strong ? s.strong : undefined}>{label}</Text>
      <Text style={[strong ? s.strong : s.value, negative && s.negative, valueColor ? { color: valueColor } : undefined]}>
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
    <Card mode="contained">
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
  nav: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tab: {
    alignItems: "center",
    borderColor: "#C7D0CC",
    borderRadius: 10,
    borderWidth: 1,
    flexGrow: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 10,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabLabel: { color: colors.charcoal, fontSize: 12, fontWeight: "700" },
  tabLabelActive: { color: colors.onDark },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  card: { gap: 9 },
  kicker: {
    color: colors.primary,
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
  value: { color: colors.charcoal, fontWeight: "700" },
  strong: { color: colors.charcoal, fontSize: 16, fontWeight: "800" },
  negative: { color: colors.error, fontWeight: "700" },
  available: { color: colors.primary, fontWeight: "700" },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  cash: {
    backgroundColor: colors.surface,
    borderRadius: 12,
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
  empty: { backgroundColor: colors.surface, borderRadius: 12, padding: 14 },

});
