import { View } from 'react-native';
import { Surface, Text } from 'react-native-paper';
import type { FinanceTransaction } from '@/game/finance';
import { formatCurrency, formatDate } from '@/utils';
import { styles } from '@/ui/dashboard/helpers';
import { APP_ICONS } from '@/icons';
import { RESOURCE_TYPES, getResource } from '@/game/resources';
import { TooltipAppIcon, TooltipMaterialIcon, TooltipResourceIcon } from '@/ui/dashboard/components/Tooltip';

export function SectionHeading({ eyebrow, subtitle, title }: { eyebrow: string; subtitle: string; title: string }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionEyebrow}>{eyebrow} / INDUSTRI</Text><Text variant="headlineMedium" style={{ color: styles.facilityTitle.color, fontWeight: '800' }}>{title}</Text><Text style={styles.sectionSubtitle}>{subtitle}</Text></View>;
}

export function DetailRow({ label, value }: { label: string; value: string }) {
  return <Surface elevation={0} style={styles.detailRow}><Text variant="bodyLarge">{label}</Text><Text style={styles.detailValue}>{value}</Text></Surface>;
}

export function TransactionRow({ transaction }: { transaction: FinanceTransaction }) {
  const isCost = transaction.amount < 0;
  const resourceType = getTransactionResourceType(transaction.description);
  return <Surface elevation={0} style={styles.detailRow}><View style={[styles.transactionIcon, isCost ? styles.transactionIconCost : styles.transactionIconIncome]}><TooltipMaterialIcon color={isCost ? styles.transactionCost.color : styles.transactionIncome.color} label={transaction.description} name={getTransactionIcon(transaction.description)} size={20} /></View><View style={styles.transactionDetails}><Text variant="bodyLarge">{resourceType && <TooltipResourceIcon resourceType={resourceType} />} {transaction.description}</Text><Text style={styles.detailValue}>{formatDate(new Date(transaction.occurredAtGameTimeMs), true)}</Text></View><Text style={isCost ? styles.transactionCost : styles.transactionIncome}>{formatCurrency(transaction.amount)}</Text></Surface>;
}

function getTransactionResourceType(description: string): (typeof RESOURCE_TYPES)[number] | null {
  const normalizedDescription = description.toLowerCase();
  const resourceType = RESOURCE_TYPES.find((candidate) => normalizedDescription.includes(getResource(candidate).name.toLowerCase()));
  return resourceType ?? null;
}

function getTransactionIcon(description: string): string {
  if (description.includes('local market')) return APP_ICONS.localMarket;
  if (description.startsWith('Customer order fulfilled')) return APP_ICONS.globalMarket;
  if (description.startsWith('Constructed')) return APP_ICONS.building;
  return APP_ICONS.currency;
}

export function WorkMetric({ value }: { value: string }) {
  return <View accessibilityLabel={`Work ${value}`} style={styles.workMetric}><TooltipAppIcon color={styles.workMetricIcon.color} iconKey="work" size={16} /><Text style={styles.cardDescription}>{value}</Text></View>;
}
