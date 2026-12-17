import * as SQLite from 'expo-sqlite';
import {
  AppSettings,
  AttachmentRecord,
  DailyLog,
  Project,
  ProjectNote,
  ProjectStatus,
  Task,
} from '../types/models';

const DB_NAME = 'trackflow.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL,
          start_date TEXT NOT NULL,
          status TEXT NOT NULL,
          accent_color TEXT NOT NULL DEFAULT '#7C5CFF',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY NOT NULL,
          project_id TEXT,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL,
          priority TEXT NOT NULL,
          due_date TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS daily_logs (
          id TEXT PRIMARY KEY NOT NULL,
          log_date TEXT NOT NULL,
          summary TEXT NOT NULL DEFAULT '',
          completed_activities TEXT NOT NULL DEFAULT '[]',
          pending_activities TEXT NOT NULL DEFAULT '[]',
          blockers TEXT NOT NULL DEFAULT '[]',
          next_day_plans TEXT NOT NULL DEFAULT '[]',
          meeting_updates TEXT NOT NULL DEFAULT '[]',
          important_dates TEXT NOT NULL DEFAULT '[]',
          raw_paragraph TEXT NOT NULL DEFAULT '',
          entry_mode TEXT NOT NULL DEFAULT 'manual',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_log_projects (
          log_id TEXT NOT NULL,
          project_id TEXT NOT NULL,
          PRIMARY KEY (log_id, project_id),
          FOREIGN KEY (log_id) REFERENCES daily_logs(id) ON DELETE CASCADE,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS project_notes (
          id TEXT PRIMARY KEY NOT NULL,
          project_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS attachments (
          id TEXT PRIMARY KEY NOT NULL,
          project_id TEXT NOT NULL,
          name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          local_uri TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function listProjects(): Promise<Project[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, string>>(`SELECT * FROM projects ORDER BY updated_at DESC`);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description ?? '',
    category: (r.category as Project['category']) || 'Professional',
    startDate: r.start_date,
    status: (r.status as ProjectStatus) || 'Active',
    accentColor: r.accent_color || '#7C5CFF',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertProject(project: Project): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO projects (id, name, description, category, start_date, status, accent_color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project.id,
      project.name,
      project.description,
      project.category,
      project.startDate,
      project.status,
      project.accentColor,
      project.createdAt,
      project.updatedAt,
    ]
  );
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM projects WHERE id = ?`, [id]);
}

export async function listTasks(projectId?: string): Promise<Task[]> {
  const db = await getDb();
  const rows = projectId
    ? await db.getAllAsync<Record<string, string | null>>(`SELECT * FROM tasks WHERE project_id = ? ORDER BY updated_at DESC`, [projectId])
    : await db.getAllAsync<Record<string, string | null>>(`SELECT * FROM tasks ORDER BY updated_at DESC`);
  return rows.map((r) => ({
    id: String(r.id),
    projectId: r.project_id,
    title: String(r.title),
    description: String(r.description ?? ''),
    status: (r.status as Task['status']) || 'Not Started',
    priority: (r.priority as Task['priority']) || 'Medium',
    dueDate: r.due_date,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function upsertTask(task: Task): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO tasks (id, project_id, title, description, status, priority, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [task.id, task.projectId, task.title, task.description, task.status, task.priority, task.dueDate, task.createdAt, task.updatedAt]
  );
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM tasks WHERE id = ?`, [id]);
}

export async function listDailyLogs(): Promise<DailyLog[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, string>>(`SELECT * FROM daily_logs ORDER BY log_date DESC, updated_at DESC`);
  const links = await db.getAllAsync<{ log_id: string; project_id: string }>(`SELECT log_id, project_id FROM daily_log_projects`);
  const map = new Map<string, string[]>();
  for (const link of links) {
    const arr = map.get(link.log_id) ?? [];
    arr.push(link.project_id);
    map.set(link.log_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    logDate: r.log_date,
    summary: r.summary,
    completedActivities: JSON.parse(r.completed_activities || '[]'),
    pendingActivities: JSON.parse(r.pending_activities || '[]'),
    blockers: JSON.parse(r.blockers || '[]'),
    nextDayPlans: JSON.parse(r.next_day_plans || '[]'),
    meetingUpdates: JSON.parse(r.meeting_updates || '[]'),
    importantDates: JSON.parse(r.important_dates || '[]'),
    rawParagraph: r.raw_paragraph || '',
    entryMode: r.entry_mode === 'ai' ? 'ai' : 'manual',
    projectIds: map.get(r.id) ?? [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertDailyLog(log: DailyLog): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO daily_logs (id, log_date, summary, completed_activities, pending_activities, blockers, next_day_plans, meeting_updates, important_dates, raw_paragraph, entry_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      log.id,
      log.logDate,
      log.summary,
      JSON.stringify(log.completedActivities),
      JSON.stringify(log.pendingActivities),
      JSON.stringify(log.blockers),
      JSON.stringify(log.nextDayPlans),
      JSON.stringify(log.meetingUpdates),
      JSON.stringify(log.importantDates),
      log.rawParagraph,
      log.entryMode,
      log.createdAt,
      log.updatedAt,
    ]
  );
  await db.runAsync(`DELETE FROM daily_log_projects WHERE log_id = ?`, [log.id]);
  for (const pid of log.projectIds) {
    await db.runAsync(`INSERT OR IGNORE INTO daily_log_projects (log_id, project_id) VALUES (?, ?)`, [log.id, pid]);
  }
}

export async function deleteDailyLog(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM daily_logs WHERE id = ?`, [id]);
}

export async function listNotes(projectId?: string): Promise<ProjectNote[]> {
  const db = await getDb();
  const rows = projectId
    ? await db.getAllAsync<Record<string, string>>(
        `SELECT * FROM project_notes WHERE project_id = ? ORDER BY updated_at DESC`,
        [projectId]
      )
    : await db.getAllAsync<Record<string, string>>(`SELECT * FROM project_notes ORDER BY updated_at DESC`);
  return rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    content: r.content,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertNote(note: ProjectNote): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO project_notes (id, project_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [note.id, note.projectId, note.title, note.content, note.createdAt, note.updatedAt]
  );
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM project_notes WHERE id = ?`, [id]);
}

export async function listAttachments(projectId?: string): Promise<AttachmentRecord[]> {
  const db = await getDb();
  const rows = projectId
    ? await db.getAllAsync<Record<string, string | number>>(
        `SELECT * FROM attachments WHERE project_id = ? ORDER BY created_at DESC`,
        [projectId]
      )
    : await db.getAllAsync<Record<string, string | number>>(`SELECT * FROM attachments ORDER BY created_at DESC`);
  return rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    mimeType: String(r.mime_type),
    localUri: String(r.local_uri),
    sizeBytes: Number(r.size_bytes),
    createdAt: String(r.created_at),
  }));
}

export async function deleteAttachmentRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM attachments WHERE id = ?`, [id]);
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(`SELECT key, value FROM app_settings`);
  const defaults: AppSettings = {
    profileName: '',
    profileRole: '',
    theme: 'dark',
    biometricLockEnabled: false,
    aiEnabled: true,
    offlineOnlyMode: false,
    aiConsentMode: 'always_ask',
    storageBudgetGb: 10,
  };
  for (const r of rows) {
    if (r.key in defaults) {
      try {
        (defaults as unknown as Record<string, unknown>)[r.key] = JSON.parse(r.value);
      } catch {
        // ignore malformed setting
      }
    }
  }
  return defaults;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<void> {
  const db = await getDb();
  for (const [k, v] of Object.entries(patch)) {
    await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`, [k, JSON.stringify(v)]);
  }
}

export async function exportFullDataJson(): Promise<string> {
  const [projects, tasks, dailyLogs, notes, settings] = await Promise.all([
    listProjects(),
    listTasks(),
    listDailyLogs(),
    listNotes(),
    getSettings(),
  ]);
  return JSON.stringify(
    {
      app: 'TrackFlow AI',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      projects,
      tasks,
      dailyLogs,
      notes,
      settings,
    },
    null,
    2
  );
}

export async function restoreFromBackupJson(jsonText: string): Promise<void> {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.dailyLogs)) {
    throw new Error('Invalid TrackFlow AI backup file.');
  }
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM daily_log_projects;
    DELETE FROM daily_logs;
    DELETE FROM project_notes;
    DELETE FROM tasks;
    DELETE FROM projects;
  `);

  for (const p of parsed.projects as Project[]) {
    await db.runAsync(
      `INSERT INTO projects (id, name, description, category, start_date, status, accent_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.name,
        p.description || '',
        p.category || 'Professional',
        p.startDate || new Date().toISOString().slice(0, 10),
        p.status || 'Active',
        p.accentColor || '#7C5CFF',
        p.createdAt || new Date().toISOString(),
        p.updatedAt || new Date().toISOString(),
      ]
    );
  }
  for (const t of parsed.tasks as Task[]) {
    await db.runAsync(
      `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        t.id,
        t.projectId || null,
        t.title,
        t.description || '',
        t.status || 'Not Started',
        t.priority || 'Medium',
        t.dueDate || null,
        t.createdAt || new Date().toISOString(),
        t.updatedAt || new Date().toISOString(),
      ]
    );
  }
  for (const l of parsed.dailyLogs as DailyLog[]) {
    await db.runAsync(
      `INSERT INTO daily_logs (id, log_date, summary, completed_activities, pending_activities, blockers, next_day_plans, meeting_updates, important_dates, raw_paragraph, entry_mode, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        l.id,
        l.logDate,
        l.summary || '',
        JSON.stringify(l.completedActivities || []),
        JSON.stringify(l.pendingActivities || []),
        JSON.stringify(l.blockers || []),
        JSON.stringify(l.nextDayPlans || []),
        JSON.stringify(l.meetingUpdates || []),
        JSON.stringify(l.importantDates || []),
        l.rawParagraph || '',
        l.entryMode === 'ai' ? 'ai' : 'manual',
        l.createdAt || new Date().toISOString(),
        l.updatedAt || new Date().toISOString(),
      ]
    );
    for (const pid of l.projectIds || []) {
      await db.runAsync(`INSERT OR IGNORE INTO daily_log_projects (log_id, project_id) VALUES (?, ?)`, [l.id, pid]);
    }
  }
  for (const n of (parsed.notes || []) as ProjectNote[]) {
    await db.runAsync(
      `INSERT INTO project_notes (id, project_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [n.id, n.projectId, n.title, n.content || '', n.createdAt || new Date().toISOString(), n.updatedAt || new Date().toISOString()]
    );
  }
  if (parsed.settings && typeof parsed.settings === 'object') {
    await saveSettings(parsed.settings as Partial<AppSettings>);
  }
}

export async function clearAllAppData(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM daily_log_projects;
    DELETE FROM daily_logs;
    DELETE FROM project_notes;
    DELETE FROM attachments;
    DELETE FROM tasks;
    DELETE FROM projects;
  `);
}
