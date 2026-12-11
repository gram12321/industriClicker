import type { Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from 'react-native-paper';
import { colors } from '@/theme';
import type { GameViewId } from '@/ui/dashboard/views/GameView';

export type ShellScreen = GameViewId | 'more' | 'achievements' | 'admin' | 'profile' | 'pedia' | 'settings' | 'leaderboard';
type DockDestination = 'company' | 'production' | 'inventory' | 'more';

export function getWorkspace(screen: ShellScreen): DockDestination {
  if (screen === 'production' || screen === 'research') return 'production';
  if (screen === 'inventory' || screen === 'market' || screen === 'sales' || screen === 'finance') return 'inventory';
  return screen === 'company' ? 'company' : 'more';
}

const dock: ReadonlyArray<{ id: DockDestination; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = [
  { id: 'company', label: 'HQ', icon: 'view-dashboard-outline' },
  { id: 'production', label: 'Production', icon: 'factory' },
  { id: 'inventory', label: 'Trade', icon: 'swap-horizontal' },
  { id: 'more', label: 'More', icon: 'apps' },
];

export function WorkspaceDock({ activeScreen, onNavigate }: { activeScreen: ShellScreen; onNavigate: (screen: DockDestination) => void }) {
  const active = getWorkspace(activeScreen);
  return <View accessibilityLabel="Main navigation" style={s.dock}>
    {dock.map(({ id, icon, label }) => <Pressable key={id} accessibilityLabel={label} accessibilityRole="tab" accessibilityState={{ selected: active === id }} onPress={() => onNavigate(id)} style={[s.dockItem, active === id && s.dockItemActive]}>
      <MaterialCommunityIcons color={active === id ? colors.onDark : colors.muted} name={icon} size={22} />
      <Text style={[s.dockLabel, active === id && s.dockLabelActive]}>{label}</Text>
    </Pressable>)}
  </View>;
}

export function WorkspaceSections({ activeScreen, onNavigate }: { activeScreen: ShellScreen; onNavigate: (screen: ShellScreen) => void }) {
  const workspace = getWorkspace(activeScreen);
  const sections: ReadonlyArray<{ id: ShellScreen; label: string }> = workspace === 'production'
    ? [{ id: 'production', label: 'Facilities' }, { id: 'research', label: 'Research' }]
    : workspace === 'inventory'
      ? [{ id: 'inventory', label: 'Inventory' }, { id: 'sales', label: 'Orders' }, { id: 'finance', label: 'Finance' }]
      : [];
  if (sections.length === 0) return null;
  return <View accessibilityLabel={`${workspace === 'production' ? 'Production' : 'Trade'} sections`} style={s.sections}>
    {sections.map(({ id, label }) => {
      const selected = id === activeScreen || (id === 'inventory' && activeScreen === 'market');
      return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => onNavigate(id)} style={[s.section, selected && s.sectionActive]}><Text style={[s.sectionLabel, selected && s.sectionLabelActive]}>{label}</Text></Pressable>;
    })}
  </View>;
}

export function TutorialNavigationItem({ active, highlight, icon, label, navigationRef, onLayout, onPress }: { active: boolean; highlight?: boolean; icon: string; label: string; navigationRef?: Ref<View>; onLayout?: () => void; onPress: () => void }) {
  return <Pressable ref={navigationRef} accessibilityLabel={`${label} tab`} accessibilityRole="tab" accessibilityState={{ selected: active }} onLayout={onLayout} onPress={onPress} style={[s.tutorialItem, active && s.tutorialItemActive, highlight && s.tutorialHighlight]}>
    <MaterialCommunityIcons color={active ? colors.primary : colors.muted} name={icon as never} size={18} /><Text style={[s.tutorialLabel, active && s.tutorialLabelActive]}>{label}</Text>
  </Pressable>;
}

const moreItems: ReadonlyArray<{ id: ShellScreen; label: string; description: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = [
  { id: 'pedia', label: 'IndustriPedia', description: 'Explore the game, resources and customers', icon: 'book-open-page-variant-outline' },
  { id: 'achievements', label: 'Achievements', description: 'Review your company milestones', icon: 'trophy-outline' },
  { id: 'profile', label: 'Profile & companies', description: 'Manage your local player and companies', icon: 'account-outline' },
  { id: 'settings', label: 'Settings', description: 'Device and session options', icon: 'cog-outline' },
  { id: 'leaderboard', label: 'Leaderboard', description: 'Company standings', icon: 'format-list-numbered' },
];

export function MoreHub({ onNavigate, onLogout, showAdmin }: { onNavigate: (screen: ShellScreen) => void; onLogout: () => void; showAdmin: boolean }) {
  const items = showAdmin ? [...moreItems, { id: 'admin' as const, label: 'Admin dashboard', description: 'Development controls', icon: 'shield-outline' as const }] : moreItems;
  return <View style={s.hub}>
    <Text style={s.eyebrow}>YOUR COMPANY / DIRECTORY</Text><Text accessibilityRole="header" style={s.hubTitle}>More</Text>
    <Text style={s.hubCopy}>Company records, reference and device settings.</Text>
    <View style={s.hubList}>{items.map(({ id, label, description, icon }) => <Pressable key={id} accessibilityRole="button" onPress={() => onNavigate(id)} style={s.hubRow}>
      <View style={s.hubIcon}><MaterialCommunityIcons color={colors.primary} name={icon} size={22} /></View><View style={s.hubRowText}><Text style={s.hubRowTitle}>{label}</Text><Text style={s.hubRowCopy}>{description}</Text></View><MaterialCommunityIcons color={colors.muted} name="chevron-right" size={22} />
    </Pressable>)}</View>
    <Pressable accessibilityRole="button" onPress={onLogout} style={s.logout}><MaterialCommunityIcons color={colors.error} name="logout" size={20} /><Text style={s.logoutText}>Log out</Text></Pressable>
  </View>;
}

export function HubBack({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={onPress} style={s.back}><MaterialCommunityIcons color={colors.primary} name="arrow-left" size={20} /><Text style={s.backText}>Back</Text></Pressable>;
}

const s = StyleSheet.create({
  dock: { backgroundColor: colors.primary, flexDirection: 'row', paddingHorizontal: 6, paddingVertical: 5 },
  dockItem: { alignItems: 'center', borderRadius: 8, flex: 1, gap: 2, justifyContent: 'center', minHeight: 54, paddingHorizontal: 2 },
  dockItemActive: { backgroundColor: colors.accent },
  dockLabel: { color: '#D5DBD6', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  dockLabelActive: { color: colors.onDark },
  sections: { backgroundColor: colors.surface, borderBottomColor: '#D8CBB7', borderBottomWidth: 1, flexDirection: 'row', paddingHorizontal: 8 },
  section: { alignItems: 'center', borderBottomColor: 'transparent', borderBottomWidth: 3, flex: 1, justifyContent: 'center', minHeight: 48, paddingHorizontal: 4, paddingVertical: 4 },
  sectionActive: { borderBottomColor: colors.accent },
  sectionLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  sectionLabelActive: { color: colors.charcoal, fontWeight: '800' },
  tutorialItem: { alignItems: 'center', borderRadius: 3, flex: 1, gap: 2, justifyContent: 'center', minHeight: 52 },
  tutorialItemActive: { backgroundColor: colors.paleGreen },
  tutorialHighlight: { borderColor: '#FFD54F', borderWidth: 2 },
  tutorialLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  tutorialLabelActive: { color: colors.primary, fontWeight: '800' },
  hub: { gap: 6 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  hubTitle: { color: colors.charcoal, fontSize: 34, fontWeight: '800' },
  hubCopy: { color: colors.muted, lineHeight: 20, marginBottom: 12 },
  hubList: { borderTopColor: '#D8CBB7', borderTopWidth: 1 },
  hubRow: { alignItems: 'center', borderBottomColor: '#D8CBB7', borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 72, paddingVertical: 10 },
  hubIcon: { alignItems: 'center', backgroundColor: colors.paleGreen, borderRadius: 8, height: 44, justifyContent: 'center', width: 44 },
  hubRowText: { flex: 1, gap: 3 },
  hubRowTitle: { color: colors.charcoal, fontSize: 16, fontWeight: '700' },
  hubRowCopy: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  logout: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 8, minHeight: 48, paddingHorizontal: 8 },
  logoutText: { color: colors.error, fontWeight: '700' },
  back: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 6, minHeight: 44, paddingRight: 12 },
  backText: { color: colors.primary, fontWeight: '700' },
});
