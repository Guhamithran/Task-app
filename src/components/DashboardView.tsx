import React from 'react';
import {
  ArrowRight,
  Bot,
  CalendarPlus,
  CheckCircle2,
  Circle,
  FolderPlus,
  Plus,
  Sparkles,
} from 'lucide-react';
import { AppSettings, DailyLog, MainTab, Project, Task } from '../types/trackflow';
import { getTodayIso } from '../db/sqliteEngine';

interface DashboardViewProps {
  settings: AppSettings;
  projects: Project[];
  tasks: Task[];
  dailyLogs: DailyLog[];
  onNavigate: (tab: MainTab) => void;
  onOpenNewProject: () => void;
  onOpenNewTask: () => void;
  onOpenSmartSegregate: () => void;
  onOpenDailyComposer: () => void;
  onOpenProjectDetail: (projectId: string) => void;
  onToggleTaskComplete: (task: Task) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function buildLast7Days(logs: DailyLog[], tasks: Task[]) {
  const days: { date: string; label: string; logsCount: number; completedCount: number; totalActivity: number }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dayLabel = d.toLocaleDateString(undefined, { weekday: 'short' });
    const dayLogs = logs.filter((l) => l.logDate === iso);
    const activitiesInLogs = dayLogs.reduce(
      (acc, l) => acc + l.completedActivities.length + l.pendingActivities.length + 1,
      0
    );
    const completedTasksOnDay = tasks.filter(
      (t) => t.status === 'Completed' && t.updatedAt.slice(0, 10) === iso
    ).length;

    days.push({
      date: iso,
      label: dayLabel,
      logsCount: dayLogs.length,
      completedCount: completedTasksOnDay,
      totalActivity: Math.max(activitiesInLogs + completedTasksOnDay, 0),
    });
  }
  return days;
}

export function DashboardView({
  settings,
  projects,
  tasks,
  dailyLogs,
  onNavigate,
  onOpenNewProject,
  onOpenNewTask,
  onOpenSmartSegregate,
  onOpenDailyComposer,
  onOpenProjectDetail,
  onToggleTaskComplete,
}: DashboardViewProps) {
  const todayIso = getTodayIso();
  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const activeProjects = projects.filter((p) => p.status === 'Active');
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed');
  const todaysLogs = dailyLogs.filter((l) => l.logDate === todayIso);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const weeklySeries = buildLast7Days(dailyLogs, tasks);
  const maxBar = Math.max(1, ...weeklySeries.map((d) => d.totalActivity));

  const upcomingTasks = pendingTasks
    .slice()
    .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
    .slice(0, 5);

  const recentActivities = dailyLogs.slice(0, 4);

  return (
    <div className="space-y-6 pb-4">
      {/* Greeting & Date */}
      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-[#949DB2]">{todayFormatted}</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F4F8] mt-1">
            {settings.profileName.trim() ? `${getGreeting()}, ${settings.profileName.trim().split(' ')[0]}` : getGreeting()}
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenSmartSegregate}
          className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] active:scale-[0.98] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>Smart Paragraph Entry</span>
        </button>
      </section>

      {/* Quick Actions */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={onOpenNewProject}
          className="min-h-[48px] px-3.5 py-3 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-[#7C5CFF]/50 flex items-center gap-2.5 text-left transition-colors"
        >
          <span className="w-8 h-8 rounded-lg bg-[#7C5CFF]/15 text-[#7C5CFF] flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">Add Project</span>
        </button>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="min-h-[48px] px-3.5 py-3 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-[#3B82F6]/50 flex items-center gap-2.5 text-left transition-colors"
        >
          <span className="w-8 h-8 rounded-lg bg-[#3B82F6]/15 text-[#3B82F6] flex items-center justify-center shrink-0">
            <Plus className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">Add Task</span>
        </button>

        <button
          type="button"
          onClick={onOpenDailyComposer}
          className="min-h-[48px] px-3.5 py-3 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-emerald-500/50 flex items-center gap-2.5 text-left transition-colors"
        >
          <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <CalendarPlus className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">Daily Update</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="min-h-[48px] px-3.5 py-3 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-[#7C5CFF]/50 flex items-center gap-2.5 text-left transition-colors"
        >
          <span className="w-8 h-8 rounded-lg bg-[#7C5CFF]/15 text-[#7C5CFF] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">Ask AI</span>
        </button>
      </section>

      {/* 4 KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 text-left hover:border-slate-300 dark:hover:border-white/20 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">Total Projects</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-slate-900 dark:text-white mt-1.5">
            {projects.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 text-left hover:border-slate-300 dark:hover:border-white/20 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">Active Projects</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#7C5CFF] mt-1.5">
            {activeProjects.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 text-left hover:border-slate-300 dark:hover:border-white/20 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">Completed Tasks</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-emerald-500 mt-1.5">
            {completedTasks.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 text-left hover:border-slate-300 dark:hover:border-white/20 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">Pending Tasks</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#3B82F6] mt-1.5">
            {pendingTasks.length}
          </p>
        </button>
      </section>

      {/* Main 2-column grid on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Today's Work Summary */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Today&apos;s Work Summary</h2>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="min-h-[36px] text-xs font-medium text-[#7C5CFF] hover:underline inline-flex items-center gap-1"
              >
                <span>Open Tracker</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {todaysLogs.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-[#949DB2]">
                  No daily update logged for today yet.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenDailyComposer}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-900 dark:text-white transition-colors"
                  >
                    Write Manual Update
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSmartSegregate}
                    className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF]/15 text-[#7C5CFF] hover:bg-[#7C5CFF]/25 text-xs font-medium transition-colors"
                  >
                    Segregate Paragraph with AI
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {todaysLogs.map((log) => (
                  <div key={log.id} className="space-y-2.5 pb-3 border-b last:border-b-0 border-slate-100 dark:border-white/[0.06]">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#949DB2]">
                      <span>{log.entryMode === 'ai' ? 'AI Segregated' : 'Manual Log'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {log.projectIds.map((pid) => projectMap.get(pid)?.name || 'Project').join(', ') || 'General'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{log.summary}</p>
                    {log.completedActivities.length > 0 && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400">
                        Completed: {log.completedActivities.join(' · ')}
                      </p>
                    )}
                    {log.blockers.length > 0 && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        Blocker: {log.blockers.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Weekly Progress Visualization */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Weekly Activity</h2>
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">Logs & completed tasks over 7 days</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#949DB2]">
              {weeklySeries.reduce((s, d) => s + d.logsCount, 0)} logs
            </span>
          </div>

          <div className="mt-6 grid grid-cols-7 gap-2 items-end h-36 pt-4">
            {weeklySeries.map((day) => {
              const heightPct = day.totalActivity === 0 ? 8 : Math.max(18, Math.round((day.totalActivity / maxBar) * 100));
              const isToday = day.date === todayIso;
              return (
                <div key={day.date} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#949DB2]">
                    {day.totalActivity}
                  </span>
                  <div className="w-full max-w-[28px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        day.totalActivity === 0
                          ? 'bg-slate-200 dark:bg-white/[0.06]'
                          : isToday
                          ? 'bg-[#7C5CFF]'
                          : 'bg-[#3B82F6]/75'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${day.date}: ${day.logsCount} log(s), ${day.completedCount} completed task(s)`}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      isToday ? 'text-[#7C5CFF]' : 'text-slate-500 dark:text-[#949DB2]'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Upcoming Tasks & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Upcoming Tasks</h2>
            <button
              type="button"
              onClick={onOpenNewTask}
              className="min-h-[36px] text-xs font-medium text-[#3B82F6] hover:underline"
            >
              + New Task
            </button>
          </div>

          {upcomingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-[#949DB2] py-4">No pending tasks. You are caught up.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {upcomingTasks.map((task) => {
                const proj = task.projectId ? projectMap.get(task.projectId) : null;
                return (
                  <div key={task.id} className="py-2.5 flex items-center gap-3 min-h-[56px]">
                    <button
                      type="button"
                      onClick={() => onToggleTaskComplete(task)}
                      aria-label={`Mark ${task.title} as completed`}
                      className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-slate-400 hover:text-emerald-500 transition-colors shrink-0"
                    >
                      {task.status === 'Completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div
                      onClick={() => (proj ? onOpenProjectDetail(proj.id) : onNavigate('projects'))}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{task.title}</p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#949DB2] truncate">
                        <span>{proj ? proj.name : 'Unassigned'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.priority}</span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{task.dueDate}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        task.status === 'Blocked'
                          ? 'text-rose-500'
                          : task.status === 'In Progress'
                          ? 'text-[#3B82F6]'
                          : 'text-slate-500 dark:text-[#949DB2]'
                      }`}
                    >
                      {task.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent Activities</h2>
            <button
              type="button"
              onClick={() => onNavigate('tracker')}
              className="min-h-[36px] text-xs font-medium text-[#7C5CFF] hover:underline"
            >
              View Timeline
            </button>
          </div>

          {recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-[#949DB2] py-4">No recent daily updates recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {recentActivities.map((log) => (
                <div
                  key={log.id}
                  onClick={() => onNavigate('tracker')}
                  className="py-3 space-y-1 cursor-pointer hover:opacity-85 transition-opacity"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#949DB2]">
                    <span className="font-mono tabular-nums">{log.logDate}</span>
                    <span>
                      {log.projectIds.map((pid) => projectMap.get(pid)?.name || 'Project').join(', ') || 'General'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 line-clamp-2">{log.summary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
