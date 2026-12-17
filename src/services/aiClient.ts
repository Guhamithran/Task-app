import {
  AssistantCitation,
  DailyLog,
  Project,
  RetrievedContextPreview,
  SegregatedDailyDraft,
  Task,
} from '../types/trackflow';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

// Local deterministic sentence-based fallback when Offline Mode is enabled
export function parseParagraphOffline(
  paragraph: string,
  logDate: string,
  projects: Project[]
): SegregatedDailyDraft {
  const sentences = paragraph
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lower = paragraph.toLowerCase();
  const matchedProjects = projects.filter((p) => {
    const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    return lower.includes(p.name.toLowerCase()) || words.some((w) => lower.includes(w));
  });

  const completedActivities: { id: string; text: string; include: boolean }[] = [];
  const pendingActivities: { id: string; text: string; include: boolean }[] = [];
  const blockers: { id: string; text: string; include: boolean }[] = [];
  const followUpActions: { id: string; text: string; include: boolean }[] = [];
  const meetingUpdates: { id: string; text: string; include: boolean }[] = [];
  const importantDates: { id: string; text: string; include: boolean }[] = [];
  const tasks: SegregatedDailyDraft['tasks'] = [];

  for (const s of sentences) {
    const sl = s.toLowerCase();
    const matchedProj = matchedProjects.find((p) => {
      const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      return sl.includes(p.name.toLowerCase()) || words.some((w) => sl.includes(w));
    });

    if (/issue|blocker|error|bug|fail|broken|problem|stuck/.test(sl)) {
      blockers.push({ id: uid('blk'), text: s, include: true });
      tasks.push({
        id: uid('tsk'),
        include: true,
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Blocked',
        priority: 'High',
        dueDate: '',
        projectId: matchedProj?.id ?? (matchedProjects.length === 1 ? matchedProjects[0].id : null),
        suggestedProjectName: matchedProj?.name ?? null,
        confidence: matchedProj ? 'medium' : 'low',
      });
    } else if (/meeting|sync|call|standup|discussed|discussion/.test(sl)) {
      meetingUpdates.push({ id: uid('mtg'), text: s, include: true });
    } else if (/tomorrow|next|follow up|need to|pending|later|will /.test(sl)) {
      pendingActivities.push({ id: uid('pnd'), text: s, include: true });
      followUpActions.push({ id: uid('flw'), text: s, include: true });
      tasks.push({
        id: uid('tsk'),
        include: true,
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Not Started',
        priority: 'Medium',
        dueDate: '',
        projectId: matchedProj?.id ?? (matchedProjects.length === 1 ? matchedProjects[0].id : null),
        suggestedProjectName: matchedProj?.name ?? null,
        confidence: matchedProj ? 'medium' : 'low',
      });
    } else if (/completed|finished|done|tested|implemented|fixed|shipped|built/.test(sl)) {
      completedActivities.push({ id: uid('cmp'), text: s, include: true });
      tasks.push({
        id: uid('tsk'),
        include: true,
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Completed',
        priority: 'Medium',
        dueDate: logDate,
        projectId: matchedProj?.id ?? (matchedProjects.length === 1 ? matchedProjects[0].id : null),
        suggestedProjectName: matchedProj?.name ?? null,
        confidence: matchedProj ? 'medium' : 'low',
      });
    } else {
      completedActivities.push({ id: uid('cmp'), text: s, include: true });
    }
  }

  return {
    logDate,
    summary: sentences[0] || paragraph.slice(0, 140),
    matchedProjectIds: matchedProjects.map((p) => p.id),
    unmatchedProjectMentions: matchedProjects.length === 0 ? ['Unassigned work context'] : [],
    tasks,
    completedActivities,
    pendingActivities,
    blockers,
    followUpActions,
    meetingUpdates,
    importantDates,
    sourceMode: 'offline_parser',
  };
}

export async function segregateWithGemini(
  paragraph: string,
  logDate: string,
  projects: Project[]
): Promise<SegregatedDailyDraft> {
  const res = await fetch('/api/ai/segregate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      paragraph,
      logDate,
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
      })),
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `AI segregation failed (${res.status})`);
  }

  const data = await res.json();
  return {
    logDate,
    summary: String(data.summary || ''),
    matchedProjectIds: Array.isArray(data.matchedProjectIds) ? data.matchedProjectIds : [],
    unmatchedProjectMentions: Array.isArray(data.unmatchedProjectMentions) ? data.unmatchedProjectMentions : [],
    tasks: Array.isArray(data.tasks)
      ? data.tasks.map((t: Record<string, unknown>) => ({
          id: uid('tsk'),
          include: true,
          title: String(t.title || ''),
          description: String(t.description || ''),
          status: (['Not Started', 'In Progress', 'Completed', 'Blocked'].includes(String(t.status))
            ? String(t.status)
            : 'Not Started') as SegregatedDailyDraft['tasks'][number]['status'],
          priority: (['Low', 'Medium', 'High', 'Urgent'].includes(String(t.priority))
            ? String(t.priority)
            : 'Medium') as SegregatedDailyDraft['tasks'][number]['priority'],
          dueDate: typeof t.dueDate === 'string' ? t.dueDate : '',
          projectId: typeof t.projectId === 'string' && t.projectId ? t.projectId : null,
          suggestedProjectName: typeof t.suggestedProjectName === 'string' ? t.suggestedProjectName : null,
          confidence: (['high', 'medium', 'low'].includes(String(t.confidence)) ? String(t.confidence) : 'low') as
            | 'high'
            | 'medium'
            | 'low',
        }))
      : [],
    completedActivities: (Array.isArray(data.completedActivities) ? data.completedActivities : []).map((text: string) => ({
      id: uid('cmp'),
      text: String(text),
      include: true,
    })),
    pendingActivities: (Array.isArray(data.pendingActivities) ? data.pendingActivities : []).map((text: string) => ({
      id: uid('pnd'),
      text: String(text),
      include: true,
    })),
    blockers: (Array.isArray(data.blockers) ? data.blockers : []).map((text: string) => ({
      id: uid('blk'),
      text: String(text),
      include: true,
    })),
    followUpActions: (Array.isArray(data.followUpActions) ? data.followUpActions : []).map((text: string) => ({
      id: uid('flw'),
      text: String(text),
      include: true,
    })),
    meetingUpdates: (Array.isArray(data.meetingUpdates) ? data.meetingUpdates : []).map((text: string) => ({
      id: uid('mtg'),
      text: String(text),
      include: true,
    })),
    importantDates: (Array.isArray(data.importantDates) ? data.importantDates : []).map((text: string) => ({
      id: uid('idt'),
      text: String(text),
      include: true,
    })),
    sourceMode: 'gemini',
  };
}

// Retrieve ONLY relevant SQLite records before transmitting to Gemini (data minimization)
export function retrieveRelevantContext(
  query: string,
  projects: Project[],
  tasks: Task[],
  logs: DailyLog[]
): RetrievedContextPreview {
  const q = query.toLowerCase();
  const tokens = q
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !['what', 'when', 'where', 'show', 'give', 'the', 'this', 'with', 'about', 'work', 'worked', 'last', 'did'].includes(w));

  const wantsAllPending = /pending|todo|open|remaining|unresolved|issue|blocker/.test(q);
  const wantsWeek = /week|recent|yesterday|today/.test(q);
  const wantsMonth = /month|report|summary|all/.test(q);

  const matchedProjects = projects.filter((p) => {
    const hay = `${p.name} ${p.description} ${p.category}`.toLowerCase();
    return tokens.some((t) => hay.includes(t)) || (wantsMonth && p.status === 'Active');
  });
  const selectedProjects = matchedProjects.length > 0 ? matchedProjects : projects.slice(0, 5);
  const matchedProjIds = new Set(matchedProjects.map((p) => p.id));

  const now = new Date();
  const cutoffDays = wantsMonth ? 31 : wantsWeek ? 8 : 30;
  const cutoffDate = new Date(now);
  cutoffDate.setDate(cutoffDate.getDate() - cutoffDays);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  let selectedTasks = tasks.filter((t) => {
    const hay = `${t.title} ${t.description} ${t.status} ${t.priority}`.toLowerCase();
    const tokenHit = tokens.some((tok) => hay.includes(tok));
    const projHit = t.projectId ? matchedProjIds.has(t.projectId) : false;
    const statusHit = wantsAllPending && (t.status !== 'Completed');
    return tokenHit || projHit || statusHit;
  });

  if (selectedTasks.length === 0) {
    selectedTasks = tasks.slice(0, 8);
  } else {
    selectedTasks = selectedTasks.slice(0, 15);
  }

  let selectedLogs = logs.filter((l) => {
    const hay = `${l.summary} ${l.completedActivities.join(' ')} ${l.pendingActivities.join(' ')} ${l.blockers.join(' ')} ${l.meetingUpdates.join(' ')}`.toLowerCase();
    const tokenHit = tokens.some((tok) => hay.includes(tok));
    const projHit = l.projectIds.some((pid) => matchedProjIds.has(pid));
    const dateHit = (wantsWeek || wantsMonth) && l.logDate >= cutoffIso;
    const issueHit = /issue|blocker|unresolved|problem/.test(q) && l.blockers.length > 0;
    return tokenHit || projHit || dateHit || issueHit;
  });

  if (selectedLogs.length === 0) {
    selectedLogs = logs.slice(0, 5);
  } else {
    selectedLogs = selectedLogs.slice(0, 12);
  }

  return {
    projects: selectedProjects,
    tasks: selectedTasks,
    dailyLogs: selectedLogs,
    summaryText: `${selectedProjects.length} project${selectedProjects.length === 1 ? '' : 's'}, ${selectedTasks.length} task${selectedTasks.length === 1 ? '' : 's'}, and ${selectedLogs.length} daily log${selectedLogs.length === 1 ? '' : 's'}`,
  };
}

export function buildOfflineAssistantReply(
  query: string,
  context: RetrievedContextPreview
): { content: string; citations: AssistantCitation[] } {
  const q = query.toLowerCase();
  const projectMap = new Map(context.projects.map((p) => [p.id, p.name]));
  const citations: AssistantCitation[] = [];

  if (/issue|blocker|unresolved|problem/.test(q)) {
    const blockedTasks = context.tasks.filter((t) => t.status === 'Blocked');
    const logBlockers = context.dailyLogs.flatMap((l) => l.blockers.map((b) => ({ date: l.logDate, text: b, id: l.id })));
    const lines: string[] = [];
    if (blockedTasks.length > 0) {
      lines.push(`Blocked Tasks (${blockedTasks.length}):`);
      blockedTasks.forEach((t) => {
        lines.push(`- ${t.title} [${t.priority}] (${t.projectId ? projectMap.get(t.projectId) || 'Project' : 'Unassigned'})`);
        citations.push({ type: 'task', id: t.id, label: t.title });
      });
    }
    if (logBlockers.length > 0) {
      lines.push(`\nLogged Blockers (${logBlockers.length}):`);
      logBlockers.forEach((b) => {
        lines.push(`- ${b.date}: ${b.text}`);
        citations.push({ type: 'daily_log', id: b.id, label: b.date, date: b.date });
      });
    }
    if (lines.length === 0) {
      return { content: 'No blocked tasks or unresolved blockers were found in your local SQLite records.', citations };
    }
    return { content: lines.join('\n'), citations };
  }

  if (/pending|todo|open|remaining/.test(q)) {
    const open = context.tasks.filter((t) => t.status !== 'Completed');
    if (open.length === 0) {
      return { content: 'All matching tasks in your local SQLite database are marked Completed.', citations };
    }
    const lines = [`Pending & Active Tasks (${open.length}):`];
    for (const t of open) {
      lines.push(`- [${t.status}] ${t.title} · ${t.priority}${t.dueDate ? ` · Due ${t.dueDate}` : ''}`);
      citations.push({ type: 'task', id: t.id, label: t.title });
    }
    return { content: lines.join('\n'), citations };
  }

  const lines: string[] = [`Local SQLite Summary (${context.summaryText}):`];
  if (context.dailyLogs.length > 0) {
    lines.push('\nRecent Matching Daily Updates:');
    for (const l of context.dailyLogs.slice(0, 6)) {
      const pNames = l.projectIds.map((pid) => projectMap.get(pid) || 'Project').join(', ');
      lines.push(`- ${l.logDate}${pNames ? ` (${pNames})` : ''}: ${l.summary}`);
      citations.push({ type: 'daily_log', id: l.id, label: `${l.logDate} Log`, date: l.logDate });
    }
  }
  if (context.tasks.length > 0) {
    lines.push('\nMatching Tasks:');
    for (const t of context.tasks.slice(0, 6)) {
      lines.push(`- [${t.status}] ${t.title}`);
      citations.push({ type: 'task', id: t.id, label: t.title });
    }
  }

  return { content: lines.join('\n'), citations };
}

export async function askAssistantWithGemini(
  query: string,
  context: RetrievedContextPreview
): Promise<{ content: string; citations: AssistantCitation[] }> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      context: {
        projects: context.projects.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          status: p.status,
          startDate: p.startDate,
        })),
        tasks: context.tasks.map((t) => ({
          id: t.id,
          projectId: t.projectId,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
        })),
        dailyLogs: context.dailyLogs.map((l) => ({
          id: l.id,
          logDate: l.logDate,
          summary: l.summary,
          completedActivities: l.completedActivities,
          pendingActivities: l.pendingActivities,
          blockers: l.blockers,
          nextDayPlans: l.nextDayPlans,
          meetingUpdates: l.meetingUpdates,
          projectIds: l.projectIds,
        })),
      },
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Assistant request failed (${res.status})`);
  }

  const data = await res.json();
  return {
    content: String(data.answer || ''),
    citations: Array.isArray(data.citations) ? data.citations : [],
  };
}
