import initSqlJs, { Database, SqlValue } from 'sql.js';
import {
  AppSettings,
  DailyLog,
  LocalBackupRecord,
  Project,
  ProjectAttachment,
  ProjectCategory,
  ProjectNote,
  ProjectStatus,
  StorageBreakdown,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types/trackflow';

const IDB_NAME = 'trackflow_local_storage';
const IDB_STORE = 'sqlite_snapshots';
const IDB_KEY = 'main_db_v1';

const DEFAULT_SETTINGS: AppSettings = {
  profileName: 'Alex Rivera',
  profileRole: 'Senior Systems Engineer',
  theme: 'dark',
  biometricLockEnabled: false,
  aiEnabled: true,
  aiConsentMode: 'always_ask',
  offlineOnlyMode: false,
  storageBudgetGb: 10,
};

let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readPersistedBytes(): Promise<Uint8Array | null> {
  try {
    const idb = await openIndexedDb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writePersistedBytes(bytes: Uint8Array): Promise<void> {
  const idb = await openIndexedDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(bytes, IDB_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function createSchema(db: Database): void {
  db.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL CHECK (category IN ('Personal', 'Professional')),
      start_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Active', 'Completed', 'Archived')),
      accent_color TEXT NOT NULL DEFAULT '#7C5CFF',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'Blocked')),
      priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
      due_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      id TEXT PRIMARY KEY,
      log_date TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      completed_activities TEXT NOT NULL DEFAULT '[]',
      pending_activities TEXT NOT NULL DEFAULT '[]',
      blockers TEXT NOT NULL DEFAULT '[]',
      next_day_plans TEXT NOT NULL DEFAULT '[]',
      meeting_updates TEXT NOT NULL DEFAULT '[]',
      important_dates TEXT NOT NULL DEFAULT '[]',
      raw_paragraph TEXT NOT NULL DEFAULT '',
      entry_mode TEXT NOT NULL CHECK (entry_mode IN ('manual', 'ai')) DEFAULT 'manual',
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
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIso(): string {
  return isoDateOffset(0);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function seedInitialDatabase(db: Database): void {
  const initialized = queryRows(db, `SELECT value FROM app_settings WHERE key = 'db_seeded'`);
  if (initialized.length > 0) return;

  const now = new Date().toISOString();
  const today = isoDateOffset(0);
  const yesterday = isoDateOffset(-1);
  const twoDaysAgo = isoDateOffset(-2);
  const fourDaysAgo = isoDateOffset(-4);

  const projects: Project[] = [
    {
      id: 'proj_banking_api',
      name: 'Banking API Integration',
      description: 'Core settlement gateway, entity ID validation, webhook signature verification, and Postman contract testing.',
      category: 'Professional',
      startDate: isoDateOffset(-21),
      status: 'Active',
      accentColor: '#7C5CFF',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'proj_mobile_release',
      name: 'Android Telemetry & Release',
      description: 'Release pipeline hardening, SQLite query optimization, and offline sync readiness for Q1 mobile rollout.',
      category: 'Professional',
      startDate: isoDateOffset(-14),
      status: 'Active',
      accentColor: '#3B82F6',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'proj_home_studio',
      name: 'Home Acoustic & Desk Setup',
      description: 'Personal workspace ergonomics, cable routing, and dual-monitor calibration.',
      category: 'Personal',
      startDate: isoDateOffset(-30),
      status: 'Active',
      accentColor: '#10B981',
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const p of projects) {
    db.run(
      `INSERT INTO projects (id, name, description, category, start_date, status, accent_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.id, p.name, p.description, p.category, p.startDate, p.status, p.accentColor, p.createdAt, p.updatedAt]
    );
  }

  const tasks: Task[] = [
    {
      id: 'task_1',
      projectId: 'proj_banking_api',
      title: 'Implement entity ID checksum validation',
      description: 'Validate incoming entity IDs against ISO-7064 format before gateway dispatch.',
      status: 'Completed',
      priority: 'High',
      dueDate: yesterday,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_2',
      projectId: 'proj_banking_api',
      title: 'Resolve malformed response body on 422 status',
      description: 'Partner sandbox returns nested XML error payload instead of JSON schema.',
      status: 'Blocked',
      priority: 'Urgent',
      dueDate: isoDateOffset(1),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_3',
      projectId: 'proj_banking_api',
      title: 'Finalize deployment checklist with security team',
      description: 'Review TLS pinning and production webhook secrets rotation.',
      status: 'In Progress',
      priority: 'High',
      dueDate: isoDateOffset(2),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_4',
      projectId: 'proj_mobile_release',
      title: 'Benchmark SQLite index on daily_logs(log_date)',
      description: 'Verify sub-5ms query times for 12-month history lookups.',
      status: 'Completed',
      priority: 'Medium',
      dueDate: twoDaysAgo,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_5',
      projectId: 'proj_mobile_release',
      title: 'Prepare signed AAB release notes',
      description: 'Summarize offline privacy guarantees and export improvements.',
      status: 'Not Started',
      priority: 'Medium',
      dueDate: isoDateOffset(4),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_6',
      projectId: 'proj_home_studio',
      title: 'Mount under-desk power tray',
      description: 'Organize Thunderbolt dock and monitor power bricks.',
      status: 'In Progress',
      priority: 'Low',
      dueDate: isoDateOffset(3),
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const t of tasks) {
    db.run(
      `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [t.id, t.projectId, t.title, t.description, t.status, t.priority, t.dueDate, t.createdAt, t.updatedAt]
    );
  }

  const logs: DailyLog[] = [
    {
      id: 'log_today',
      logDate: today,
      summary: 'Focused on Banking API validation contract and deployment sync.',
      completedActivities: ['Completed entity ID checksum validation', 'Verified happy-path settlement requests in Postman'],
      pendingActivities: ['Inspect 422 response body discrepancy with backend lead'],
      blockers: ['Sandbox 422 endpoint returns non-JSON body intermittently'],
      nextDayPlans: ['Pair with partner integration team at 10:30 AM to resolve 422 payload'],
      meetingUpdates: ['Attended deployment readiness sync; staging freeze set for Friday'],
      importantDates: [`${isoDateOffset(2)} — Staging freeze`],
      rawParagraph: '',
      entryMode: 'manual',
      projectIds: ['proj_banking_api'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'log_yesterday',
      logDate: yesterday,
      summary: 'Benchmarked local SQLite indexing and drafted webhook retry policy.',
      completedActivities: ['Ran SQLite query profiler across 1,500 sample log rows', 'Updated retry backoff specification'],
      pendingActivities: ['Finalize AAB release notes'],
      blockers: [],
      nextDayPlans: ['Run full Postman collection for Banking API'],
      meetingUpdates: ['Quick architecture check-in on mobile storage budget'],
      importantDates: [],
      rawParagraph: '',
      entryMode: 'manual',
      projectIds: ['proj_mobile_release', 'proj_banking_api'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'log_four_days_ago',
      logDate: fourDaysAgo,
      summary: 'Measured desk dimensions and ordered acoustic wall panels.',
      completedActivities: ['Mapped monitor arm clearance', 'Ordered acoustic felt tiles'],
      pendingActivities: ['Install under-desk power tray'],
      blockers: [],
      nextDayPlans: ['Route Ethernet cable along baseboard'],
      meetingUpdates: [],
      importantDates: [],
      rawParagraph: '',
      entryMode: 'manual',
      projectIds: ['proj_home_studio'],
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const log of logs) {
    db.run(
      `INSERT INTO daily_logs (id, log_date, summary, completed_activities, pending_activities, blockers, next_day_plans, meeting_updates, important_dates, raw_paragraph, entry_mode, created_at, updated_at)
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
    for (const pid of log.projectIds) {
      db.run(`INSERT OR IGNORE INTO daily_log_projects (log_id, project_id) VALUES (?, ?)`, [log.id, pid]);
    }
  }

  db.run(
    `INSERT INTO project_notes (id, project_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      'note_1',
      'proj_banking_api',
      'Postman Environment Variables',
      'Base URL: sandbox-gateway.internal\nRequire X-Entity-Checksum header on POST /v2/entities.\nVerify 422 payload contract before production promotion.',
      now,
      now,
    ]
  );

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`, [k, JSON.stringify(v)]);
  }
  db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('db_seeded', 'true')`);
}

function queryRows(db: Database, sql: string, params: SqlValue[] = []): Record<string, SqlValue>[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: Record<string, SqlValue>[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function safeParseArray(val: SqlValue): string[] {
  if (typeof val !== 'string') return [];
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function getDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const SQL = await initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
    const saved = await readPersistedBytes();
    const db = saved ? new SQL.Database(saved) : new SQL.Database();
    createSchema(db);
    seedInitialDatabase(db);
    dbInstance = db;
    await persistDatabase();
    return db;
  })();

  return initPromise;
}

export async function persistDatabase(): Promise<void> {
  if (!dbInstance) return;
  const bytes = dbInstance.export();
  await writePersistedBytes(bytes);
}

// --- Settings ---
export async function getAppSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = queryRows(db, `SELECT key, value FROM app_settings`);
  const result: AppSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    const key = String(row.key);
    if (key in result) {
      try {
        (result as unknown as Record<string, unknown>)[key] = JSON.parse(String(row.value));
      } catch {
        // keep default
      }
    }
  }
  return result;
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const db = await getDatabase();
  for (const [k, v] of Object.entries(patch)) {
    db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`, [k, JSON.stringify(v)]);
  }
  await persistDatabase();
  return getAppSettings();
}

// --- Projects ---
export async function listProjects(): Promise<Project[]> {
  const db = await getDatabase();
  const rows = queryRows(db, `SELECT * FROM projects ORDER BY updated_at DESC`);
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description ?? ''),
    category: (r.category as ProjectCategory) || 'Professional',
    startDate: String(r.start_date),
    status: (r.status as ProjectStatus) || 'Active',
    accentColor: String(r.accent_color ?? '#7C5CFF'),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function saveProject(input: {
  id?: string;
  name: string;
  description: string;
  category: ProjectCategory;
  startDate: string;
  status: ProjectStatus;
  accentColor: string;
}): Promise<Project> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = input.id || generateId('proj');
  const existing = queryRows(db, `SELECT created_at FROM projects WHERE id = ?`, [id]);
  const createdAt = existing.length > 0 ? String(existing[0].created_at) : now;

  db.run(
    `INSERT OR REPLACE INTO projects (id, name, description, category, start_date, status, accent_color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.name.trim(), input.description.trim(), input.category, input.startDate, input.status, input.accentColor, createdAt, now]
  );
  await persistDatabase();
  return {
    id,
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category,
    startDate: input.startDate,
    status: input.status,
    accentColor: input.accentColor,
    createdAt,
    updatedAt: now,
  };
}

export async function updateProjectStatus(id: string, status: ProjectStatus): Promise<void> {
  const db = await getDatabase();
  db.run(`UPDATE projects SET status = ?, updated_at = ? WHERE id = ?`, [status, new Date().toISOString(), id]);
  await persistDatabase();
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM projects WHERE id = ?`, [id]);
  await persistDatabase();
}

// --- Tasks ---
export async function listTasks(projectId?: string): Promise<Task[]> {
  const db = await getDatabase();
  const sql = projectId
    ? `SELECT * FROM tasks WHERE project_id = ? ORDER BY updated_at DESC`
    : `SELECT * FROM tasks ORDER BY updated_at DESC`;
  const rows = queryRows(db, sql, projectId ? [projectId] : []);
  return rows.map((r) => ({
    id: String(r.id),
    projectId: r.project_id ? String(r.project_id) : null,
    title: String(r.title),
    description: String(r.description ?? ''),
    status: (r.status as TaskStatus) || 'Not Started',
    priority: (r.priority as TaskPriority) || 'Medium',
    dueDate: r.due_date ? String(r.due_date) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function saveTask(input: {
  id?: string;
  projectId: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
}): Promise<Task> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = input.id || generateId('task');
  const existing = queryRows(db, `SELECT created_at FROM tasks WHERE id = ?`, [id]);
  const createdAt = existing.length > 0 ? String(existing[0].created_at) : now;

  db.run(
    `INSERT OR REPLACE INTO tasks (id, project_id, title, description, status, priority, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.projectId, input.title.trim(), input.description.trim(), input.status, input.priority, input.dueDate || null, createdAt, now]
  );
  await persistDatabase();
  return {
    id,
    projectId: input.projectId,
    title: input.title.trim(),
    description: input.description.trim(),
    status: input.status,
    priority: input.priority,
    dueDate: input.dueDate || null,
    createdAt,
    updatedAt: now,
  };
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM tasks WHERE id = ?`, [id]);
  await persistDatabase();
}

// --- Daily Logs ---
export async function listDailyLogs(): Promise<DailyLog[]> {
  const db = await getDatabase();
  const rows = queryRows(db, `SELECT * FROM daily_logs ORDER BY log_date DESC, updated_at DESC`);
  const linkRows = queryRows(db, `SELECT log_id, project_id FROM daily_log_projects`);
  const linkMap = new Map<string, string[]>();
  for (const lr of linkRows) {
    const logId = String(lr.log_id);
    const pid = String(lr.project_id);
    const list = linkMap.get(logId) ?? [];
    list.push(pid);
    linkMap.set(logId, list);
  }

  return rows.map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    summary: String(r.summary ?? ''),
    completedActivities: safeParseArray(r.completed_activities),
    pendingActivities: safeParseArray(r.pending_activities),
    blockers: safeParseArray(r.blockers),
    nextDayPlans: safeParseArray(r.next_day_plans),
    meetingUpdates: safeParseArray(r.meeting_updates),
    importantDates: safeParseArray(r.important_dates),
    rawParagraph: String(r.raw_paragraph ?? ''),
    entryMode: r.entry_mode === 'ai' ? 'ai' : 'manual',
    projectIds: linkMap.get(String(r.id)) ?? [],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function saveDailyLog(input: {
  id?: string;
  logDate: string;
  summary: string;
  completedActivities: string[];
  pendingActivities: string[];
  blockers: string[];
  nextDayPlans: string[];
  meetingUpdates?: string[];
  importantDates?: string[];
  rawParagraph?: string;
  entryMode?: 'manual' | 'ai';
  projectIds: string[];
}): Promise<DailyLog> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = input.id || generateId('log');
  const existing = queryRows(db, `SELECT created_at FROM daily_logs WHERE id = ?`, [id]);
  const createdAt = existing.length > 0 ? String(existing[0].created_at) : now;

  db.run(
    `INSERT OR REPLACE INTO daily_logs (id, log_date, summary, completed_activities, pending_activities, blockers, next_day_plans, meeting_updates, important_dates, raw_paragraph, entry_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.logDate,
      input.summary.trim(),
      JSON.stringify(input.completedActivities),
      JSON.stringify(input.pendingActivities),
      JSON.stringify(input.blockers),
      JSON.stringify(input.nextDayPlans),
      JSON.stringify(input.meetingUpdates ?? []),
      JSON.stringify(input.importantDates ?? []),
      input.rawParagraph ?? '',
      input.entryMode ?? 'manual',
      createdAt,
      now,
    ]
  );

  db.run(`DELETE FROM daily_log_projects WHERE log_id = ?`, [id]);
  for (const pid of Array.from(new Set(input.projectIds))) {
    db.run(`INSERT OR IGNORE INTO daily_log_projects (log_id, project_id) VALUES (?, ?)`, [id, pid]);
  }

  await persistDatabase();
  return {
    id,
    logDate: input.logDate,
    summary: input.summary.trim(),
    completedActivities: input.completedActivities,
    pendingActivities: input.pendingActivities,
    blockers: input.blockers,
    nextDayPlans: input.nextDayPlans,
    meetingUpdates: input.meetingUpdates ?? [],
    importantDates: input.importantDates ?? [],
    rawParagraph: input.rawParagraph ?? '',
    entryMode: input.entryMode ?? 'manual',
    projectIds: Array.from(new Set(input.projectIds)),
    createdAt,
    updatedAt: now,
  };
}

export async function deleteDailyLog(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM daily_logs WHERE id = ?`, [id]);
  await persistDatabase();
}

// --- Notes ---
export async function listProjectNotes(projectId?: string): Promise<ProjectNote[]> {
  const db = await getDatabase();
  const rows = queryRows(
    db,
    projectId ? `SELECT * FROM project_notes WHERE project_id = ? ORDER BY updated_at DESC` : `SELECT * FROM project_notes ORDER BY updated_at DESC`,
    projectId ? [projectId] : []
  );
  return rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    title: String(r.title),
    content: String(r.content ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function saveProjectNote(input: { id?: string; projectId: string; title: string; content: string }): Promise<ProjectNote> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = input.id || generateId('note');
  const existing = queryRows(db, `SELECT created_at FROM project_notes WHERE id = ?`, [id]);
  const createdAt = existing.length > 0 ? String(existing[0].created_at) : now;

  db.run(
    `INSERT OR REPLACE INTO project_notes (id, project_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, input.projectId, input.title.trim(), input.content, createdAt, now]
  );
  await persistDatabase();
  return { id, projectId: input.projectId, title: input.title.trim(), content: input.content, createdAt, updatedAt: now };
}

export async function deleteProjectNote(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM project_notes WHERE id = ?`, [id]);
  await persistDatabase();
}

// --- Attachments ---
export async function listAttachments(projectId?: string): Promise<ProjectAttachment[]> {
  const db = await getDatabase();
  const rows = queryRows(
    db,
    projectId ? `SELECT * FROM attachments WHERE project_id = ? ORDER BY created_at DESC` : `SELECT * FROM attachments ORDER BY created_at DESC`,
    projectId ? [projectId] : []
  );
  return rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    mimeType: String(r.mime_type),
    sizeBytes: Number(r.size_bytes ?? 0),
    dataBase64: String(r.data_base64 ?? ''),
    createdAt: String(r.created_at),
  }));
}

export async function addAttachment(input: {
  projectId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}): Promise<ProjectAttachment> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = generateId('att');
  db.run(
    `INSERT INTO attachments (id, project_id, name, mime_type, size_bytes, data_base64, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, input.projectId, input.name, input.mimeType || 'application/octet-stream', input.sizeBytes, input.dataBase64, now]
  );
  await persistDatabase();
  return { id, ...input, createdAt: now };
}

export async function deleteAttachment(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM attachments WHERE id = ?`, [id]);
  await persistDatabase();
}

// --- Backups & Storage ---
export async function listBackups(): Promise<LocalBackupRecord[]> {
  const db = await getDatabase();
  const rows = queryRows(db, `SELECT * FROM backups ORDER BY created_at DESC`);
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    sizeBytes: Number(r.size_bytes ?? 0),
    dataJson: String(r.data_json ?? '{}'),
    createdAt: String(r.created_at),
  }));
}

export async function exportFullDataJson(): Promise<string> {
  const [projects, tasks, dailyLogs, notes, attachments, settings] = await Promise.all([
    listProjects(),
    listTasks(),
    listDailyLogs(),
    listProjectNotes(),
    listAttachments(),
    getAppSettings(),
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
      attachments,
      settings,
    },
    null,
    2
  );
}

export async function createManualBackup(customName?: string): Promise<LocalBackupRecord> {
  const db = await getDatabase();
  const dataJson = await exportFullDataJson();
  const sizeBytes = new Blob([dataJson]).size;
  const now = new Date().toISOString();
  const id = generateId('bak');
  const name = customName?.trim() || `trackflow-backup-${now.slice(0, 10)}.json`;
  db.run(`INSERT INTO backups (id, name, size_bytes, data_json, created_at) VALUES (?, ?, ?, ?, ?)`, [
    id,
    name,
    sizeBytes,
    dataJson,
    now,
  ]);
  await persistDatabase();
  return { id, name, sizeBytes, dataJson, createdAt: now };
}

export async function deleteBackup(id: string): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM backups WHERE id = ?`, [id]);
  await persistDatabase();
}

export async function restoreFromBackupJson(jsonText: string): Promise<void> {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.dailyLogs)) {
    throw new Error('Invalid TrackFlow AI backup file structure.');
  }
  const db = await getDatabase();
  db.run(`DELETE FROM daily_log_projects`);
  db.run(`DELETE FROM daily_logs`);
  db.run(`DELETE FROM project_notes`);
  db.run(`DELETE FROM attachments`);
  db.run(`DELETE FROM tasks`);
  db.run(`DELETE FROM projects`);

  for (const p of parsed.projects as Project[]) {
    db.run(
      `INSERT INTO projects (id, name, description, category, start_date, status, accent_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.id, p.name, p.description || '', p.category || 'Professional', p.startDate, p.status || 'Active', p.accentColor || '#7C5CFF', p.createdAt, p.updatedAt]
    );
  }
  for (const t of parsed.tasks as Task[]) {
    db.run(
      `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [t.id, t.projectId || null, t.title, t.description || '', t.status || 'Not Started', t.priority || 'Medium', t.dueDate || null, t.createdAt, t.updatedAt]
    );
  }
  for (const l of parsed.dailyLogs as DailyLog[]) {
    db.run(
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
        l.createdAt,
        l.updatedAt,
      ]
    );
    for (const pid of l.projectIds || []) {
      db.run(`INSERT OR IGNORE INTO daily_log_projects (log_id, project_id) VALUES (?, ?)`, [l.id, pid]);
    }
  }
  for (const n of (parsed.notes || []) as ProjectNote[]) {
    db.run(
      `INSERT INTO project_notes (id, project_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [n.id, n.projectId, n.title, n.content || '', n.createdAt, n.updatedAt]
    );
  }
  for (const a of (parsed.attachments || []) as ProjectAttachment[]) {
    db.run(
      `INSERT INTO attachments (id, project_id, name, mime_type, size_bytes, data_base64, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [a.id, a.projectId, a.name, a.mimeType, a.sizeBytes, a.dataBase64, a.createdAt]
    );
  }
  if (parsed.settings) {
    for (const [k, v] of Object.entries(parsed.settings)) {
      db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`, [k, JSON.stringify(v)]);
    }
  }
  db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('db_seeded', 'true')`);
  await persistDatabase();
}

export async function clearAllAppData(): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM daily_log_projects`);
  db.run(`DELETE FROM daily_logs`);
  db.run(`DELETE FROM project_notes`);
  db.run(`DELETE FROM attachments`);
  db.run(`DELETE FROM tasks`);
  db.run(`DELETE FROM projects`);
  db.run(`DELETE FROM backups`);
  db.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('db_seeded', 'true')`);
  await persistDatabase();
}

export async function resetDemoData(): Promise<void> {
  const db = await getDatabase();
  db.run(`DELETE FROM daily_log_projects`);
  db.run(`DELETE FROM daily_logs`);
  db.run(`DELETE FROM project_notes`);
  db.run(`DELETE FROM attachments`);
  db.run(`DELETE FROM tasks`);
  db.run(`DELETE FROM projects`);
  db.run(`DELETE FROM backups`);
  db.run(`DELETE FROM app_settings WHERE key = 'db_seeded'`);
  seedInitialDatabase(db);
  await persistDatabase();
}

export async function exportSqliteBinary(): Promise<Uint8Array> {
  const db = await getDatabase();
  return db.export();
}

export async function getStorageBreakdown(): Promise<StorageBreakdown> {
  const db = await getDatabase();
  const settings = await getAppSettings();
  const rawDbBytes = db.export().byteLength;

  const attRow = queryRows(db, `SELECT COALESCE(SUM(size_bytes), 0) AS total FROM attachments`);
  const attachmentsBytes = Number(attRow[0]?.total ?? 0);

  const bakRow = queryRows(db, `SELECT COALESCE(SUM(size_bytes), 0) AS total FROM backups`);
  const backupsBytes = Number(bakRow[0]?.total ?? 0);

  // Subtract base64 attachment bloat from raw SQLite page estimate if overlapping, or report exact SQLite file size + logical attachment/backup breakdown
  const totalBytes = rawDbBytes;
  const databaseBytes = Math.max(0, rawDbBytes - attachmentsBytes - backupsBytes);
  const budgetBytes = Math.max(1024 * 1024, settings.storageBudgetGb * 1024 * 1024 * 1024);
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
