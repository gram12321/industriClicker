import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from 'react-native-paper';
import { getFacilityProductionStatus, type FacilityCollection } from '@/game/facilities';
import type { Finance } from '@/game/finance';
import type { Inventory } from '@/game/inventory';
import { RESOURCE_TYPES } from '@/game/resources';
import type { SalesOrders } from '@/game/sales';
import { colors } from '@/theme';
import { formatCurrency, formatNumber } from '@/utils';

type Destination = 'production' | 'inventory' | 'sales' | 'research' | 'finance';

export function CompanyView({ companyName, facilities, finance, inventory, salesOrders, activeResearchCount, onCompanyOverviewLayout, onNavigate }: {
  companyName: string;
  facilities: FacilityCollection;
  finance: Finance;
  inventory: Inventory;
  salesOrders: SalesOrders;
  activeResearchCount: number;
  onCompanyOverviewLayout?: (layout: { height: number; width: number; x: number; y: number }) => void;
  onNavigate?: (screen: Destination) => void;
}) {
  const companyOverviewRef = useRef<View>(null);
  const units = facilities.getAll();
  const producing = units.filter((facility) => getFacilityProductionStatus(facility.getView(), inventory) === 'producing').length;
  const stockCount = RESOURCE_TYPES.filter((resource) => inventory.getAmount(resource) > 0).length;
  const openOrders = salesOrders.getOfferedOrders().length;
  const actions: Array<{ screen: Destination; icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; detail: string; value: string }> = [
    { screen: 'production', icon: 'factory', title: 'Production', detail: units.length === 0 ? 'Build your first facility' : `${formatNumber(producing)} of ${formatNumber(units.length)} facilities producing`, value: `${formatNumber(units.length)} facilities` },
    { screen: 'inventory', icon: 'package-variant-closed', title: 'Inventory & markets', detail: 'Inspect stock, prices and automation', value: `${formatNumber(stockCount)} in stock` },
    { screen: 'sales', icon: 'handshake-outline', title: 'Customer orders', detail: openOrders === 0 ? 'No open orders right now' : 'Review and fulfil available orders', value: `${formatNumber(openOrders)} open` },
    { screen: 'research', icon: 'flask-outline', title: 'Research', detail: activeResearchCount === 0 ? 'Choose your next project' : 'Follow active projects and unlocks', value: `${formatNumber(activeResearchCount)} active` },
    { screen: 'finance', icon: 'chart-box-outline', title: 'Finance', detail: 'Review income, assets and transactions', value: formatCurrency(finance.getBalance()) },
  ];
  return <View style={s.page}>
    <View style={s.heading}><Text style={s.eyebrow}>HEADQUARTERS / OVERVIEW</Text><Text accessibilityRole="header" style={s.title}>Operating briefing</Text><Text style={s.subtitle}>Your active local industrial company.</Text></View>
    <View ref={companyOverviewRef} onLayout={() => companyOverviewRef.current?.measureInWindow((x, y, width, height) => onCompanyOverviewLayout?.({ height, width, x, y }))} style={s.company}>
      <Text style={s.companyLabel}>COMPANY PROFILE</Text><Text style={s.companyName}>{companyName}</Text>
      <Text style={s.companyCopy}>This company is saved separately from every other company on this device.</Text>
      <View style={s.companyRule} /><View style={s.companyStats}><View><Text style={s.companyValue}>{formatNumber(units.length)}</Text><Text style={s.companyCaption}>FACILITIES</Text></View><View><Text style={s.companyValue}>{formatNumber(activeResearchCount)}</Text><Text style={s.companyCaption}>ACTIVE RESEARCH</Text></View></View>
    </View>
    {onNavigate && <View style={s.queue}><View style={s.queueHeader}><Text style={s.queueTitle}>Your operations</Text><Text style={s.queueCaption}>CHOOSE A WORKSPACE</Text></View>
      {actions.map(({ screen, icon, title, detail, value }, index) => <Pressable key={screen} accessibilityLabel={`${title}. ${detail}. ${value}`} accessibilityRole="button" onPress={() => onNavigate(screen)} style={s.action}>
        <View style={s.actionIndex}><Text style={s.actionIndexText}>{String(index + 1).padStart(2, '0')}</Text></View>
        <View style={s.actionBody}><View style={s.actionHeading}><MaterialCommunityIcons color={colors.accent} name={icon} size={19} /><Text style={s.actionTitle}>{title}</Text></View><Text style={s.actionDetail}>{detail}</Text><Text style={s.actionValue}>{value}</Text></View>
        <MaterialCommunityIcons color={colors.muted} name="arrow-right" size={21} />
      </Pressable>)}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  page: { gap: 20 },
  heading: { borderBottomColor: colors.charcoal, borderBottomWidth: 2, gap: 5, paddingBottom: 14 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.charcoal, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.muted, lineHeight: 20 },
  company: { backgroundColor: colors.primary, borderRadius: 4, gap: 9, padding: 18 },
  companyLabel: { color: '#E8B09A', fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  companyName: { color: colors.onDark, fontSize: 26, fontWeight: '800' },
  companyCopy: { color: '#E3E4DC', lineHeight: 20 },
  companyRule: { backgroundColor: '#607174', height: 1, marginVertical: 3 },
  companyStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  companyValue: { color: colors.onDark, fontSize: 23, fontWeight: '800' },
  companyCaption: { color: '#D5DBD6', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  queue: { borderTopColor: colors.charcoal, borderTopWidth: 2 },
  queueHeader: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', paddingVertical: 13 },
  queueTitle: { color: colors.charcoal, fontSize: 20, fontWeight: '800' },
  queueCaption: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  action: { alignItems: 'center', backgroundColor: colors.surface, borderBottomColor: '#D8CBB7', borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 84, paddingHorizontal: 10, paddingVertical: 12 },
  actionIndex: { alignSelf: 'stretch', borderRightColor: '#D8CBB7', borderRightWidth: 1, justifyContent: 'center', paddingRight: 10 },
  actionIndexText: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  actionBody: { flex: 1, gap: 3 },
  actionHeading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  actionTitle: { color: colors.charcoal, fontSize: 16, fontWeight: '800' },
  actionDetail: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  actionValue: { color: colors.primary, fontSize: 13, fontWeight: '700' },
});
