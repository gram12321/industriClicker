import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { DeleteCompanyCard } from '@/ui/dashboard/components/cards/DeleteCompanyCard';

export function ProfileScreen({ companyName, playerName, onDeleteCompany, onManageCompanies, onReplayTutorial }: { companyName: string; playerName: string; onDeleteCompany: () => Promise<boolean>; onManageCompanies: () => Promise<void>; onReplayTutorial: () => Promise<void> }) {
  const [task, setTask] = useState<'overview' | 'companies' | 'tutorial' | 'delete'>('overview');
  useEffect(() => {
    if (task === 'overview') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setTask('overview'); return true; });
    return () => subscription.remove();
  }, [task]);
  const tasks = [
    { id: 'companies' as const, title: 'Manage companies', description: 'Return to your local company portfolio.' },
    { id: 'tutorial' as const, title: 'Replay tutorial', description: 'Restart the company and Production tutorial.' },
    { id: 'delete' as const, title: 'Delete active company', description: 'Review the option to delete this company.' },
  ];
  return <>
    <View style={styles.hero}><Text style={styles.eyebrow}>PLAYER / DEVICE</Text><Text accessibilityRole="header" style={styles.heroTitle}>{task === 'overview' ? 'Local player profile' : task === 'companies' ? 'Company portfolio' : task === 'tutorial' ? 'Tutorial' : 'Delete company'}</Text><Text style={styles.heroCopy}>{playerName} / {companyName}</Text></View>
    {task === 'overview' ? <>
      <Text style={styles.description}>Manage the companies stored on this device.</Text>
      {tasks.map((item) => <Pressable accessibilityRole="button" key={item.id} onPress={() => setTask(item.id)} style={styles.row}><View style={styles.rowBody}><Text style={styles.title}>{item.title}</Text><Text style={styles.description}>{item.description}</Text></View><Text style={styles.arrow}>{'>'}</Text></Pressable>)}
    </> : <>
      <Button icon="arrow-left" onPress={() => setTask('overview')} style={styles.back}>Profile</Button>
      {task === 'companies' && <View style={styles.panel}><Text style={styles.title}>Manage companies</Text><Text style={styles.description}>Return to the local player and company selector. Your companies remain saved on this device.</Text><Button mode="contained" onPress={() => { void onManageCompanies(); }}>Manage companies</Button></View>}
      {task === 'tutorial' && <View style={styles.panel}><Text style={styles.title}>Company orientation</Text><Text style={styles.description}>Restart the company and Production tutorial.</Text><Button mode="contained" onPress={() => { void onReplayTutorial(); }}>Restart tutorial</Button></View>}
      {task === 'delete' && <DeleteCompanyCard onDeleteCompany={onDeleteCompany} />}
    </>}
  </>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#172C35', gap: 8, padding: 20 },
  eyebrow: { color: '#F3B399', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  heroTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  heroCopy: { color: '#E8E3D8', lineHeight: 21 },
  description: { color: '#526067', lineHeight: 21 },
  title: { color: '#172C35', fontSize: 17, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: '#FFFCF5', borderBottomColor: '#D5CABB', borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 72, padding: 14 },
  rowBody: { flex: 1, gap: 4 },
  arrow: { color: '#A44428', fontSize: 22, fontWeight: '700' },
  panel: { backgroundColor: '#FFFCF5', gap: 12, padding: 16 },
  back: { alignSelf: 'flex-start', marginLeft: -12 },
});
