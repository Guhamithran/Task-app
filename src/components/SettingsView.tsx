import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  Fingerprint,
  HardDrive,
  Info,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppSettings, LocalBackupRecord, StorageBreakdown } from '../types/trackflow';
import { downloadBinaryFile, downloadTextFile, formatBytes } from '../services/exportService';
import { ConfirmDialog } from './Overlays';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  storage: StorageBreakdown;
  backups: LocalBackupRecord[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onLockNow: () => void;
  onCreateBackup: () => Promise<void>;
  onRestoreBackup: (jsonText: string) => Promise<void>;
  onDeleteBackup: (id: string) => Promise<void>;
  onExportAllJson: () => Promise<string>;
  onExportSqlite: () => Promise<Uint8Array>;
  onClearAll: () => Promise<void>;
}

type SettingsSection =
  | 'overview'
  | 'storage'
  | 'backup'
  | 'privacy'
  | 'about';

export function SettingsView({
  settings,
  storage,
  backups,
  onUpdateSettings,
  onLockNow,
  onCreateBackup,
  onRestoreBackup,
  onDeleteBackup,
  onExportAllJson,
  onExportSqlite,
  onClearAll,
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>('overview');
  const [profileName, setProfileName] = useState(settings.profileName);
  const [profileRole, setProfileRole] = useState(settings.profileRole);
  const [budgetInput, setBudgetInput] = useState(String(settings.storageBudgetGb));
  const [aiServiceConnected, setAiServiceConnected] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setAiServiceConnected(Boolean(d?.aiConfigured)))
      .catch(() => setAiServiceConnected(false));
  }, []);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    run: () => Promise<void>;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setConfirmAction({
        title: 'Restore from Imported Backup?',
        message: `Importing "${file.name}" will replace current projects, tasks, daily logs, notes, and attachments in SQLite.`,
        confirmLabel: 'Restore Backup',
        destructive: true,
        run: async () => {
          await onRestoreBackup(text);
          showNotice('Backup restored into SQLite.');
        },
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-xs text-slate-500 dark:text-[#949DB2]">
          Local storage, privacy controls, security, and appearance
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: 'Preferences' },
            { id: 'storage', label: 'Storage' },
            { id: 'backup', label: 'Backup & Export' },
            { id: 'privacy', label: 'Privacy' },
            { id: 'about', label: 'About' },
          ] as { id: SettingsSection; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              section === tab.id
                ? 'bg-[#7C5CFF] text-white'
                : 'bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-[#949DB2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusMessage && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-500">
          {statusMessage}
        </div>
      )}

      {/* PREFERENCES */}
      {section === 'overview' && (
        <div className="space-y-4">
          {/* Profile */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#949DB2] mb-1">Display Name</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Your name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#949DB2] mb-1">Role / Context</label>
                <input
                  type="text"
                  value={profileRole}
                  onChange={(e) => setProfileRole(e.target.value)}
                  placeholder="Your role or focus area"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await onUpdateSettings({ profileName: profileName.trim(), profileRole: profileRole.trim() });
                  showNotice('Profile saved to SQLite.');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-xs font-medium"
              >
                Save Profile
              </button>
            </div>
          </section>

          {/* Install on Mobile Phone */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-[#3B82F6]" />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Download / Install on Mobile</p>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Install TrackFlow AI to your Android or iOS home screen with offline local SQLite storage
                </p>
              </div>
            </div>
            <PWAInstallButton variant="full" />
          </section>

          {/* Appearance & Security */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] divide-y divide-slate-100 dark:divide-white/[0.06]">
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {settings.theme === 'dark' ? (
                  <Moon className="w-5 h-5 text-[#7C5CFF]" />
                ) : (
                  <Sun className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance</p>
                  <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                    Currently using {settings.theme === 'dark' ? 'Dark' : 'Light'} mode
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D12]">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium ${
                    settings.theme === 'dark' ? 'bg-[#7C5CFF] text-white' : 'text-slate-600 dark:text-[#949DB2]'
                  }`}
                >
                  Dark
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium ${
                    settings.theme === 'light' ? 'bg-[#7C5CFF] text-white' : 'text-slate-600 dark:text-[#949DB2]'
                  }`}
                >
                  Light
                </button>
              </div>
            </div>

            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Fingerprint className="w-5 h-5 text-[#3B82F6]" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Biometric App Lock</p>
                  <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                    Require biometric unlock when opening TrackFlow AI
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {settings.biometricLockEnabled && (
                  <button
                    type="button"
                    onClick={onLockNow}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Now</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ biometricLockEnabled: !settings.biometricLockEnabled })}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-medium transition-colors ${
                    settings.biometricLockEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {settings.biometricLockEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          </section>

          {/* AI Configuration */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] divide-y divide-slate-100 dark:divide-white/[0.06]">
            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">AI Assistance (Optional)</p>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  {aiServiceConnected === true
                    ? 'Connected automatically to your account Gemini API key via AI Studio Secrets.'
                    : aiServiceConnected === false
                    ? 'Gemini key not detected in Settings > Secrets. Offline mode remains active.'
                    : 'Checking Gemini service connection...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ aiEnabled: !settings.aiEnabled })}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-medium shrink-0 ${
                  settings.aiEnabled
                    ? 'bg-[#7C5CFF] text-white'
                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-[#949DB2]'
                }`}
              >
                {settings.aiEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Offline-Only Mode</p>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Force local parser &amp; local SQLite search without network AI calls
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ offlineOnlyMode: !settings.offlineOnlyMode })}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-medium shrink-0 ${
                  settings.offlineOnlyMode
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-[#949DB2]'
                }`}
              >
                {settings.offlineOnlyMode ? 'Offline Only' : 'Online Allowed'}
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Consent Policy</p>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Ask before transmitting selected records to Google Gemini
                </p>
              </div>
              <select
                value={settings.aiConsentMode}
                onChange={(e) =>
                  onUpdateSettings({ aiConsentMode: e.target.value as AppSettings['aiConsentMode'] })
                }
                className="min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs"
              >
                <option value="always_ask">Always Ask</option>
                <option value="session_approved">Session Approved</option>
              </select>
            </div>
          </section>
        </div>
      )}

      {/* STORAGE MANAGEMENT */}
      {section === 'storage' && (
        <div className="space-y-4">
          {storage.isApproachingLimit && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-600 dark:text-amber-300 space-y-1">
                <p className="font-semibold">Approaching Configured Soft Storage Budget</p>
                <p>
                  Current usage ({formatBytes(storage.totalBytes)}) has reached{' '}
                  {Math.round(storage.usageRatio * 100)}% of your {settings.storageBudgetGb} GB soft limit.
                </p>
              </div>
            </div>
          )}

          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <HardDrive className="w-5 h-5 text-[#7C5CFF]" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Local Storage Breakdown</h2>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Soft budget of {settings.storageBudgetGb} GB (does not pre-allocate disk space)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] p-3.5">
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">SQLite Database</p>
                <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                  {formatBytes(storage.databaseBytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] p-3.5">
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">Attachments</p>
                <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                  {formatBytes(storage.attachmentsBytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] p-3.5">
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">Local Backups</p>
                <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                  {formatBytes(storage.backupsBytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] p-3.5">
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">Total App Data</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#7C5CFF] mt-1">
                  {formatBytes(storage.totalBytes)}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-[#949DB2]">Soft Budget Utilization</span>
                <span className="font-mono tabular-nums">
                  {formatBytes(storage.totalBytes)} / {settings.storageBudgetGb} GB
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                <div
                  className={`h-full rounded-full ${storage.isApproachingLimit ? 'bg-amber-500' : 'bg-[#7C5CFF]'}`}
                  style={{ width: `${Math.min(100, Math.max(2, storage.usageRatio * 100))}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs text-slate-500 dark:text-[#949DB2] mb-1">
                  Configurable Soft Budget (GB)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.001"
                  max="100"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm font-mono"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const val = Math.max(0.001, Number(budgetInput) || 10);
                  await onUpdateSettings({ storageBudgetGb: val });
                  showNotice(`Soft storage budget updated to ${val} GB.`);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium"
              >
                Update Budget
              </button>
            </div>
          </section>
        </div>
      )}

      {/* BACKUP & RESTORE */}
      {section === 'backup' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Manual Backup & Export</h2>
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                Backups are never uploaded automatically. Keep snapshots locally or export to files.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await onCreateBackup();
                  showNotice('Local snapshot saved.');
                }}
                className="min-h-[48px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <Database className="w-4 h-4" />
                <span>Create Backup</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const json = await onExportAllJson();
                  downloadTextFile(json, `trackflow-export-${new Date().toISOString().slice(0, 10)}.json`);
                  showNotice('Full JSON archive downloaded.');
                }}
                className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Export All JSON</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const bytes = await onExportSqlite();
                  downloadBinaryFile(bytes, `trackflow-db-${new Date().toISOString().slice(0, 10)}.sqlite`);
                  showNotice('Raw SQLite database file downloaded.');
                }}
                className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Export .sqlite DB</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleImportFile}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Import Backup</span>
              </button>
            </div>
          </section>

          {/* Local Snapshot List */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Saved Local Snapshots</h3>
            {backups.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">No local snapshots created yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {backups.map((b) => (
                  <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{b.name}</p>
                      <p className="text-xs text-slate-500 dark:text-[#949DB2] font-mono tabular-nums">
                        {formatBytes(b.sizeBytes)} · {b.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadTextFile(b.dataJson, b.name)}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-medium"
                      >
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: 'Restore This Snapshot?',
                            message: `Replace active SQLite data with snapshot "${b.name}"?`,
                            confirmLabel: 'Restore Snapshot',
                            destructive: true,
                            run: async () => {
                              await onRestoreBackup(b.dataJson);
                              showNotice('Snapshot restored.');
                            },
                          })
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-[#7C5CFF]/15 text-[#7C5CFF] text-xs font-medium"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: 'Delete Backup Snapshot?',
                            message: `Permanently delete "${b.name}"?`,
                            confirmLabel: 'Delete',
                            destructive: true,
                            run: async () => {
                              await onDeleteBackup(b.id);
                              showNotice('Backup snapshot deleted.');
                            },
                          })
                        }
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                        aria-label="Delete snapshot"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Danger Zone */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-rose-500/20 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Erase Local Data</h3>
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                Confirmation is always required before permanent deletion.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  title: 'Erase All Local Records?',
                  message: 'Permanently wipe all projects, tasks, daily logs, notes, attachments, and backups from SQLite?',
                  confirmLabel: 'Erase Everything',
                  destructive: true,
                  run: async () => {
                    await onClearAll();
                    showNotice('All local records erased.');
                  },
                })
              }
              className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium"
            >
              Clear All Data
            </button>
          </section>
        </div>
      )}

      {/* PRIVACY */}
      {section === 'privacy' && (
        <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Local-First Privacy Architecture</h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>100% On-Device Storage:</strong> All projects, tasks, daily work updates, notes, attachments, and
              snapshots remain exclusively inside your local SQLite database and private application directory.
            </p>
            <p>
              <strong>No External Application Database:</strong> TrackFlow AI does not use cloud databases, telemetry
              trackers, or background backup uploads.
            </p>
            <p>
              <strong>Explicit AI Consent &amp; Data Minimization:</strong> AI features are strictly optional. Before any
              paragraph or retrieved record is sent to Google Gemini, TrackFlow shows what will be transmitted and asks
              for your consent. Only relevant records—never your full database or attachments—are sent, using stateless
              processing (`store: false`).
            </p>
            <p>
              <strong>User-Controlled Exports:</strong> Data leaves your device only when you explicitly export PDF, CSV,
              JSON, or SQLite files, or approve an AI prompt.
            </p>
          </div>
        </section>
      )}

      {/* ABOUT */}
      {section === 'about' && (
        <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Info className="w-6 h-6 text-[#7C5CFF]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">TrackFlow AI</h2>
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                Private, local-first personal &amp; professional work tracker
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Built with local WebAssembly SQLite (`sql.js` + IndexedDB persistence) for the live interactive preview,
            and paired with a complete standalone React Native + Expo Router Android project inside the{' '}
            <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08]">/mobile</code>{' '}
            directory using <code className="font-mono text-xs">expo-sqlite</code>,{' '}
            <code className="font-mono text-xs">expo-file-system</code>,{' '}
            <code className="font-mono text-xs">expo-secure-store</code>, and{' '}
            <code className="font-mono text-xs">expo-local-authentication</code>.
          </p>
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] p-4 flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 dark:text-[#949DB2] space-y-1">
              <p className="font-medium text-slate-900 dark:text-white">Running on Android via Expo Go</p>
              <p>
                From the <code className="font-mono">/mobile</code> folder, run{' '}
                <code className="font-mono">npm install &amp;&amp; npx expo start</code> and scan the QR code with Expo
                Go on your Android phone.
              </p>
            </div>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        destructive={confirmAction?.destructive}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (confirmAction) {
            await confirmAction.run();
            setConfirmAction(null);
          }
        }}
      />
    </div>
  );
}
