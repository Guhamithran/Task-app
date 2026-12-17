import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  DailyLog,
  Project,
  ProjectCategory,
  ProjectStatus,
  SegregatedDailyDraft,
  TaskPriority,
  TaskStatus,
} from '../types/trackflow';
import { getTodayIso } from '../db/sqliteEngine';
import { parseParagraphOffline, segregateWithGemini } from '../services/aiClient';
import { exportReportCsv, exportReportPdf } from '../services/exportService';
import { AiConsentModal, ConfirmDialog } from './Overlays';

interface DailyTrackerViewProps {
  settings: AppSettings;
  projects: Project[];
  dailyLogs: DailyLog[];
  initialMode?: 'timeline' | 'manual' | 'smart';
  onSaveDailyLog: (input: {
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
  }) => Promise<DailyLog>;
  onDeleteDailyLog: (id: string) => Promise<void>;
  onSaveTask: (input: {
    projectId: string | null;
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
  }) => Promise<unknown>;
  onQuickCreateProject: (input: {
    name: string;
    description: string;
    category: ProjectCategory;
    startDate: string;
    status: ProjectStatus;
    accentColor: string;
  }) => Promise<Project>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

type CalendarScope = 'Daily' | 'Weekly' | 'Monthly';
type TrackerMode = 'timeline' | 'manual' | 'smart';

const SAMPLE_PARAGRAPH =
  'Today I worked on banking API integration. Completed entity ID validation and tested the API in Postman. The response body has an issue which I need to discuss tomorrow. Also attended a project meeting about deployment.';

function getWeekDates(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const anchor = new Date(y, m - 1, d);
  const dayOfWeek = anchor.getDay();
  const start = new Date(anchor);
  start.setDate(anchor.getDate() - dayOfWeek);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(start);
    cur.setDate(start.getDate() + i);
    out.push(
      `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
    );
  }
  return out;
}

function getMonthGrid(anchorIso: string): { iso: string; day: number; inMonth: boolean }[] {
  const [y, m] = anchorIso.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: { iso: string; day: number; inMonth: boolean }[] = [];

  for (let i = 0; i < startOffset; i++) {
    const d = new Date(y, m - 1, 1 - (startOffset - i));
    cells.push({
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      day: d.getDate(),
      inMonth: false,
    });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      iso: `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      inMonth: true,
    });
  }
  return cells;
}

export function DailyTrackerView({
  settings,
  projects,
  dailyLogs,
  initialMode = 'timeline',
  onSaveDailyLog,
  onDeleteDailyLog,
  onSaveTask,
  onQuickCreateProject,
  onUpdateSettings,
}: DailyTrackerViewProps) {
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [calendarScope, setCalendarScope] = useState<CalendarScope>('Daily');
  const [mode, setMode] = useState<TrackerMode>(initialMode);

  // Manual Entry State
  const [editingLogId, setEditingLogId] = useState<string | undefined>(undefined);
  const [manualProjectIds, setManualProjectIds] = useState<string[]>([]);
  const [manualSummary, setManualSummary] = useState('');
  const [manualCompleted, setManualCompleted] = useState<string[]>([]);
  const [manualPending, setManualPending] = useState<string[]>([]);
  const [manualBlockers, setManualBlockers] = useState<string[]>([]);
  const [manualNextPlans, setManualNextPlans] = useState<string[]>([]);
  const [newCompletedText, setNewCompletedText] = useState('');
  const [newPendingText, setNewPendingText] = useState('');
  const [newBlockerText, setNewBlockerText] = useState('');
  const [newNextPlanText, setNewNextPlanText] = useState('');
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [inlineTaskProjectId, setInlineTaskProjectId] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  // Smart AI Paragraph Segregation State
  const [paragraph, setParagraph] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SegregatedDailyDraft | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [inlineNewProjName, setInlineNewProjName] = useState('');
  const [inlineNewProjCategory, setInlineNewProjCategory] = useState<ProjectCategory>('Professional');
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [confirmDeleteLog, setConfirmDeleteLog] = useState<DailyLog | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const monthGrid = useMemo(() => getMonthGrid(selectedDate), [selectedDate]);

  const visibleLogs = useMemo(() => {
    if (calendarScope === 'Daily') {
      return dailyLogs.filter((l) => l.logDate === selectedDate);
    }
    if (calendarScope === 'Weekly') {
      const set = new Set(weekDates);
      return dailyLogs.filter((l) => set.has(l.logDate));
    }
    const ym = selectedDate.slice(0, 7);
    return dailyLogs.filter((l) => l.logDate.startsWith(ym));
  }, [dailyLogs, calendarScope, selectedDate, weekDates]);

  const openManualComposer = (existing?: DailyLog) => {
    if (existing) {
      setEditingLogId(existing.id);
      setSelectedDate(existing.logDate);
      setManualProjectIds(existing.projectIds);
      setManualSummary(existing.summary);
      setManualCompleted(existing.completedActivities);
      setManualPending(existing.pendingActivities);
      setManualBlockers(existing.blockers);
      setManualNextPlans(existing.nextDayPlans);
    } else {
      setEditingLogId(undefined);
      setManualProjectIds(projects[0] ? [projects[0].id] : []);
      setManualSummary('');
      setManualCompleted([]);
      setManualPending([]);
      setManualBlockers([]);
      setManualNextPlans([]);
    }
    setMode('manual');
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSummary.trim()) return;
    setSavingManual(true);
    try {
      await onSaveDailyLog({
        id: editingLogId,
        logDate: selectedDate,
        summary: manualSummary,
        completedActivities: manualCompleted,
        pendingActivities: manualPending,
        blockers: manualBlockers,
        nextDayPlans: manualNextPlans,
        entryMode: 'manual',
        projectIds: manualProjectIds,
      });
      if (inlineTaskTitle.trim()) {
        await onSaveTask({
          projectId: inlineTaskProjectId || manualProjectIds[0] || null,
          title: inlineTaskTitle.trim(),
          description: `Added from daily update (${selectedDate})`,
          status: 'Not Started',
          priority: 'Medium',
          dueDate: selectedDate,
        });
        setInlineTaskTitle('');
      }
      setMode('timeline');
    } finally {
      setSavingManual(false);
    }
  };

  const executeSegregation = async (useOfflineParser: boolean) => {
    setAnalyzing(true);
    setAiError(null);
    setSavedNotice(null);
    try {
      if (useOfflineParser) {
        const localDraft = parseParagraphOffline(paragraph, selectedDate, projects);
        setDraft(localDraft);
      } else {
        const aiDraft = await segregateWithGemini(paragraph, selectedDate, projects);
        setDraft(aiDraft);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to analyze paragraph.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTriggerAnalyze = () => {
    if (paragraph.trim().length < 5) {
      setAiError('Please enter a paragraph describing your day first.');
      return;
    }
    setAiError(null);
    if (settings.offlineOnlyMode || !settings.aiEnabled) {
      void executeSegregation(true);
      return;
    }
    if (settings.aiConsentMode === 'session_approved') {
      void executeSegregation(false);
    } else {
      setConsentOpen(true);
    }
  };

  const handleApproveAndSaveDraft = async () => {
    if (!draft) return;
    setSavingDraft(true);
    try {
      const includedTasks = draft.tasks.filter((t) => t.include && t.title.trim());
      const projectIds = new Set<string>(draft.matchedProjectIds);
      for (const t of includedTasks) {
        if (t.projectId) projectIds.add(t.projectId);
        await onSaveTask({
          projectId: t.projectId,
          title: t.title.trim(),
          description: t.description.trim(),
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate || null,
        });
      }

      await onSaveDailyLog({
        logDate: draft.logDate,
        summary: draft.summary.trim() || paragraph.slice(0, 140),
        completedActivities: draft.completedActivities.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        pendingActivities: draft.pendingActivities.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        blockers: draft.blockers.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        nextDayPlans: draft.followUpActions.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        meetingUpdates: draft.meetingUpdates.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        importantDates: draft.importantDates.filter((i) => i.include && i.text.trim()).map((i) => i.text.trim()),
        rawParagraph: paragraph,
        entryMode: 'ai',
        projectIds: Array.from(projectIds),
      });

      setDraft(null);
      setParagraph('');
      setSavedNotice('Approved entries saved permanently to SQLite.');
      setMode('timeline');
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Daily Tracker</h1>
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">
            Daily timeline, manual logs, and AI paragraph segregation
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] overflow-x-auto">
          <button
            type="button"
            onClick={() => setMode('timeline')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              mode === 'timeline' ? 'bg-[#7C5CFF] text-white' : 'text-slate-600 dark:text-[#949DB2]'
            }`}
          >
            Timeline
          </button>
          <button
            type="button"
            onClick={() => openManualComposer()}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              mode === 'manual' ? 'bg-[#7C5CFF] text-white' : 'text-slate-600 dark:text-[#949DB2]'
            }`}
          >
            Manual Entry
          </button>
          <button
            type="button"
            onClick={() => setMode('smart')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
              mode === 'smart' ? 'bg-[#7C5CFF] text-white' : 'text-slate-600 dark:text-[#949DB2]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Smart AI Entry</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-center justify-between text-xs text-emerald-500">
          <span>{savedNotice}</span>
          <button type="button" onClick={() => setSavedNotice(null)} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SMART AI PARAGRAPH SEGREGATION VIEW */}
      {mode === 'smart' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Smart AI Paragraph Segregation
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Describe your entire day in one paragraph. You review and edit every card before saving to SQLite.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setParagraph(SAMPLE_PARAGRAPH)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  Load Example
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={paragraph}
              onChange={(e) => setParagraph(e.target.value)}
              placeholder="Example: Today I worked on banking API integration. Completed entity ID validation and tested the API in Postman. The response body has an issue which I need to discuss tomorrow. Also attended a project meeting about deployment."
              className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:border-[#7C5CFF]"
            />

            {aiError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-400 space-y-2">
                <p>{aiError}</p>
                <button
                  type="button"
                  onClick={() => void executeSegregation(true)}
                  className="underline font-medium text-rose-300"
                >
                  Run Offline Local Parser instead
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                {settings.offlineOnlyMode || !settings.aiEnabled
                  ? 'Offline Mode active — uses local deterministic parser.'
                  : 'Consent required before sending paragraph to Google Gemini.'}
              </p>
              <button
                type="button"
                onClick={handleTriggerAnalyze}
                disabled={analyzing}
                className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>{analyzing ? 'Analyzing...' : 'Segregate into Review Cards'}</span>
              </button>
            </div>
          </section>

          {/* Editable AI Review Cards */}
          {draft && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Review Extracted Entries ({draft.sourceMode === 'gemini' ? 'Gemini AI' : 'Offline Parser'})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                    Nothing is saved yet. Edit fields, assign projects, or remove items before approving.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-rose-500"
                >
                  Discard Draft
                </button>
              </div>

              {/* Project Association & Unmatched Project Resolution */}
              <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Project Associations</h4>
                <div className="flex flex-wrap gap-2">
                  {projects.map((p) => {
                    const active = draft.matchedProjectIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? draft.matchedProjectIds.filter((id) => id !== p.id)
                            : [...draft.matchedProjectIds, p.id];
                          setDraft({ ...draft, matchedProjectIds: next });
                        }}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                            : 'bg-slate-50 dark:bg-[#0B0D12] text-slate-600 dark:text-[#949DB2] border-slate-200 dark:border-white/[0.08]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>

                {(draft.unmatchedProjectMentions.length > 0 || draft.matchedProjectIds.length === 0) && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2.5">
                    <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                      {draft.unmatchedProjectMentions.length > 0
                        ? `Unmatched project mention: ${draft.unmatchedProjectMentions.join(', ')}. Choose an existing project above or create a new folder:`
                        : 'No project confidently matched. Select a project above or create a new folder:'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={inlineNewProjName}
                        onChange={(e) => setInlineNewProjName(e.target.value)}
                        placeholder="New project folder name..."
                        className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs"
                      />
                      <select
                        value={inlineNewProjCategory}
                        onChange={(e) => setInlineNewProjCategory(e.target.value as ProjectCategory)}
                        className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs"
                      >
                        <option value="Professional">Professional</option>
                        <option value="Personal">Personal</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!inlineNewProjName.trim()) return;
                          const created = await onQuickCreateProject({
                            name: inlineNewProjName.trim(),
                            description: 'Created from Smart AI Paragraph review',
                            category: inlineNewProjCategory,
                            startDate: draft.logDate,
                            status: 'Active',
                            accentColor: '#7C5CFF',
                          });
                          setDraft({
                            ...draft,
                            matchedProjectIds: [...draft.matchedProjectIds, created.id],
                            unmatchedProjectMentions: [],
                            tasks: draft.tasks.map((t) => (t.projectId ? t : { ...t, projectId: created.id })),
                          });
                          setInlineNewProjName('');
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Create & Link</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Daily Summary Card */}
              <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-2">
                <label className="block text-sm font-semibold text-slate-900 dark:text-white">Daily Summary</label>
                <textarea
                  rows={2}
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
                />
              </div>

              {/* Extracted Tasks (Editable Cards) */}
              <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Extracted Tasks ({draft.tasks.filter((t) => t.include).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        tasks: [
                          ...draft.tasks,
                          {
                            id: `tsk_${Date.now()}`,
                            include: true,
                            title: '',
                            description: '',
                            status: 'Not Started',
                            priority: 'Medium',
                            dueDate: '',
                            projectId: draft.matchedProjectIds[0] || null,
                            suggestedProjectName: null,
                            confidence: 'high',
                          },
                        ],
                      })
                    }
                    className="text-xs font-medium text-[#7C5CFF] hover:underline"
                  >
                    + Add Task Card
                  </button>
                </div>

                {draft.tasks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#949DB2]">No discrete tasks extracted.</p>
                ) : (
                  <div className="space-y-3">
                    {draft.tasks.map((task, idx) => (
                      <div
                        key={task.id}
                        className={`rounded-xl p-3.5 border space-y-2.5 ${
                          task.include
                            ? 'bg-slate-50 dark:bg-[#0B0D12] border-slate-200 dark:border-white/[0.08]'
                            : 'opacity-50 bg-slate-50/50 dark:bg-[#0B0D12]/40 border-slate-200/50 dark:border-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={task.include}
                            onChange={(e) => {
                              const next = [...draft.tasks];
                              next[idx] = { ...task, include: e.target.checked };
                              setDraft({ ...draft, tasks: next });
                            }}
                            className="w-4 h-4 accent-[#7C5CFF]"
                          />
                          <input
                            type="text"
                            value={task.title}
                            onChange={(e) => {
                              const next = [...draft.tasks];
                              next[idx] = { ...task, title: e.target.value };
                              setDraft({ ...draft, tasks: next });
                            }}
                            placeholder="Task title..."
                            className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-sm font-medium"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({ ...draft, tasks: draft.tasks.filter((t) => t.id !== task.id) })
                            }
                            aria-label="Remove extracted task"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={task.projectId || ''}
                            onChange={(e) => {
                              const next = [...draft.tasks];
                              next[idx] = { ...task, projectId: e.target.value || null };
                              setDraft({ ...draft, tasks: next });
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs"
                          >
                            <option value="">
                              {task.suggestedProjectName ? `Choose project (suggested: ${task.suggestedProjectName})` : 'Choose project...'}
                            </option>
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={task.status}
                            onChange={(e) => {
                              const next = [...draft.tasks];
                              next[idx] = { ...task, status: e.target.value as TaskStatus };
                              setDraft({ ...draft, tasks: next });
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs"
                          >
                            <option value="Not Started">Not Started</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Blocked">Blocked</option>
                          </select>

                          <select
                            value={task.priority}
                            onChange={(e) => {
                              const next = [...draft.tasks];
                              next[idx] = { ...task, priority: e.target.value as TaskPriority };
                              setDraft({ ...draft, tasks: next });
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs"
                          >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Urgent">Urgent</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Activity Buckets */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    { key: 'completedActivities', label: 'Completed Activities' },
                    { key: 'pendingActivities', label: 'Pending Activities' },
                    { key: 'blockers', label: 'Issues & Blockers' },
                    { key: 'followUpActions', label: 'Follow-Up Actions' },
                    { key: 'meetingUpdates', label: 'Meeting Updates' },
                    { key: 'importantDates', label: 'Important Dates' },
                  ] as const
                ).map(({ key, label }) => {
                  const list = draft[key];
                  return (
                    <div
                      key={key}
                      className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 space-y-2.5"
                    >
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{label}</h4>
                      {list.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-[#949DB2]">None detected</p>
                      ) : (
                        <div className="space-y-2">
                          {list.map((item, i) => (
                            <div key={item.id} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={item.include}
                                onChange={(e) => {
                                  const next = [...list];
                                  next[i] = { ...item, include: e.target.checked };
                                  setDraft({ ...draft, [key]: next });
                                }}
                                className="w-4 h-4 accent-[#7C5CFF]"
                              />
                              <input
                                type="text"
                                value={item.text}
                                onChange={(e) => {
                                  const next = [...list];
                                  next[i] = { ...item, text: e.target.value };
                                  setDraft({ ...draft, [key]: next });
                                }}
                                className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft({ ...draft, [key]: list.filter((x) => x.id !== item.id) })
                                }
                                aria-label="Remove item"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={handleApproveAndSaveDraft}
                  className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingDraft ? 'Saving to SQLite...' : 'Approve & Save All to SQLite'}</span>
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* MANUAL ENTRY COMPOSER */}
      {mode === 'manual' && (
        <form
          onSubmit={handleSaveManual}
          className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {editingLogId ? 'Edit Daily Work Log' : 'New Manual Daily Update'}
            </h2>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-2">
              Associate Project(s)
            </label>
            <div className="flex flex-wrap gap-2">
              {projects.map((p) => {
                const selected = manualProjectIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setManualProjectIds(
                        selected ? manualProjectIds.filter((id) => id !== p.id) : [...manualProjectIds, p.id]
                      )
                    }
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                        : 'bg-slate-50 dark:bg-[#0B0D12] text-slate-600 dark:text-[#949DB2] border-slate-200 dark:border-white/[0.08]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">
              Work Summary
            </label>
            <textarea
              rows={3}
              required
              value={manualSummary}
              onChange={(e) => setManualSummary(e.target.value)}
              placeholder="Summarize what you worked on..."
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                label: 'Completed Activities',
                items: manualCompleted,
                setItems: setManualCompleted,
                draftVal: newCompletedText,
                setDraftVal: setNewCompletedText,
                placeholder: 'Add completed item...',
              },
              {
                label: 'Pending Activities',
                items: manualPending,
                setItems: setManualPending,
                draftVal: newPendingText,
                setDraftVal: setNewPendingText,
                placeholder: 'Add pending item...',
              },
              {
                label: 'Problems & Blockers',
                items: manualBlockers,
                setItems: setManualBlockers,
                draftVal: newBlockerText,
                setDraftVal: setNewBlockerText,
                placeholder: 'Add blocker...',
              },
              {
                label: 'Next-Day Plans',
                items: manualNextPlans,
                setItems: setManualNextPlans,
                draftVal: newNextPlanText,
                setDraftVal: setNewNextPlanText,
                placeholder: 'Add next-day plan...',
              },
            ].map((bucket) => (
              <div key={bucket.label} className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2]">
                  {bucket.label}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bucket.draftVal}
                    onChange={(e) => bucket.setDraftVal(e.target.value)}
                    placeholder={bucket.placeholder}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!bucket.draftVal.trim()) return;
                      bucket.setItems([...bucket.items, bucket.draftVal.trim()]);
                      bucket.setDraftVal('');
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
                {bucket.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0D12] text-xs"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => bucket.setItems(bucket.items.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] p-3.5 space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2]">
              Optional: Also Create an Individual Task
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder="Task title (optional)..."
                className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.1] text-xs"
              />
              <select
                value={inlineTaskProjectId}
                onChange={(e) => setInlineTaskProjectId(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.1] text-xs"
              >
                <option value="">Default selected project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setMode('timeline')}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-[#949DB2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingManual || !manualSummary.trim()}
              className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-sm font-medium"
            >
              {savingManual ? 'Saving...' : editingLogId ? 'Update Entry' : 'Save Daily Log'}
            </button>
          </div>
        </form>
      )}

      {/* TIMELINE + CALENDAR VIEW */}
      {mode === 'timeline' && (
        <div className="space-y-4">
          {/* Calendar Scope Bar + Date Picker */}
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D12]">
                {(['Daily', 'Weekly', 'Monthly'] as CalendarScope[]).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setCalendarScope(scope)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors ${
                      calendarScope === scope
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-slate-600 dark:text-[#949DB2]'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs font-mono"
                />
              </div>
            </div>

            {/* Horizontal 7-Day Scroller for Daily / Weekly */}
            {calendarScope !== 'Monthly' ? (
              <div className="grid grid-cols-7 gap-1.5">
                {weekDates.map((iso) => {
                  const [y, m, d] = iso.split('-').map(Number);
                  const dateObj = new Date(y, m - 1, d);
                  const dayLabel = dateObj.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
                  const hasLogs = dailyLogs.some((l) => l.logDate === iso);
                  const isSelected = iso === selectedDate;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className={`min-h-[56px] rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                        isSelected
                          ? 'bg-[#7C5CFF] text-white'
                          : 'bg-slate-50 dark:bg-[#0B0D12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="text-[11px] opacity-75">{dayLabel}</span>
                      <span className="text-sm font-semibold font-mono tabular-nums">{d}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          hasLogs ? (isSelected ? 'bg-white' : 'bg-[#3B82F6]') : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                  <div key={idx} className="text-center text-[11px] font-medium text-slate-400 py-1">
                    {d}
                  </div>
                ))}
                {monthGrid.map((cell) => {
                  const hasLogs = dailyLogs.some((l) => l.logDate === cell.iso);
                  const isSelected = cell.iso === selectedDate;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDate(cell.iso)}
                      className={`min-h-[42px] rounded-lg flex flex-col items-center justify-center text-xs font-mono tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[#7C5CFF] text-white'
                          : cell.inMonth
                          ? 'bg-slate-50 dark:bg-[#0B0D12] text-slate-800 dark:text-slate-200'
                          : 'opacity-35 text-slate-500'
                      }`}
                    >
                      <span>{cell.day}</span>
                      {hasLogs && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            isSelected ? 'bg-white' : 'bg-[#3B82F6]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Period Export Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <span className="text-xs text-slate-500 dark:text-[#949DB2]">
                Showing {visibleLogs.length} update{visibleLogs.length === 1 ? '' : 's'} ({calendarScope})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportReportPdf({
                      title: `TrackFlow AI — ${calendarScope} Work Summary`,
                      subtitle: `Anchor date ${selectedDate}`,
                      projects,
                      tasks: [],
                      logs: visibleLogs,
                      filename: `trackflow-${calendarScope.toLowerCase()}-${selectedDate}.pdf`,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF Report</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportReportCsv({
                      title: `${calendarScope} Work Summary`,
                      projects,
                      tasks: [],
                      logs: visibleLogs,
                      filename: `trackflow-${calendarScope.toLowerCase()}-${selectedDate}.csv`,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>
          </section>

          {/* Daily Timeline Feed */}
          {visibleLogs.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-[#949DB2]">
                No daily work entries recorded for this {calendarScope.toLowerCase()} selection.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openManualComposer()}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Manual Update</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('smart')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Smart AI Paragraph</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#949DB2]">
                        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                          {log.logDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{log.entryMode === 'ai' ? 'AI Segregated' : 'Manual Entry'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {log.projectIds.map((pid) => projectMap.get(pid)?.name || 'Project').join(', ') || 'General'}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white mt-1.5 leading-relaxed">
                        {log.summary}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openManualComposer(log)}
                        aria-label="Edit log"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-white"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLog(log)}
                        aria-label="Delete log"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                    {log.completedActivities.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-medium text-emerald-500">Completed</p>
                        <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                          {log.completedActivities.map((c, i) => (
                            <li key={i}>• {c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {log.pendingActivities.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-medium text-[#3B82F6]">Pending</p>
                        <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                          {log.pendingActivities.map((p, i) => (
                            <li key={i}>• {p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {log.blockers.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-medium text-rose-500">Blockers</p>
                        <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                          {log.blockers.map((b, i) => (
                            <li key={i}>• {b}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {log.nextDayPlans.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-medium text-[#7C5CFF]">Next-Day Plans</p>
                        <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                          {log.nextDayPlans.map((n, i) => (
                            <li key={i}>• {n}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <AiConsentModal
        open={consentOpen}
        dataSummary={`1 daily work paragraph (${paragraph.trim().length} characters) and ${projects.length} project folder names/descriptions for matching.`}
        transmissionDetail="Only this paragraph and project list are transmitted to Google Gemini. Historical logs and attachments are not sent."
        onApproveOnce={() => {
          setConsentOpen(false);
          void executeSegregation(false);
        }}
        onApproveSession={async () => {
          setConsentOpen(false);
          await onUpdateSettings({ aiConsentMode: 'session_approved' });
          void executeSegregation(false);
        }}
        onUseOffline={() => {
          setConsentOpen(false);
          void executeSegregation(true);
        }}
        onCancel={() => setConsentOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteLog)}
        title="Delete Daily Work Log?"
        message={`Permanently remove the entry for ${confirmDeleteLog?.logDate} from SQLite?`}
        confirmLabel="Delete Entry"
        destructive
        onCancel={() => setConfirmDeleteLog(null)}
        onConfirm={async () => {
          if (confirmDeleteLog) {
            await onDeleteDailyLog(confirmDeleteLog.id);
            setConfirmDeleteLog(null);
          }
        }}
      />
    </div>
  );
}
