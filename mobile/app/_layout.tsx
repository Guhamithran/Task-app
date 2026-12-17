import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getDb, getSettings } from '../src/db/database';
import { authenticateWithBiometrics } from '../src/services/biometrics';
import { ThemeProvider, useAppTheme } from '../src/theme/ThemeContext';

function ThemedStack() {
  const { theme, colors } = useAppTheme();
  return (
    <>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="project/[id]" options={{ title: 'Project Folder' }} />
        <Stack.Screen name="smart-segregate" options={{ title: 'Smart AI Segregation' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [initialTheme, setInitialTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    (async () => {
      await getDb();
      const s = await getSettings();
      setInitialTheme(s.theme === 'light' ? 'light' : 'dark');
      if (s.biometricLockEnabled) {
        setLocked(true);
        const ok = await authenticateWithBiometrics();
        if (ok) setLocked(false);
      }
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <Text style={styles.title}>TrackFlow AI</Text>
        <Text style={styles.sub}>Opening local SQLite storage...</Text>
      </View>
    );
  }

  if (locked) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <Text style={styles.title}>TrackFlow AI Locked</Text>
        <Text style={styles.sub}>Verify Android biometrics to access local records.</Text>
        <Pressable
          style={styles.button}
          onPress={async () => {
            const ok = await authenticateWithBiometrics();
            if (ok) setLocked(false);
          }}
        >
          <Text style={styles.buttonText}>Unlock with Biometrics</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ThemeProvider initialTheme={initialTheme} onLockNow={() => setLocked(true)}>
      <ThemedStack />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#0B0D12',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: { color: '#F2F4F8', fontSize: 20, fontWeight: '700' },
  sub: { color: '#949DB2', fontSize: 13, textAlign: 'center' },
  button: {
    marginTop: 12,
    backgroundColor: '#7C5CFF',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
});
