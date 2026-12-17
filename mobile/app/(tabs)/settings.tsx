import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  clearAllAppData,
  getSettings,
  saveSettings,
} from '../../src/db/database';
import { checkGeminiServiceHealth } from '../../src/services/gemini';
import {
  createLocalBackupFile,
  deleteLocalBackupFile,
  exportAllJsonMobile,
  exportRawSqliteMobile,
  formatBytes,
  getMobileStorageStats,
  importBackupFromPicker,
  listLocalBackupFiles,
  MobileBackupFile,
  restoreFromBackupFile,
  shareLocalFile,
} from '../../src/services/storage';
import { useAppTheme } from '../../src/theme/ThemeContext';
import { AppSettings } from '../../src/types/models';

type SettingsSection = 'overview' | 'storage' | 'backup' | 'privacy' | 'about';

export default function SettingsScreen() {
  const { colors, setThemeMode, lockNow } = useAppTheme();
  const [section, setSection] = useState<SettingsSection>('overview');
  const [settings, setSettings] = useState<AppSettings>({
    profileName: '',
    profileRole: '',
    theme: 'dark',
    biometricLockEnabled: false,
    aiEnabled: true,
    offlineOnlyMode: false,
    aiConsentMode: 'always_ask',
    storageBudgetGb: 10,
  });
  const [profileName, setProfileName] = useState('');
  const [profileRole, setProfileRole] = useState('');
  const [budgetInput, setBudgetInput] = useState('10');
  const [aiConnected, setAiConnected] = useState<boolean | null>(null);
  const [backups, setBackups] = useState<MobileBackupFile[]>([]);
  const [storage, setStorage] = useState({
    databaseBytes: 0,
    attachmentsBytes: 0,
    backupsBytes: 0,
    totalBytes: 0,
    budgetBytes: 10 * 1024 * 1024 * 1024,
    usageRatio: 0,
    isApproachingLimit: false,
  });
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const refresh = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
    setProfileName(s.profileName);
    setProfileRole(s.profileRole);
    setBudgetInput(String(s.storageBudgetGb));
    setThemeMode(s.theme === 'light' ? 'light' : 'dark');
    const [stats, bakFiles, healthy] = await Promise.all([
      getMobileStorageStats(s.storageBudgetGb),
      listLocalBackupFiles(),
      checkGeminiServiceHealth(),
    ]);
    setStorage(stats);
    setBackups(bakFiles);
    setAiConnected(healthy);
  }, [setThemeMode]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const updateSetting = async (patch: Partial<AppSettings>) => {
    await saveSettings(patch);
    if (patch.theme) {
      setThemeMode(patch.theme);
    }
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <View>
        <Text style={[styles.pageTitle, { color: colors.text }]}>Settings</Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>
          Local storage, privacy controls, security, and appearance
        </Text>
      </View>

      {/* Sub-navigation Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
        {(
          [
            { id: 'overview', label: 'Preferences' },
            { id: 'storage', label: 'Storage' },
            { id: 'backup', label: 'Backup & Export' },
            { id: 'privacy', label: 'Privacy' },
            { id: 'about', label: 'About' },
          ] as { id: SettingsSection; label: string }[]
        ).map((t) => {
          const active = section === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setSection(t.id)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? colors.accent : colors.card,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? '#FFFFFF' : colors.textMuted }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {notice && (
        <View style={[styles.noticeBanner, { borderColor: colors.success }]}>
          <Text style={{ color: colors.success, fontSize: 12, fontWeight: '600' }}>{notice}</Text>
        </View>
      )}

      {/* PREFERENCES */}
      {section === 'overview' && (
        <View style={styles.sectionGap}>
          {/* Profile */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile</Text>
            <Text style={[styles.label, { color: colors.textMuted }]}>Display Name</Text>
            <TextInput
              value={profileName}
              onChangeText={setProfileName}
              placeholder="Your name"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border },
              ]}
            />
            <Text style={[styles.label, { color: colors.textMuted }]}>Role / Context</Text>
            <TextInput
              value={profileRole}
              onChangeText={setProfileRole}
              placeholder="Your role or focus area"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border },
              ]}
            />
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              onPress={async () => {
                await updateSetting({
                  profileName: profileName.trim(),
                  profileRole: profileRole.trim(),
                });
                showNotice('Profile saved to local SQLite.');
              }}
            >
              <Text style={styles.primaryBtnText}>Save Profile</Text>
            </Pressable>
          </View>

          {/* Appearance & Biometric Security */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Currently using {settings.theme === 'dark' ? 'Dark' : 'Light'} mode
                </Text>
              </View>
              <View style={[styles.segmentWrap, { backgroundColor: colors.inputBg }]}>
                {(['dark', 'light'] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    onPress={() => void updateSetting({ theme: mode })}
                    style={[
                      styles.segmentBtn,
                      settings.theme === mode && { backgroundColor: colors.accent },
                    ]}
                  >
                    <Text
                      style={{
                        color: settings.theme === mode ? '#FFFFFF' : colors.textMuted,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {mode === 'dark' ? 'Dark' : 'Light'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Biometric App Lock</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Require biometric unlock when opening TrackFlow AI
                </Text>
              </View>
              <Switch
                value={settings.biometricLockEnabled}
                onValueChange={async (val) => {
                  await updateSetting({ biometricLockEnabled: val });
                }}
              />
            </View>
            {settings.biometricLockEnabled && (
              <Pressable
                style={[styles.secondaryBtn, { backgroundColor: colors.cardAlt }]}
                onPress={lockNow}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Lock Now</Text>
              </Pressable>
            )}
          </View>

          {/* AI Configuration */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Assistance (Optional)</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {aiConnected === true
                    ? 'Connected automatically to your account Gemini service.'
                    : aiConnected === false
                    ? 'Offline parser active (connect internet to sync with your Gemini service).'
                    : 'Checking Gemini service connection...'}
                </Text>
              </View>
              <Switch
                value={settings.aiEnabled}
                onValueChange={(val) => void updateSetting({ aiEnabled: val })}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Offline-Only Mode</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Force local parser &amp; SQLite search without network AI calls
                </Text>
              </View>
              <Switch
                value={settings.offlineOnlyMode}
                onValueChange={(val) => void updateSetting({ offlineOnlyMode: val })}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Consent Policy</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  Ask before sending selected records to Gemini
                </Text>
              </View>
              <Pressable
                style={[styles.secondaryBtn, { backgroundColor: colors.cardAlt }]}
                onPress={() =>
                  void updateSetting({
                    aiConsentMode:
                      settings.aiConsentMode === 'always_ask' ? 'session_approved' : 'always_ask',
                  })
                }
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  {settings.aiConsentMode === 'always_ask' ? 'Always Ask' : 'Session Approved'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* STORAGE */}
      {section === 'storage' && (
        <View style={styles.sectionGap}>
          {storage.isApproachingLimit && (
            <View style={[styles.warnBanner, { borderColor: colors.warning }]}>
              <Text style={{ color: colors.warning, fontSize: 13, fontWeight: '700' }}>
                Approaching Soft Storage Budget
              </Text>
              <Text style={{ color: colors.warning, fontSize: 12 }}>
                Current usage ({formatBytes(storage.totalBytes)}) reached{' '}
                {Math.round(storage.usageRatio * 100)}% of {settings.storageBudgetGb} GB.
              </Text>
            </View>
          )}

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Local Storage Breakdown</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              Soft budget of {settings.storageBudgetGb} GB (does not pre-allocate disk space)
            </Text>

            <View style={styles.statsGrid}>
              <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>SQLite Database</Text>
                <Text style={[styles.statVal, { color: colors.text }]}>
                  {formatBytes(storage.databaseBytes)}
                </Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Attachments</Text>
                <Text style={[styles.statVal, { color: colors.text }]}>
                  {formatBytes(storage.attachmentsBytes)}
                </Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Local Backups</Text>
                <Text style={[styles.statVal, { color: colors.text }]}>
                  {formatBytes(storage.backupsBytes)}
                </Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Total App Data</Text>
                <Text style={[styles.statVal, { color: colors.accent }]}>
                  {formatBytes(storage.totalBytes)}
                </Text>
              </View>
            </View>

            <View style={{ gap: 6, marginTop: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Soft Budget Utilization</Text>
                <Text style={[styles.meta, { color: colors.text }]}>
                  {formatBytes(storage.totalBytes)} / {settings.storageBudgetGb} GB
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.cardAlt }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: storage.isApproachingLimit ? colors.warning : colors.accent,
                      width: `${Math.min(100, Math.max(3, storage.usageRatio * 100))}%`,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.label, { color: colors.textMuted }]}>
              Configurable Soft Budget (GB)
            </Text>
            <View style={styles.row}>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { flex: 1, backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border },
                ]}
              />
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.accent, paddingHorizontal: 18 }]}
                onPress={async () => {
                  const val = Math.max(0.001, Number(budgetInput) || 10);
                  await updateSetting({ storageBudgetGb: val });
                  await refresh();
                  showNotice(`Soft storage budget updated to ${val} GB.`);
                }}
              >
                <Text style={styles.primaryBtnText}>Update</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* BACKUP & EXPORT */}
      {section === 'backup' && (
        <View style={styles.sectionGap}>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Manual Backup &amp; Export</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              Backups stay locally on your phone. Use Import Backup (.json) to transfer records from your browser preview into this Android app.
            </Text>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              onPress={async () => {
                await createLocalBackupFile();
                await refresh();
                showNotice('Local backup snapshot saved.');
              }}
            >
              <Text style={styles.primaryBtnText}>Create Backup Snapshot</Text>
            </Pressable>

            <View style={styles.row}>
              <Pressable
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: colors.cardAlt }]}
                onPress={() => void exportAllJsonMobile()}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Export All JSON</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: colors.cardAlt }]}
                onPress={async () => {
                  try {
                    await exportRawSqliteMobile();
                  } catch (e) {
                    Alert.alert('Export Error', e instanceof Error ? e.message : 'Failed to export SQLite DB.');
                  }
                }}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Export .sqlite DB</Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.secondaryBtn, { backgroundColor: colors.cardAlt }]}
              onPress={async () => {
                try {
                  const fileName = await importBackupFromPicker();
                  if (fileName) {
                    await refresh();
                    showNotice(`Imported "${fileName}" into SQLite.`);
                  }
                } catch (e) {
                  Alert.alert('Import Error', e instanceof Error ? e.message : 'Invalid backup JSON file.');
                }
              }}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Import Backup (.json from Preview or Device)
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Saved Local Snapshots ({backups.length})
            </Text>
            {backups.length === 0 ? (
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                No local snapshots created yet.
              </Text>
            ) : (
              backups.map((b) => (
                <View
                  key={b.uri}
                  style={[styles.snapshotRow, { borderTopColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
                      {b.name}
                    </Text>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {formatBytes(b.sizeBytes)}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                    onPress={() => void shareLocalFile(b.uri)}
                  >
                    <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>Share</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: 'rgba(124,92,255,0.16)' }]}
                    onPress={() =>
                      Alert.alert(
                        'Restore Snapshot?',
                        `Replace active SQLite data with "${b.name}"?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Restore',
                            onPress: async () => {
                              await restoreFromBackupFile(b.uri);
                              await refresh();
                              showNotice('Snapshot restored.');
                            },
                          },
                        ]
                      )
                    }
                  >
                    <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '600' }}>Restore</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: 'rgba(239,68,68,0.14)' }]}
                    onPress={() =>
                      Alert.alert('Delete Snapshot?', `Delete "${b.name}"?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: async () => {
                            await deleteLocalBackupFile(b.uri);
                            await refresh();
                          },
                        },
                      ])
                    }
                  >
                    <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>Delete</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: 'rgba(239,68,68,0.35)' }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Erase Local Data</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              Permanently deletes all projects, tasks, daily logs, notes, and attachments on this device.
            </Text>
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.danger }]}
              onPress={() =>
                Alert.alert(
                  'Erase All Local Records?',
                  'This cannot be undone unless you saved a backup file.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Erase Everything',
                      style: 'destructive',
                      onPress: async () => {
                        await clearAllAppData();
                        await refresh();
                        showNotice('All local records erased.');
                      },
                    },
                  ]
                )
              }
            >
              <Text style={styles.primaryBtnText}>Clear All Data</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* PRIVACY */}
      {section === 'privacy' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Local-First Privacy Architecture</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            • 100% On-Device Storage: All projects, tasks, daily updates, notes, attachments, and snapshots live exclusively in your phone&apos;s local SQLite database and private app folder.
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            • No External Database: TrackFlow AI never uses cloud databases, telemetry trackers, or automatic background uploads.
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            • Explicit AI Consent &amp; Data Minimization: AI features are optional. TrackFlow asks for consent before sending only relevant retrieved records (never your full database) to Google Gemini using stateless processing.
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            • User-Controlled Exports: Data leaves your phone only when you explicitly share a PDF, CSV, JSON backup, or `.sqlite` export.
          </Text>
        </View>
      )}

      {/* ABOUT */}
      {section === 'about' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>TrackFlow AI</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            Private, local-first personal &amp; professional work tracker (Android APK)
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Built natively with React Native, Expo Router, on-device SQLite (`expo-sqlite`), private file storage (`expo-file-system`), Android Biometric Lock (`expo-local-authentication`), and optional Gemini AI integration connected to your account.
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            Tip: To move records between the web preview and your Android app, export a JSON backup in Settings → Backup &amp; Export and import it here.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  pageTitle: { fontSize: 22, fontWeight: '700' },
  tabsRow: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  tabText: { fontSize: 12, fontWeight: '600' },
  noticeBanner: {
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warnBanner: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  sectionGap: { gap: 14 },
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '500' },
  meta: { fontSize: 12, lineHeight: 17 },
  body: { fontSize: 13, lineHeight: 20 },
  input: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    fontSize: 14,
  },
  divider: { height: 1, marginVertical: 4 },
  segmentWrap: { flexDirection: 'row', padding: 3, borderRadius: 10, gap: 4 },
  segmentBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  primaryBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  secondaryBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center' },
  secondaryBtnText: { fontWeight: '600', fontSize: 13 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statBox: { width: '48%', borderRadius: 12, padding: 12, gap: 4 },
  statVal: { fontSize: 16, fontWeight: '700' },
  progressTrack: { height: 8, borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 99 },
  snapshotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
});
