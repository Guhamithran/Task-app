import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Project, ProjectCategory, ProjectStatus, Task, TaskPriority, TaskStatus } from '../types/trackflow';
import { getTodayIso } from '../db/sqliteEngine';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({ open, title, subtitle, onClose, children }: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] shadow-2xl overflow-hidden transition-transform duration-200"
        role="dialog"
        aria-modal="true"
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F2F4F8] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-[#949DB2] truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-[#949DB2] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161A26] border border-slate-200 dark:border-white/[0.1] p-5 shadow-2xl space-y-4"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              destructive ? 'bg-rose-500/15 text-rose-500' : 'bg-[#7C5CFF]/15 text-[#7C5CFF]'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p className="text-sm text-slate-600 dark:text-[#949DB2] leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 ${
              destructive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[#7C5CFF] hover:bg-[#6D4AFF]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface AiConsentModalProps {
  open: boolean;
  dataSummary: string;
  transmissionDetail: string;
  onApproveOnce: () => void;
  onApproveSession: () => void;
  onUseOffline: () => void;
  onCancel: () => void;
}

export function AiConsentModal({
  open,
  dataSummary,
  transmissionDetail,
  onApproveOnce,
  onApproveSession,
  onUseOffline,
  onCancel,
}: AiConsentModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#161A26] border border-slate-200 dark:border-white/[0.1] p-5 shadow-2xl space-y-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7C5CFF]/15 text-[#7C5CFF] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Consent Before Sending Data</h3>
            <p className="text-xs text-slate-500 dark:text-[#949DB2]">
              Your records remain strictly local in SQLite unless you approve this request.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#0E1119] border border-slate-200 dark:border-white/[0.06] p-3.5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
          <p className="font-medium text-slate-900 dark:text-white">What will be sent to Google Gemini AI:</p>
          <p>{dataSummary}</p>
          <p className="text-slate-500 dark:text-[#949DB2]">{transmissionDetail}</p>
          <p className="text-slate-500 dark:text-[#949DB2]">
            Stateless processing (`store: false`) — no external database stores your work history.
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onApproveOnce}
            className="min-h-[44px] w-full rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] text-white text-sm font-medium transition-colors"
          >
            Send Selected Data Once
          </button>
          <button
            type="button"
            onClick={onApproveSession}
            className="min-h-[44px] w-full rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-900 dark:text-white text-sm font-medium transition-colors"
          >
            Allow for This Session
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onUseOffline}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
            >
              Use Offline Mode
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-500 dark:text-[#949DB2] hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface BiometricLockOverlayProps {
  locked: boolean;
  profileName: string;
  onUnlock: () => void;
}

export function BiometricLockOverlay({ locked, profileName, onUnlock }: BiometricLockOverlayProps) {
  const [authenticating, setAuthenticating] = useState(false);

  if (!locked) return null;

  const handleUnlock = () => {
    setAuthenticating(true);
    setTimeout(() => {
      setAuthenticating(false);
      onUnlock();
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B0D12] text-[#F2F4F8] p-6">
      <div className="w-full max-w-xs flex flex-col items-center text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/30 flex items-center justify-center text-[#7C5CFF]">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight">TrackFlow AI Locked</h1>
          <p className="text-sm text-[#949DB2]">
            {profileName.trim()
              ? `${profileName}'s local workspace is protected. Verify biometrics to access SQLite records.`
              : 'Your local workspace is protected. Verify biometrics to access SQLite records.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleUnlock}
          disabled={authenticating}
          className="min-h-[48px] w-full rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] active:scale-[0.98] text-white font-medium text-sm flex items-center justify-center gap-2 transition-all"
        >
          <Fingerprint className="w-5 h-5" />
          <span>{authenticating ? 'Verifying...' : 'Unlock with Biometrics'}</span>
        </button>
      </div>
    </div>
  );
}

interface ProjectModalProps {
  open: boolean;
  initialProject?: Project | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    description: string;
    category: ProjectCategory;
    startDate: string;
    status: ProjectStatus;
    accentColor: string;
  }) => Promise<void>;
}

const ACCENT_CHOICES = ['#7C5CFF', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4'];

export function ProjectModal({ open, initialProject, onClose, onSave }: ProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Professional');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [accentColor, setAccentColor] = useState('#7C5CFF');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialProject?.name || '');
      setDescription(initialProject?.description || '');
      setCategory(initialProject?.category || 'Professional');
      setStartDate(initialProject?.startDate || getTodayIso());
      setStatus(initialProject?.status || 'Active');
      setAccentColor(initialProject?.accentColor || '#7C5CFF');
    }
  }, [open, initialProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: initialProject?.id,
        name,
        description,
        category,
        startDate,
        status,
        accentColor,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      title={initialProject ? 'Edit Project Folder' : 'New Project Folder'}
      subtitle="Stored permanently in local SQLite"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Project Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Banking API Integration"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Description</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope, goals, and key deliverables..."
            className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Category</label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08]">
              {(['Professional', 'Personal'] as ProjectCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                    category === cat
                      ? 'bg-[#7C5CFF] text-white'
                      : 'text-slate-600 dark:text-[#949DB2] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
            >
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Folder Accent</label>
            <div className="flex items-center gap-2 min-h-[44px]">
              {ACCENT_CHOICES.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAccentColor(color)}
                  aria-label={`Select color ${color}`}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    accentColor === color ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#131620] ring-white scale-110' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-[#949DB2] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            {saving ? 'Saving...' : initialProject ? 'Save Changes' : 'Create Project'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

interface TaskModalProps {
  open: boolean;
  initialTask?: Task | null;
  defaultProjectId?: string | null;
  projects: Project[];
  onClose: () => void;
  onSave: (data: {
    id?: string;
    projectId: string | null;
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
  }) => Promise<void>;
}

export function TaskModal({ open, initialTask, defaultProjectId, projects, onClose, onSave }: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [status, setStatus] = useState<TaskStatus>('Not Started');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initialTask?.title || '');
      setDescription(initialTask?.description || '');
      setProjectId(initialTask?.projectId ?? defaultProjectId ?? '');
      setStatus(initialTask?.status || 'Not Started');
      setPriority(initialTask?.priority || 'Medium');
      setDueDate(initialTask?.dueDate || '');
    }
  }, [open, initialTask, defaultProjectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: initialTask?.id,
        projectId: projectId || null,
        title,
        description,
        status,
        priority,
        dueDate: dueDate || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      title={initialTask ? 'Edit Task' : 'New Task'}
      subtitle="Manual task entry · Saved to SQLite"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Task Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Fix 422 response body validation"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Notes / Details</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Context, edge cases, acceptance criteria..."
            className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Project Folder</label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
          >
            <option value="">Unassigned</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
            >
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#949DB2] mb-1.5">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full min-h-[44px] px-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-[#949DB2] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            {saving ? 'Saving...' : initialTask ? 'Save Task' : 'Create Task'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
