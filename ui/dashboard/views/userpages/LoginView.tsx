import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { STARTING_CONDITIONS, useCompanySessionStore } from '@/game/company';
import { colors } from '@/theme';
import { APP_ICONS } from '@/icons';
import { DocumentationDialog, type DocumentationKind } from '@/ui/dashboard/components/dialog/DocumentationDialog';

export function LoginView() {
  const [playerName, setPlayerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [task, setTask] = useState<'choose' | 'create-player' | 'create-company'>('choose');
  const [documentationKind, setDocumentationKind] = useState<DocumentationKind>(null);
  const profiles = useCompanySessionStore((state) => state.profiles);
  const selectedProfile = useCompanySessionStore((state) => state.selectedProfile);
  const companies = useCompanySessionStore((state) => state.companies);
  const error = useCompanySessionStore((state) => state.error);
  const isSwitching = useCompanySessionStore((state) => state.isSwitching);
  const createProfile = useCompanySessionStore((state) => state.createProfile);
  const selectProfile = useCompanySessionStore((state) => state.selectProfile);
  const createCompany = useCompanySessionStore((state) => state.createCompany);
  const activateCompany = useCompanySessionStore((state) => state.activateCompany);
  const logout = useCompanySessionStore((state) => state.logout);

  useEffect(() => {
    if (task === 'choose') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isSwitching) setTask('choose');
      return true;
    });
    return () => subscription.remove();
  }, [task, isSwitching]);
  const submitProfile = async () => {
    if (await createProfile(playerName)) { setPlayerName(''); setTask('choose'); }
  };
  const submitCompany = async () => {
    if (await createCompany(companyName, 'standard')) { setCompanyName(''); setTask('choose'); }
  };
  const creatingPlayer = !selectedProfile && (task === 'create-player' || profiles.length === 0);
  const creatingCompany = !!selectedProfile && task === 'create-company';

  return <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>INDUSTRI CLICKER / LOCAL SESSION</Text>
        <Text accessibilityRole="header" style={styles.heroTitle}>{creatingPlayer ? 'Create a player' : creatingCompany ? 'Start a company' : selectedProfile ? 'Choose a company' : 'Choose a player'}</Text>
        <Text style={styles.heroDescription}>Your companies are saved only on this device.</Text>
      </View>
      {creatingPlayer ? <>
        {profiles.length > 0 && <Button disabled={isSwitching} icon="arrow-left" onPress={() => setTask('choose')} style={styles.back}>All players</Button>}
        <View style={styles.form}><Text style={styles.title}>Local player profile</Text><Text style={styles.description}>This is not an online account. It simply groups your companies on this device.</Text><TextInput autoCapitalize="words" label="Player name" mode="outlined" onChangeText={setPlayerName} value={playerName} /><Button disabled={isSwitching} icon={APP_ICONS.account} loading={isSwitching} mode="contained" onPress={submitProfile}>Create player</Button></View>
      </> : creatingCompany ? <>
        <Button disabled={isSwitching} icon="arrow-left" onPress={() => setTask('choose')} style={styles.back}>All companies</Button>
        <View style={styles.form}><Text style={styles.title}>Company details</Text><Text style={styles.description}>Choose your company name and review its first starting condition.</Text><TextInput autoCapitalize="words" label="Company name" mode="outlined" onChangeText={setCompanyName} value={companyName} /><View style={styles.condition}><Text style={styles.eyebrow}>STARTING CONDITION</Text><Text style={styles.title}>{STARTING_CONDITIONS.standard.name}</Text><Text style={styles.description}>{STARTING_CONDITIONS.standard.description}</Text><Text style={styles.detail}>{STARTING_CONDITIONS.standard.openingFundsDescription}</Text></View><Button disabled={isSwitching} loading={isSwitching} mode="contained" onPress={submitCompany}>Create company</Button><Button disabled={isSwitching} onPress={() => setTask('choose')}>Cancel</Button></View>
      </> : selectedProfile ? <>
        <View style={styles.identity}><Text style={styles.eyebrow}>LOCAL PLAYER</Text><Text style={styles.title}>{selectedProfile.displayName}</Text><Text style={styles.description}>Choose a company, or begin a new standard company.</Text></View>
        <Button disabled={isSwitching} icon={APP_ICONS.add} mode="contained" onPress={() => setTask('create-company')}>Create company</Button>
        <Text style={styles.sectionLabel}>YOUR COMPANIES</Text>
        {companies.length === 0 ? <Text style={styles.description}>No companies yet. Create your first company to begin.</Text> : companies.map((company) => <Pressable accessibilityLabel={`Open ${company.displayName}`} accessibilityRole="button" disabled={isSwitching} key={company.id} onPress={() => { void activateCompany(company.id); }} style={styles.row}><View style={styles.rowText}><Text style={styles.rowTitle}>{company.displayName}</Text><Text style={styles.description}>{`${STARTING_CONDITIONS[company.startingConditionId].name} / saved on this device`}</Text></View><Text style={styles.arrow}>{'>'}</Text></Pressable>)}
        <Button disabled={isSwitching} onPress={() => { setTask('choose'); void logout(); }}>Choose another player</Button>
        <View style={styles.note}><Text style={styles.sectionLabel}>THIS-DEVICE LEADERBOARD</Text><Text style={styles.description}>Company ranking will appear here later. Online leaderboards require server validation and are not enabled.</Text></View>
      </> : <>
        <Text style={styles.description}>Select a local player to open their company portfolio.</Text>
        {profiles.map((profile) => <Pressable accessibilityLabel={`Choose ${profile.displayName}`} accessibilityRole="button" disabled={isSwitching} key={profile.id} onPress={() => { void selectProfile(profile.id); }} style={styles.row}><View style={styles.rowText}><Text style={styles.rowTitle}>{profile.displayName}</Text><Text style={styles.description}>Local company portfolio</Text></View><Text style={styles.arrow}>{'>'}</Text></Pressable>)}
        <Button disabled={isSwitching} icon={APP_ICONS.account} mode="outlined" onPress={() => setTask('create-player')}>Create local player</Button>
      </>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <View style={styles.documentationActions}><Button compact icon="file-document-outline" onPress={() => setDocumentationKind('readme')}>README</Button><Button compact icon="history" onPress={() => setDocumentationKind('version-log')}>Version log</Button></View>
    </ScrollView>
    <DocumentationDialog kind={documentationKind} onClose={() => setDocumentationKind(null)} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.softBackground, flex: 1 },
  content: { gap: 14, padding: 16, paddingBottom: 32 },
  hero: { backgroundColor: '#172C35', gap: 8, padding: 20 },
  eyebrow: { color: '#A44428', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  heroEyebrow: { color: '#F3B399', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  heroTitle: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  heroDescription: { color: '#E8E3D8', lineHeight: 21 },
  title: { color: '#172C35', fontSize: 21, fontWeight: '800' },
  description: { color: colors.muted, lineHeight: 21 },
  detail: { color: colors.primary, fontSize: 13, fontWeight: '700', lineHeight: 20 },
  form: { backgroundColor: colors.surface, borderColor: '#D5CABB', borderWidth: 1, gap: 14, padding: 16 },
  identity: { backgroundColor: colors.surface, gap: 5, padding: 16 },
  condition: { backgroundColor: colors.softBackground, gap: 6, padding: 12 },
  sectionLabel: { color: '#A44428', fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  row: { alignItems: 'center', backgroundColor: colors.surface, borderBottomColor: '#D5CABB', borderBottomWidth: 1, flexDirection: 'row', gap: 8, minHeight: 70, padding: 14 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: { color: '#172C35', fontSize: 16, fontWeight: '800' },
  arrow: { color: '#A44428', fontSize: 22, fontWeight: '700' },
  note: { borderLeftColor: '#B64D2B', borderLeftWidth: 3, gap: 5, paddingLeft: 12 },
  back: { alignSelf: 'flex-start', marginLeft: -12 },
  error: { color: colors.error, lineHeight: 20 },
  documentationActions: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
