import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { APP_ICONS } from '@/icons';

export function SettingsScreen({ onLogout }: { onLogout: () => Promise<void> }) {
  const [showSession, setShowSession] = useState(false);
  useEffect(() => {
    if (!showSession) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setShowSession(false); return true; });
    return () => subscription.remove();
  }, [showSession]);
  return <>
    <View style={styles.hero}><Text style={styles.eyebrow}>SETTINGS / DEVICE</Text><Text accessibilityRole="header" style={styles.title}>{showSession ? 'Local session' : 'Game controls'}</Text><Text style={styles.heroCopy}>Manage this local session and replay the company orientation.</Text></View>
    {showSession ? <><Button icon="arrow-left" onPress={() => setShowSession(false)} style={styles.back}>Settings</Button><View style={styles.panel}><Text style={styles.panelTitle}>Log out</Text><Text style={styles.description}>Return to the local player and company selector. Your companies remain saved on this device.</Text><Button icon={APP_ICONS.logout} mode="contained" onPress={() => { void onLogout(); }}>Log out</Button></View></> : <Pressable accessibilityRole="button" onPress={() => setShowSession(true)} style={styles.row}><View style={styles.rowText}><Text style={styles.panelTitle}>Local session</Text><Text style={styles.description}>Log out and return to the player selector.</Text></View><Text style={styles.arrow}>{'>'}</Text></Pressable>}
  </>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#172C35', gap: 8, padding: 20 },
  eyebrow: { color: '#F3B399', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  heroCopy: { color: '#E8E3D8', lineHeight: 21 },
  description: { color: '#526067', lineHeight: 21 },
  panelTitle: { color: '#172C35', fontSize: 17, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: '#FFFCF5', flexDirection: 'row', gap: 12, minHeight: 72, padding: 14 },
  rowText: { flex: 1, gap: 4 },
  arrow: { color: '#A44428', fontSize: 22, fontWeight: '700' },
  panel: { backgroundColor: '#FFFCF5', gap: 12, padding: 16 },
  back: { alignSelf: 'flex-start', marginLeft: -12 },
});
