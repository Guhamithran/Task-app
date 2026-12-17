import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { getSettings, saveSettings } from '../../src/db/database';
import { getStoredGeminiApiKey, setStoredGeminiApiKey } from '../../src/services/secureStore';
import { createLocalBackupFile, getMobileStorageStats } from '../../src/services/storage';

export default function SettingsScreen() {
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [storageText, setStorageText] = useState('Calculating...');

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const s = await getSettings();
        setBiometricEnabled(s.biometricLockEnabled);
        const key = await getStoredGeminiApiKey();
        setHasKey(Boolean(key));
        const stats = await getMobileStorageStats(s.storageBudgetGb);
        setStorageText(
          `DB: ${stats.databaseBytes} B · Attachments: ${stats.attachmentsBytes} B · Backups: ${stats.backupsBytes} B · Soft Limit: ${s.storageBudgetGb} GB`
        );
      })();
    }, [])
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Biometric App Lock</Text>
          <Switch
            value={biometricEnabled}
            onValueChange={async (val) => {
              setBiometricEnabled(val);
              await saveSettings({ biometricLockEnabled: val });
            }}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Optional Gemini API Key (SecureStore)</Text>
        <Text style={styles.meta}>
          {hasKey ? 'Key stored securely in Android Keystore via Expo SecureStore.' : 'No key stored. Non-AI features work offline.'}
        </Text>
        <TextInput
          value={apiKeyInput}
          onChangeText={setApiKeyInput}
          secureTextEntry
          placeholder="Paste optional Gemini API key..."
          placeholderTextColor="#64748B"
          style={styles.input}
        />
        <Pressable
          style={styles.btn}
          onPress={async () => {
            await setStoredGeminiApiKey(apiKeyInput);
            setApiKeyInput('');
            setHasKey(Boolean(await getStoredGeminiApiKey()));
            Alert.alert('Saved', 'API key configuration updated in SecureStore.');
          }}
        >
          <Text style={styles.btnText}>Save Key in SecureStore</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Local Storage &amp; Backup</Text>
        <Text style={styles.meta}>{storageText}</Text>
        <Pressable
          style={styles.btn}
          onPress={async () => {
            const uri = await createLocalBackupFile();
            Alert.alert('Backup Saved', `Stored locally at:\n${uri}`);
          }}
        >
          <Text style={styles.btnText}>Create Manual Local Backup</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 14 },
  card: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F2F4F8', fontSize: 15, fontWeight: '600' },
  meta: { color: '#949DB2', fontSize: 12 },
  input: { backgroundColor: '#0B0D12', color: '#F2F4F8', borderRadius: 10, padding: 12 },
  btn: { backgroundColor: '#7C5CFF', borderRadius: 10, padding: 12, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
});
