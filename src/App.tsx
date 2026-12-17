import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CalendarDays,
  FolderKanban,
  LayoutDashboard,
  Lock,
  Settings as SettingsIcon,
  Sparkles,
} from 'lucide-react';
import {
  AppSettings,
  DailyLog,
  LocalBackupRecord,
  MainTab,
  Project,
  ProjectAttachment,
  ProjectNote,
  ProjectStatus,
  StorageBreakdown,
  Task,
} from './types/trackflow';
import {
  addAttachment,
  clearAllAppData,
  createManualBackup,
  deleteAttachment,
  deleteBackup,
  deleteDailyLog,
  deleteProject,
  deleteProjectNote,
  deleteTask,
  exportFullDataJson,
  exportSqliteBinary,
  getAppSettings,
  getStorageBreakdown,
  listAttachments,
  listBackups,
  listDailyLogs,
  listProjectNotes,
  listProjects,
  listTasks,
  restoreFromBackupJson,
  saveDailyLog,
  saveProject,
  saveProjectNote,
  saveTask,
  updateAppSettings,
  updateProjectStatus,
} from './db/sqliteEngine';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { DailyTrackerView } from './components/DailyTrackerView';
import { AssistantView } from './components/AssistantView';
import { SettingsView } from './components/SettingsView';
import { BiometricLockOverlay, ProjectModal, TaskModal } from './components/Overlays';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: { id: MainTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', shortLabel: 'Projects', icon: FolderKanban },
  { id: 'tracker', label: 'Daily Tracker', shortLabel: 'Daily', icon: CalendarDays },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('dashboard');
  const [trackerInitialMode, setTrackerInitialMode] = useState<'timeline' | 'manual' | 'smart'>('timeline');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings>({
    profileName: '',
    profileRole: '',
    theme: 'dark',
    biometricLockEnabled: false,
    aiEnabled: true,
    aiConsentMode: 'always_ask',
    offlineOnlyMode: false,
    storageBudgetGb: 10,
  });
  const [isLocked, setIsLocked] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [attachments, setAttachments] = useState<ProjectAttachment[]>([]);
  const [backups, setBackups] = useState<LocalBackupRecord[]>([]);
  const [storage, setStorage] = useState<StorageBreakdown>({
    databaseBytes: 0,
    attachmentsBytes: 0,
    backupsBytes: 0,
    totalBytes: 0,
    budgetBytes: 10 * 1024 * 1024 * 1024,
    usageRatio: 0,
    isApproachingLimit: false,
  });

  // Shared modals
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDefaultProjectId, setTaskDefaultProjectId] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    const [s, p, t, l, n, a, b, st] = await Promise.all([
      getAppSettings(),
      listProjects(),
      listTasks(),
      listDailyLogs(),
      listProjectNotes(),
      listAttachments(),
      listBackups(),
      getStorageBreakdown(),
    ]);
    setSettings(s);
    setProjects(p);
    setTasks(t);
    setDailyLogs(l);
    setNotes(n);
    setAttachments(a);
    setBackups(b);
    setStorage(st);
    return s;
  }, []);

  useEffect(() => {
    void (async () => {
      const s = await refreshAll();
      if (s.biometricLockEnabled) {
        setIsLocked(true);
      }
      setReady(true);
    })();
  }, [refreshAll]);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const updated = await updateAppSettings(patch);
    setSettings(updated);
    const st = await getStorageBreakdown();
    setStorage(st);
  };

  const handleToggleTaskComplete = async (task: Task) => {
    await saveTask({
      id: task.id,
      projectId: task.projectId,
      title: task.title,
      description: task.description,
      status: task.status === 'Completed' ? 'In Progress' : 'Completed',
      priority: task.priority,
      dueDate: task.dueDate,
    });
    await refreshAll();
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#0B0D12] text-[#F2F4F8] flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-xl bg-[#7C5CFF]/20 border border-[#7C5CFF]/40 flex items-center justify-center text-[#7C5CFF]">
          <Sparkles className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium">Loading local SQLite workspace...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0D12] text-slate-900 dark:text-[#F2F4F8] flex flex-col lg:flex-row">
      {/* Desktop / Tablet Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0E1017] p-4 justify-between">
        <div className="space-y-6">
          <div className="px-2 pt-1 flex items-center justify-between">
            <span className="text-lg font-bold tracking-tight font-display text-slate-900 dark:text-white">
              TrackFlow AI
            </span>
            {settings.biometricLockEnabled && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label="Lock workspace"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'tracker') setTrackerInitialMode('timeline');
                    setActiveTab(item.id);
                  }}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#7C5CFF] text-white'
                      : 'text-slate-600 dark:text-[#949DB2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5">
          <div className="flex justify-center">
            <PWAInstallButton variant="compact" />
          </div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#131620] border border-slate-200 dark:border-white/[0.06] space-y-1">
            <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {settings.profileName.trim() || 'Local Workspace'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#949DB2] truncate">
              {settings.profileRole.trim() || 'Private SQLite Storage'}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Top Bar (<= 56px, single row) */}
      <header className="lg:hidden sticky top-0 z-30 h-13 px-4 flex items-center justify-between gap-2 bg-white/90 dark:bg-[#0B0D12]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/[0.08]">
        <span className="text-base font-bold tracking-tight font-display text-slate-900 dark:text-white truncate">
          TrackFlow AI
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => {
              setTrackerInitialMode('smart');
              setActiveTab('tracker');
            }}
            className="min-h-[38px] px-3 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Smart Log</span>
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              settings={settings}
              projects={projects}
              tasks={tasks}
              dailyLogs={dailyLogs}
              onNavigate={(tab) => {
                if (tab === 'tracker') setTrackerInitialMode('timeline');
                setActiveTab(tab);
              }}
              onOpenNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskDefaultProjectId(null);
                setTaskModalOpen(true);
              }}
              onOpenSmartSegregate={() => {
                setTrackerInitialMode('smart');
                setActiveTab('tracker');
              }}
              onOpenDailyComposer={() => {
                setTrackerInitialMode('manual');
                setActiveTab('tracker');
              }}
              onOpenProjectDetail={(projectId) => {
                setSelectedProjectId(projectId);
                setActiveTab('projects');
              }}
              onToggleTaskComplete={handleToggleTaskComplete}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              projects={projects}
              tasks={tasks}
              dailyLogs={dailyLogs}
              notes={notes}
              attachments={attachments}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              onOpenNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onOpenEditProject={(p) => {
                setEditingProject(p);
                setProjectModalOpen(true);
              }}
              onChangeProjectStatus={async (id, status: ProjectStatus) => {
                await updateProjectStatus(id, status);
                await refreshAll();
              }}
              onDeleteProject={async (id) => {
                await deleteProject(id);
                await refreshAll();
              }}
              onOpenNewTask={(projectId) => {
                setEditingTask(null);
                setTaskDefaultProjectId(projectId || null);
                setTaskModalOpen(true);
              }}
              onOpenEditTask={(t) => {
                setEditingTask(t);
                setTaskDefaultProjectId(t.projectId);
                setTaskModalOpen(true);
              }}
              onToggleTaskComplete={handleToggleTaskComplete}
              onDeleteTask={async (id) => {
                await deleteTask(id);
                await refreshAll();
              }}
              onSaveNote={async (input) => {
                await saveProjectNote(input);
                await refreshAll();
              }}
              onDeleteNote={async (id) => {
                await deleteProjectNote(id);
                await refreshAll();
              }}
              onAddAttachment={async (input) => {
                await addAttachment(input);
                await refreshAll();
              }}
              onDeleteAttachment={async (id) => {
                await deleteAttachment(id);
                await refreshAll();
              }}
            />
          )}

          {activeTab === 'tracker' && (
            <DailyTrackerView
              key={trackerInitialMode}
              settings={settings}
              projects={projects}
              dailyLogs={dailyLogs}
              initialMode={trackerInitialMode}
              onSaveDailyLog={async (input) => {
                const saved = await saveDailyLog(input);
                await refreshAll();
                return saved;
              }}
              onDeleteDailyLog={async (id) => {
                await deleteDailyLog(id);
                await refreshAll();
              }}
              onSaveTask={async (input) => {
                const saved = await saveTask(input);
                await refreshAll();
                return saved;
              }}
              onQuickCreateProject={async (input) => {
                const created = await saveProject(input);
                await refreshAll();
                return created;
              }}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {activeTab === 'assistant' && (
            <AssistantView
              settings={settings}
              projects={projects}
              tasks={tasks}
              dailyLogs={dailyLogs}
              onUpdateSettings={handleUpdateSettings}
              onOpenProjectDetail={(projectId) => {
                setSelectedProjectId(projectId);
                setActiveTab('projects');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              storage={storage}
              backups={backups}
              onUpdateSettings={handleUpdateSettings}
              onLockNow={() => setIsLocked(true)}
              onCreateBackup={async () => {
                await createManualBackup();
                await refreshAll();
              }}
              onRestoreBackup={async (jsonText) => {
                await restoreFromBackupJson(jsonText);
                await refreshAll();
              }}
              onDeleteBackup={async (id) => {
                await deleteBackup(id);
                await refreshAll();
              }}
              onExportAllJson={exportFullDataJson}
              onExportSqlite={exportSqliteBinary}
              onClearAll={async () => {
                await clearAllAppData();
                await refreshAll();
              }}
            />
          )}
        </div>
      </main>
      <OfflineIndicator />

      {/* Mobile Fixed 5-Tab Android Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#0E1017]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'tracker') setTrackerInitialMode('timeline');
                setActiveTab(item.id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#7C5CFF]' : 'text-slate-500 dark:text-[#949DB2]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Shared Modals */}
      <ProjectModal
        open={projectModalOpen}
        initialProject={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={async (data) => {
          await saveProject(data);
          await refreshAll();
        }}
      />

      <TaskModal
        open={taskModalOpen}
        initialTask={editingTask}
        defaultProjectId={taskDefaultProjectId}
        projects={projects}
        onClose={() => setTaskModalOpen(false)}
        onSave={async (data) => {
          await saveTask(data);
          await refreshAll();
        }}
      />

      <BiometricLockOverlay
        locked={isLocked}
        profileName={settings.profileName}
        onUnlock={() => setIsLocked(false)}
      />
    </div>
  );
}
