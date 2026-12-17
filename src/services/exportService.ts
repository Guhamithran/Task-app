import { jsPDF } from 'jspdf';
import { DailyLog, Project, Task } from '../types/trackflow';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(val: string | number | null | undefined): string {
  const str = val == null ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function downloadTextFile(content: string, filename: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  triggerBlobDownload(blob, filename);
}

export function downloadBinaryFile(bytes: Uint8Array, filename: string, mime = 'application/x-sqlite3'): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  triggerBlobDownload(blob, filename);
}

export function exportReportCsv(params: {
  title: string;
  projects: Project[];
  tasks: Task[];
  logs: DailyLog[];
  filename: string;
}): void {
  const projectMap = new Map(params.projects.map((p) => [p.id, p.name]));
  const lines: string[] = [];

  lines.push(['Record Type', 'Date', 'Project', 'Title / Summary', 'Status', 'Priority', 'Details'].map(escapeCsv).join(','));

  for (const t of params.tasks) {
    lines.push(
      [
        'Task',
        t.dueDate || t.createdAt.slice(0, 10),
        t.projectId ? projectMap.get(t.projectId) || 'Unassigned' : 'Unassigned',
        t.title,
        t.status,
        t.priority,
        t.description,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  for (const l of params.logs) {
    const pNames = l.projectIds.map((pid) => projectMap.get(pid) || pid).join('; ');
    const details = [
      l.completedActivities.length ? `Completed: ${l.completedActivities.join(' | ')}` : '',
      l.pendingActivities.length ? `Pending: ${l.pendingActivities.join(' | ')}` : '',
      l.blockers.length ? `Blockers: ${l.blockers.join(' | ')}` : '',
      l.nextDayPlans.length ? `Next Day: ${l.nextDayPlans.join(' | ')}` : '',
    ]
      .filter(Boolean)
      .join(' // ');

    lines.push(['Daily Log', l.logDate, pNames || 'General', l.summary, l.entryMode.toUpperCase(), '', details].map(escapeCsv).join(','));
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, params.filename);
}

export function exportReportPdf(params: {
  title: string;
  subtitle: string;
  projects: Project[];
  tasks: Task[];
  logs: DailyLog[];
  filename: string;
}): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(20, 24, 38);
  doc.text(params.title, margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 110, 130);
  doc.text(`${params.subtitle} · Generated ${new Date().toLocaleDateString()}`, margin, y);
  y += 18;

  doc.setDrawColor(210, 215, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // Summary Metrics
  const completedTasks = params.tasks.filter((t) => t.status === 'Completed').length;
  const blockedTasks = params.tasks.filter((t) => t.status === 'Blocked').length;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 35, 50);
  doc.text(
    `Projects: ${params.projects.length}   |   Tasks: ${params.tasks.length} (${completedTasks} Completed, ${blockedTasks} Blocked)   |   Daily Logs: ${params.logs.length}`,
    margin,
    y
  );
  y += 24;

  const projectMap = new Map(params.projects.map((p) => [p.id, p.name]));

  if (params.tasks.length > 0) {
    ensureSpace(36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(124, 92, 255);
    doc.text('Tasks', margin, y);
    y += 18;

    for (const t of params.tasks) {
      ensureSpace(36);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(25, 30, 42);
      const line = `[${t.status}] ${t.title} (${t.priority})`;
      const wrapped = doc.splitTextToSize(line, maxWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(95, 105, 125);
      const meta = `Project: ${t.projectId ? projectMap.get(t.projectId) || 'Unassigned' : 'Unassigned'}${t.dueDate ? ` · Due: ${t.dueDate}` : ''}`;
      doc.text(meta, margin + 8, y);
      y += 16;
    }
    y += 10;
  }

  if (params.logs.length > 0) {
    ensureSpace(36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(59, 130, 246);
    doc.text('Daily Work Updates', margin, y);
    y += 18;

    for (const l of params.logs) {
      ensureSpace(54);
      const pNames = l.projectIds.map((id) => projectMap.get(id) || id).join(', ') || 'General';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(25, 30, 42);
      doc.text(`${l.logDate} — ${pNames}`, margin, y);
      y += 14;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(50, 58, 75);
      const summaryLines = doc.splitTextToSize(l.summary || 'No summary text', maxWidth);
      doc.text(summaryLines, margin, y);
      y += summaryLines.length * 13;

      const bullets = [
        ...l.completedActivities.map((c) => `+ Completed: ${c}`),
        ...l.pendingActivities.map((p) => `- Pending: ${p}`),
        ...l.blockers.map((b) => `! Blocker: ${b}`),
        ...l.nextDayPlans.map((n) => `> Next Plan: ${n}`),
      ];
      for (const b of bullets) {
        ensureSpace(20);
        doc.setFontSize(8.8);
        doc.setTextColor(85, 95, 115);
        const bLines = doc.splitTextToSize(b, maxWidth - 12);
        doc.text(bLines, margin + 10, y);
        y += bLines.length * 12;
      }
      y += 10;
    }
  }

  doc.save(params.filename);
}
