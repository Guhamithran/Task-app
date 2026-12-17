import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { getDb, listDailyLogs, listProjects, listTasks } from '../db/database';
import { DailyLog, Project, Task } from '../types/models';

const ATTACHMENTS_DIR = `${FileSystem.documentDirectory}attachments/`;
const BACKUPS_DIR = `${FileSystem.documentDirectory}backups/`;
const SQLITE_DIR = `${FileSystem.documentDirectory}SQLite/`;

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

export async function createLocalBackupFile(): Promise<string> {
  await ensureDir(BACKUPS_DIR);
  const [projects, tasks, dailyLogs] = await Promise.all([listProjects(), listTasks(), listDailyLogs()]);
  const payload = JSON.stringify({ app: 'TrackFlow AI', exportedAt: new Date().toISOString(), projects, tasks, dailyLogs }, null, 2);
  const filename = `trackflow-backup-${new Date().toISOString().slice(0, 10)}-${Date.now()}.json`;
  const uri = `${BACKUPS_DIR}${filename}`;
  await FileSystem.writeAsStringAsync(uri, payload, { encoding: FileSystem.EncodingType.UTF8 });
  return uri;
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
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri);
  }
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
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri);
  }
}
