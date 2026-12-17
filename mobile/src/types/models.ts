export type ProjectCategory = 'Personal' | 'Professional';
export type ProjectStatus = 'Active' | 'Completed' | 'Archived';
export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface Project {
  id: string;
  name: string;
  description: string;
  category: ProjectCategory;
  startDate: string;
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
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLog {
  id: string;
  logDate: string;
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

export interface AttachmentRecord {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  localUri: string;
  sizeBytes: number;
  createdAt: string;
}

export interface AppSettings {
  profileName: string;
  profileRole: string;
  theme: 'dark' | 'light';
  biometricLockEnabled: boolean;
  aiEnabled: boolean;
  offlineOnlyMode: boolean;
  aiConsentMode: 'always_ask' | 'session_approved';
  storageBudgetGb: number;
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
  mode: 'gemini' | 'offline';
  timestamp: string;
  citations?: AssistantCitation[];
  contextSummary?: string;
}

export interface RetrievedContextPreview {
  projects: Project[];
  tasks: Task[];
  dailyLogs: DailyLog[];
  summaryText: string;
}
