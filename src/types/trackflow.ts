export type ProjectCategory = 'Personal' | 'Professional';
export type ProjectStatus = 'Active' | 'Completed' | 'Archived';
export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type MainTab = 'dashboard' | 'projects' | 'tracker' | 'assistant' | 'settings';

export interface Project {
  id: string;
  name: string;
  description: string;
  category: ProjectCategory;
  startDate: string; // YYYY-MM-DD
  status: ProjectStatus;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface DailyLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  summary: string;
  completedActivities: string[];
  pendingActivities: string[];
  blockers: string[];
  nextDayPlans: string[];
  meetingUpdates: string[];
  importantDates: string[];
  rawParagraph: string;
  entryMode: 'manual' | 'ai';
  projectIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectNote {
  id: string;
  projectId: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectAttachment {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
  createdAt: string;
}

export interface LocalBackupRecord {
  id: string;
  name: string;
  sizeBytes: number;
  dataJson: string;
  createdAt: string;
}

export interface AppSettings {
  profileName: string;
  profileRole: string;
  theme: 'dark' | 'light';
  biometricLockEnabled: boolean;
  aiEnabled: boolean;
  aiConsentMode: 'always_ask' | 'session_approved';
  offlineOnlyMode: boolean;
  storageBudgetGb: number;
}

export interface StorageBreakdown {
  databaseBytes: number;
  attachmentsBytes: number;
  backupsBytes: number;
  totalBytes: number;
  budgetBytes: number;
  usageRatio: number;
  isApproachingLimit: boolean;
}

export interface SegregatedTaskDraft {
  id: string;
  include: boolean;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  projectId: string | null; // null if unmatched or unassigned
  suggestedProjectName: string | null;
  confidence: 'high' | 'medium' | 'low';
}

export interface SegregatedDailyDraft {
  logDate: string;
  summary: string;
  matchedProjectIds: string[];
  unmatchedProjectMentions: string[];
  tasks: SegregatedTaskDraft[];
  completedActivities: { id: string; text: string; include: boolean }[];
  pendingActivities: { id: string; text: string; include: boolean }[];
  blockers: { id: string; text: string; include: boolean }[];
  followUpActions: { id: string; text: string; include: boolean }[];
  meetingUpdates: { id: string; text: string; include: boolean }[];
  importantDates: { id: string; text: string; include: boolean }[];
  sourceMode: 'gemini' | 'offline_parser';
}

export interface AssistantCitation {
  type: 'project' | 'task' | 'daily_log';
  id: string;
  label: string;
  date?: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode: 'gemini' | 'offline';
  citations?: AssistantCitation[];
  contextSummary?: string;
}

export interface RetrievedContextPreview {
  projects: Project[];
  tasks: Task[];
  dailyLogs: DailyLog[];
  summaryText: string;
}
