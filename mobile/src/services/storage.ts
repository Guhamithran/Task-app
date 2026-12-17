import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import {
  deleteAttachmentRecord,
  exportFullDataJson,
  getDb,
  restoreFromBackupJson,
} from '../db/database';
import { DailyLog, Project, Task } from '../types/models';

const ATTACHMENTS_DIR = `${FileSystem.documentDirectory}attachments/`;
const BACKUPS_DIR = `${FileSystem.documentDirectory}backups/`;
const SQLITE_DIR = `${FileSystem.documentDirectory}SQLite/`;

export interface MobileBackupFile {
  name: string;
  uri: string;
  sizeBytes: number;
  createdAt: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

async function ensureDir(dir: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

async function getDirectoryBytes(dir: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) return 0;
  const entries = await FileSystem.readDirectoryAsync(dir);
  let total = 0;
  for (const name of entries) {
    const fileInfo = await FileSystem.getInfoAsync(`${dir}${name}`);
    if (fileInfo.exists && 'size' in fileInfo && typeof fileInfo.size === 'number') {
      total += fileInfo.size;
    }
  }
  return total;
}

export async function getMobileStorageStats(budgetGb: number) {
  const dbFileInfo = await FileSystem.getInfoAsync(`${SQLITE_DIR}trackflow.db`);
  const databaseBytes =
    dbFileInfo.exists && 'size' in dbFileInfo && typeof dbFileInfo.size === 'number' ? dbFileInfo.size : 0;
  const attachmentsBytes = await getDirectoryBytes(ATTACHMENTS_DIR);
  const backupsBytes = await getDirectoryBytes(BACKUPS_DIR);
  const totalBytes = databaseBytes + attachmentsBytes + backupsBytes;
  const budgetBytes = Math.max(1024 * 1024, budgetGb * 1024 * 1024 * 1024);
  const usageRatio = totalBytes / budgetBytes;

  return {
    databaseBytes,
    attachmentsBytes,
    backupsBytes,
    totalBytes,
    budgetBytes,
    usageRatio,
    isApproachingLimit: usageRatio >= 0.8,
  };
}

export async function saveProjectAttachmentFromPicker(projectId: string) {
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  await ensureDir(ATTACHMENTS_DIR);
  const id = `att_${Date.now()}`;
  const dest = `${ATTACHMENTS_DIR}${id}_${asset.name}`;
  await FileSystem.copyAsync({ from: asset.uri, to: dest });
  const info = await FileSystem.getInfoAsync(dest);
  const sizeBytes = info.exists && 'size' in info && typeof info.size === 'number' ? info.size : asset.size ?? 0;

  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO attachments (id, project_id, name, mime_type, local_uri, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, projectId, asset.name, asset.mimeType || 'application/octet-stream', dest, sizeBytes, now]
  );
  return { id, projectId, name: asset.name, localUri: dest, sizeBytes, createdAt: now };
}

export async function shareLocalFile(uri: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri);
  }
}

export async function deleteProjectAttachment(id: string, localUri: string): Promise<void> {
  await deleteAttachmentRecord(id);
  try {
    const info = await FileSystem.getInfoAsync(localUri);
    if (info.exists) {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
    }
  } catch {
    // ignore missing file cleanup
  }
}

export async function createLocalBackupFile(): Promise<string> {
  await ensureDir(BACKUPS_DIR);
  const payload = await exportFullDataJson();
  const filename = `trackflow-backup-${new Date().toISOString().slice(0, 10)}-${Date.now()}.json`;
  const uri = `${BACKUPS_DIR}${filename}`;
  await FileSystem.writeAsStringAsync(uri, payload, { encoding: FileSystem.EncodingType.UTF8 });
  return uri;
}

export async function listLocalBackupFiles(): Promise<MobileBackupFile[]> {
  await ensureDir(BACKUPS_DIR);
  const entries = await FileSystem.readDirectoryAsync(BACKUPS_DIR);
  const out: MobileBackupFile[] = [];
  for (const name of entries) {
    const uri = `${BACKUPS_DIR}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      const modTime =
        'modificationTime' in info && typeof info.modificationTime === 'number'
          ? new Date(info.modificationTime * 1000).toISOString()
          : new Date().toISOString();
      out.push({
        name,
        uri,
        sizeBytes: 'size' in info && typeof info.size === 'number' ? info.size : 0,
        createdAt: modTime,
      });
    }
  }
  return out.sort((a, b) => b.name.localeCompare(a.name));
}

export async function restoreFromBackupFile(uri: string): Promise<void> {
  const jsonText = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
  await restoreFromBackupJson(jsonText);
}

export async function deleteLocalBackupFile(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

export async function exportAllJsonMobile(): Promise<void> {
  const payload = await exportFullDataJson();
  const uri = `${FileSystem.cacheDirectory}trackflow-export-${new Date().toISOString().slice(0, 10)}.json`;
  await FileSystem.writeAsStringAsync(uri, payload, { encoding: FileSystem.EncodingType.UTF8 });
  await shareLocalFile(uri);
}

export async function exportRawSqliteMobile(): Promise<void> {
  const src = `${SQLITE_DIR}trackflow.db`;
  const info = await FileSystem.getInfoAsync(src);
  if (!info.exists) {
    throw new Error('SQLite database file not initialized yet.');
  }
  const dest = `${FileSystem.cacheDirectory}trackflow-db-${new Date().toISOString().slice(0, 10)}.sqlite`;
  await FileSystem.copyAsync({ from: src, to: dest });
  await shareLocalFile(dest);
}

export async function importBackupFromPicker(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const jsonText = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
  await restoreFromBackupJson(jsonText);
  return asset.name;
}

export async function exportProjectCsvMobile(project: Project, tasks: Task[], logs: DailyLog[]): Promise<void> {
  const lines = ['Type,Date,Title,Status,Priority'];
  for (const t of tasks) {
    lines.push(`Task,${t.dueDate || t.createdAt.slice(0, 10)},"${t.title.replace(/"/g, '""')}",${t.status},${t.priority}`);
  }
  for (const l of logs) {
    lines.push(`DailyLog,${l.logDate},"${l.summary.replace(/"/g, '""')}",${l.entryMode},`);
  }
  const uri = `${FileSystem.cacheDirectory}${project.name.replace(/\s+/g, '_')}.csv`;
  await FileSystem.writeAsStringAsync(uri, lines.join('\n'), { encoding: FileSystem.EncodingType.UTF8 });
  await shareLocalFile(uri);
}

export async function exportProjectPdfMobile(project: Project, tasks: Task[], logs: DailyLog[]): Promise<void> {
  const html = `
    <html>
      <body style="font-family: sans-serif; padding: 24px; color: #111827;">
        <h1>${project.name}</h1>
        <p>${project.category} · ${project.status} · Started ${project.startDate}</p>
        <p>${project.description}</p>
        <h2>Tasks (${tasks.length})</h2>
        <ul>${tasks.map((t) => `<li><strong>[${t.status}]</strong> ${t.title} (${t.priority})</li>`).join('')}</ul>
        <h2>Daily Logs (${logs.length})</h2>
        <ul>${logs.map((l) => `<li><strong>${l.logDate}:</strong> ${l.summary}</li>`).join('')}</ul>
      </body>
    </html>
  `;
  const { uri } = await Print.printToFileAsync({ html });
  await shareLocalFile(uri);
}
