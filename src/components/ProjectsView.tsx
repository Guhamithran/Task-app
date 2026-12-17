import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  FileSpreadsheet,
  FileText,
  Folder,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DailyLog,
  Project,
  ProjectAttachment,
  ProjectNote,
  ProjectStatus,
  Task,
} from '../types/trackflow';
import { exportReportCsv, exportReportPdf, formatBytes } from '../services/exportService';
import { ConfirmDialog } from './Overlays';

interface ProjectsViewProps {
  projects: Project[];
  tasks: Task[];
  dailyLogs: DailyLog[];
  notes: ProjectNote[];
  attachments: ProjectAttachment[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onOpenNewProject: () => void;
  onOpenEditProject: (project: Project) => void;
  onChangeProjectStatus: (id: string, status: ProjectStatus) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onOpenNewTask: (projectId?: string) => void;
  onOpenEditTask: (task: Task) => void;
  onToggleTaskComplete: (task: Task) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onSaveNote: (input: { id?: string; projectId: string; title: string; content: string }) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onAddAttachment: (input: {
    projectId: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
  }) => Promise<void>;
  onDeleteAttachment: (id: string) => Promise<void>;
}

type ProjectFolderFilter = 'All' | 'Active' | 'Personal' | 'Professional' | 'Archived';
type DetailTab = 'Overview' | 'Daily Logs' | 'Tasks' | 'Pending Activities' | 'Notes' | 'Attachments' | 'Reports';

const DETAIL_TABS: DetailTab[] = [
  'Overview',
  'Daily Logs',
  'Tasks',
  'Pending Activities',
  'Notes',
  'Attachments',
  'Reports',
];

export function ProjectsView({
  projects,
  tasks,
  dailyLogs,
  notes,
  attachments,
  selectedProjectId,
  onSelectProject,
  onOpenNewProject,
  onOpenEditProject,
  onChangeProjectStatus,
  onDeleteProject,
  onOpenNewTask,
  onOpenEditTask,
  onToggleTaskComplete,
  onDeleteTask,
  onSaveNote,
  onDeleteNote,
  onAddAttachment,
  onDeleteAttachment,
}: ProjectsViewProps) {
  const [filter, setFilter] = useState<ProjectFolderFilter>('All');
  const [search, setSearch] = useState('');
  const [detailTab, setDetailTab] = useState<DetailTab>('Overview');

  // Note editor state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>(undefined);

  // Confirm delete states
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'Active' && p.status !== 'Active') return false;
      if (filter === 'Archived' && p.status !== 'Archived') return false;
      if (filter === 'Personal' && p.category !== 'Personal') return false;
      if (filter === 'Professional' && p.category !== 'Professional') return false;
      if (q && !`${p.name} ${p.description} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, filter, search]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, projectId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      await onAddAttachment({
        projectId,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataBase64: base64,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadAttachment = (att: ProjectAttachment) => {
    const byteChars = atob(att.dataBase64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNums)], { type: att.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = att.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (selectedProject) {
    const pTasks = tasks.filter((t) => t.projectId === selectedProject.id);
    const pLogs = dailyLogs.filter((l) => l.projectIds.includes(selectedProject.id));
    const pNotes = notes.filter((n) => n.projectId === selectedProject.id);
    const pAttachments = attachments.filter((a) => a.projectId === selectedProject.id);

    const completedCount = pTasks.filter((t) => t.status === 'Completed').length;
    const blockedCount = pTasks.filter((t) => t.status === 'Blocked').length;
    const progressPct = pTasks.length === 0 ? 0 : Math.round((completedCount / pTasks.length) * 100);

    const pendingTasks = pTasks.filter((t) => t.status !== 'Completed');
    const logPendingItems = pLogs.flatMap((l) =>
      l.pendingActivities.map((item) => ({ date: l.logDate, text: item, type: 'Pending Activity' }))
    );
    const logBlockers = pLogs.flatMap((l) =>
      l.blockers.map((item) => ({ date: l.logDate, text: item, type: 'Blocker' }))
    );

    return (
      <div className="space-y-5 pb-6">
        {/* Top bar back + actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onSelectProject(null);
              setDetailTab('Overview');
            }}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-medium text-slate-600 dark:text-[#949DB2] hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Folders</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenEditProject(selectedProject)}
              className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-[#7C5CFF]/50"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            {selectedProject.status === 'Archived' ? (
              <button
                type="button"
                onClick={() => onChangeProjectStatus(selectedProject.id, 'Active')}
                className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-emerald-500 inline-flex items-center gap-1.5"
              >
                <ArchiveRestore className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeProjectStatus(selectedProject.id, 'Archived')}
                className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-600 dark:text-[#949DB2] inline-flex items-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmDeleteProject(selectedProject)}
              aria-label="Delete project"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Project Header Card */}
        <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: selectedProject.accentColor }}
            >
              <Folder className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white truncate">{selectedProject.name}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#949DB2] mt-1">
                <span>{selectedProject.category}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedProject.status}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Started {selectedProject.startDate}</span>
              </div>
            </div>
          </div>

          {selectedProject.description && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{selectedProject.description}</p>
          )}

          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#949DB2]">Task Completion</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                {progressPct}% ({completedCount}/{pTasks.length})
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: selectedProject.accentColor }}
              />
            </div>
          </div>
        </section>

        {/* Scrollable Section Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {DETAIL_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDetailTab(tab)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                detailTab === tab
                  ? 'bg-[#7C5CFF] text-white'
                  : 'bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-[#949DB2] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>

        {/* Tab Content */}
        {detailTab === 'Overview' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4">
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">Total Tasks</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-1">{pTasks.length}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4">
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">Blocked</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-rose-500 mt-1">{blockedCount}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4">
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">Daily Logs</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-[#3B82F6] mt-1">{pLogs.length}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4">
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">Notes & Files</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-1">
                {pNotes.length + pAttachments.length}
              </p>
            </div>
          </div>
        )}

        {detailTab === 'Daily Logs' && (
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Project Daily Work Logs</h2>
            {pLogs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#949DB2]">No daily work updates linked to this project yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {pLogs.map((log) => (
                  <div key={log.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#949DB2]">
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {log.logDate}
                      </span>
                      <span>{log.entryMode === 'ai' ? 'AI Segregated' : 'Manual'}</span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{log.summary}</p>
                    {log.completedActivities.length > 0 && (
                      <p className="text-xs text-emerald-500">Done: {log.completedActivities.join(' · ')}</p>
                    )}
                    {log.blockers.length > 0 && (
                      <p className="text-xs text-rose-500">Blocker: {log.blockers.join(' · ')}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {detailTab === 'Tasks' && (
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Project Tasks</h2>
              <button
                type="button"
                onClick={() => onOpenNewTask(selectedProject.id)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Task</span>
              </button>
            </div>
            {pTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#949DB2]">No tasks in this folder yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {pTasks.map((t) => (
                  <div key={t.id} className="py-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleTaskComplete(t)}
                      className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-slate-400 hover:text-emerald-500 shrink-0"
                      aria-label={`Toggle ${t.title}`}
                    >
                      {t.status === 'Completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          t.status === 'Completed'
                            ? 'line-through text-slate-400 dark:text-[#949DB2]'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {t.title}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#949DB2]">
                        <span>{t.status}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.priority}</span>
                        {t.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Due {t.dueDate}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenEditTask(t)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white"
                      aria-label="Edit task"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTask(t)}
                      className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-rose-500"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {detailTab === 'Pending Activities' && (
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Pending Activities & Blockers</h2>
            {pendingTasks.length === 0 && logPendingItems.length === 0 && logBlockers.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#949DB2]">No pending items or blockers for this project.</p>
            ) : (
              <div className="space-y-4">
                {pendingTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{t.title}</p>
                      <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                        Task · {t.status} · {t.priority}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTaskComplete(t)}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-medium shrink-0"
                    >
                      Mark Done
                    </button>
                  </div>
                ))}
                {[...logBlockers, ...logPendingItems].map((item, idx) => (
                  <div key={idx} className="py-2 border-b last:border-b-0 border-slate-100 dark:border-white/[0.06]">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#949DB2]">
                      <span className={item.type === 'Blocker' ? 'text-rose-500 font-medium' : 'text-[#3B82F6] font-medium'}>
                        {item.type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.date}</span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">{item.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {detailTab === 'Notes' && (
          <section className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!noteTitle.trim()) return;
                await onSaveNote({
                  id: editingNoteId,
                  projectId: selectedProject.id,
                  title: noteTitle,
                  content: noteContent,
                });
                setNoteTitle('');
                setNoteContent('');
                setEditingNoteId(undefined);
              }}
              className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingNoteId ? 'Edit Note' : 'Add Project Note'}
              </h2>
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
              />
              <textarea
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write specifications, commands, links, or decisions..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm"
              />
              <div className="flex justify-end gap-2">
                {editingNoteId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(undefined);
                      setNoteTitle('');
                      setNoteContent('');
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-slate-500"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-xs font-medium"
                >
                  {editingNoteId ? 'Update Note' : 'Save Note'}
                </button>
              </div>
            </form>

            {pNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{note.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-[#949DB2] font-mono tabular-nums">
                      Updated {note.updatedAt.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(note.id);
                        setNoteTitle(note.title);
                        setNoteContent(note.content);
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-white"
                      aria-label="Edit note"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
              </div>
            ))}
          </section>
        )}

        {detailTab === 'Attachments' && (
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Private Local Attachments</h2>
                <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                  Stored inside your private local application directory
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => handleFileUpload(e, selectedProject.id)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>Attach File</span>
              </button>
            </div>

            {pAttachments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#949DB2]">No attachments uploaded to this folder.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {pAttachments.map((att) => (
                  <div key={att.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Paperclip className="w-4 h-4 text-[#7C5CFF] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{att.name}</p>
                        <p className="text-xs text-slate-500 dark:text-[#949DB2] font-mono tabular-nums">
                          {formatBytes(att.sizeBytes)} · {att.createdAt.slice(0, 10)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(att)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-[#3B82F6]"
                        aria-label="Download attachment"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAttachment(att.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                        aria-label="Delete attachment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {detailTab === 'Reports' && (
          <section className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Project Progress Report</h2>
              <p className="text-xs text-slate-500 dark:text-[#949DB2]">
                Export tasks, completion stats, and daily work updates for {selectedProject.name}.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  exportReportPdf({
                    title: `${selectedProject.name} — Project Report`,
                    subtitle: `${selectedProject.category} · ${selectedProject.status}`,
                    projects: [selectedProject],
                    tasks: pTasks,
                    logs: pLogs,
                    filename: `${selectedProject.name.toLowerCase().replace(/\s+/g, '-')}-report.pdf`,
                  })
                }
                className="min-h-[52px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-sm font-medium flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                <span>Export Project PDF</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  exportReportCsv({
                    title: selectedProject.name,
                    projects: [selectedProject],
                    tasks: pTasks,
                    logs: pLogs,
                    filename: `${selectedProject.name.toLowerCase().replace(/\s+/g, '-')}-report.csv`,
                  })
                }
                className="min-h-[52px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-900 dark:text-white text-sm font-medium flex items-center justify-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export Project CSV</span>
              </button>
            </div>
          </section>
        )}

        <ConfirmDialog
          open={Boolean(confirmDeleteProject)}
          title="Delete Project Folder?"
          message={`Permanently delete "${confirmDeleteProject?.name}" and its notes and attachments? Tasks will become unassigned.`}
          confirmLabel="Delete Permanently"
          destructive
          onCancel={() => setConfirmDeleteProject(null)}
          onConfirm={async () => {
            if (confirmDeleteProject) {
              await onDeleteProject(confirmDeleteProject.id);
              setConfirmDeleteProject(null);
              onSelectProject(null);
            }
          }}
        />

        <ConfirmDialog
          open={Boolean(confirmDeleteTask)}
          title="Delete Task?"
          message={`Remove "${confirmDeleteTask?.title}" from SQLite?`}
          confirmLabel="Delete Task"
          destructive
          onCancel={() => setConfirmDeleteTask(null)}
          onConfirm={async () => {
            if (confirmDeleteTask) {
              await onDeleteTask(confirmDeleteTask.id);
              setConfirmDeleteTask(null);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Projects</h1>
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">
            Separate personal & professional folders stored in SQLite
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewProject}
          className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Project Folder</span>
        </button>
      </div>

      {/* Search & Filter Segmented Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project folders..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] overflow-x-auto">
          {(['All', 'Active', 'Professional', 'Personal', 'Archived'] as ProjectFolderFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === tab
                  ? 'bg-[#7C5CFF] text-white'
                  : 'text-slate-600 dark:text-[#949DB2] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Folder Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-8 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-[#949DB2]">No project folders match this filter.</p>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium"
          >
            Create Project Folder
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredProjects.map((project) => {
            const pTasks = tasks.filter((t) => t.projectId === project.id);
            const done = pTasks.filter((t) => t.status === 'Completed').length;
            const pct = pTasks.length === 0 ? 0 : Math.round((done / pTasks.length) * 100);
            const logsCount = dailyLogs.filter((l) => l.projectIds.includes(project.id)).length;

            return (
              <div
                key={project.id}
                onClick={() => onSelectProject(project.id)}
                className="rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-[#7C5CFF]/50 p-5 space-y-4 cursor-pointer transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: project.accentColor }}
                  >
                    <Folder className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">{project.name}</h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#949DB2] mt-0.5">
                      <span>{project.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.status}</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-[#949DB2] line-clamp-2 min-h-[32px]">
                  {project.description || 'No description provided.'}
                </p>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-[#949DB2] font-mono tabular-nums">
                      {pTasks.length} tasks · {logsCount} logs
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: project.accentColor }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
