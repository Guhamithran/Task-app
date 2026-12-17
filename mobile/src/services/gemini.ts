import {
  AssistantCitation,
  DailyLog,
  Project,
  RetrievedContextPreview,
  Task,
} from '../types/models';
import { getStoredGeminiApiKey } from './secureStore';

export interface MobileSegregatedOutput {
  summary: string;
  matchedProjectIds: string[];
  unmatchedProjectMentions: string[];
  completedActivities: string[];
  pendingActivities: string[];
  blockers: string[];
  followUpActions: string[];
  meetingUpdates: string[];
  importantDates: string[];
  tasks: {
    title: string;
    description: string;
    status: 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';
    priority: 'Low' | 'Medium' | 'High' | 'Urgent';
    dueDate?: string;
    projectId: string;
    suggestedProjectName: string;
  }[];
  sourceMode?: 'gemini' | 'offline_parser';
}

const DEFAULT_APP_URL =
  process.env.EXPO_PUBLIC_APP_URL ||
  'https://ais-pre-ab6y24o6pqrk26tv37vyva-643909975898.asia-east1.run.app';

export async function checkGeminiServiceHealth(): Promise<boolean> {
  const storedKey = await getStoredGeminiApiKey();
  if (storedKey) return true;
  if (!DEFAULT_APP_URL) return false;
  try {
    const res = await fetch(`${DEFAULT_APP_URL.replace(/\/$/, '')}/api/health`);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) return false;
    const data = await res.json();
    return Boolean(data?.aiConfigured);
  } catch {
    return false;
  }
}

export function parseParagraphOffline(
  paragraph: string,
  logDate: string,
  projects: Project[]
): MobileSegregatedOutput {
  const sentences = paragraph
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lower = paragraph.toLowerCase();
  const matchedProjects = projects.filter((p) => {
    const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    return lower.includes(p.name.toLowerCase()) || words.some((w) => lower.includes(w));
  });

  const completedActivities: string[] = [];
  const pendingActivities: string[] = [];
  const blockers: string[] = [];
  const followUpActions: string[] = [];
  const meetingUpdates: string[] = [];
  const importantDates: string[] = [];
  const tasks: MobileSegregatedOutput['tasks'] = [];

  for (const s of sentences) {
    const sl = s.toLowerCase();
    const matchedProj = matchedProjects.find((p) => {
      const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      return sl.includes(p.name.toLowerCase()) || words.some((w) => sl.includes(w));
    });
    const projectId = matchedProj?.id ?? (matchedProjects.length === 1 ? matchedProjects[0].id : '');
    const suggestedProjectName = matchedProj?.name ?? '';

    if (/issue|blocker|error|bug|fail|broken|problem|stuck/.test(sl)) {
      blockers.push(s);
      tasks.push({
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Blocked',
        priority: 'High',
        dueDate: '',
        projectId,
        suggestedProjectName,
      });
    } else if (/meeting|sync|call|standup|discussed|discussion/.test(sl)) {
      meetingUpdates.push(s);
    } else if (/tomorrow|next|follow up|need to|pending|later|will /.test(sl)) {
      pendingActivities.push(s);
      followUpActions.push(s);
      tasks.push({
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Not Started',
        priority: 'Medium',
        dueDate: '',
        projectId,
        suggestedProjectName,
      });
    } else if (/completed|finished|done|tested|implemented|fixed|shipped|built/.test(sl)) {
      completedActivities.push(s);
      tasks.push({
        title: s.length > 72 ? `${s.slice(0, 69)}...` : s,
        description: s,
        status: 'Completed',
        priority: 'Medium',
        dueDate: logDate,
        projectId,
        suggestedProjectName,
      });
    } else {
      completedActivities.push(s);
    }
  }

  return {
    summary: sentences[0] || paragraph.slice(0, 140),
    matchedProjectIds: matchedProjects.map((p) => p.id),
    unmatchedProjectMentions: matchedProjects.length === 0 ? ['Unassigned work context'] : [],
    completedActivities,
    pendingActivities,
    blockers,
    followUpActions,
    meetingUpdates,
    importantDates,
    tasks,
    sourceMode: 'offline_parser',
  };
}

export async function segregateParagraphOnDevice(
  paragraph: string,
  logDate: string,
  projects: Project[],
  offlineOnly = false
): Promise<MobileSegregatedOutput> {
  if (offlineOnly) {
    return parseParagraphOffline(paragraph, logDate, projects);
  }

  const apiKey = await getStoredGeminiApiKey();

  if (!apiKey && DEFAULT_APP_URL) {
    const res = await fetch(`${DEFAULT_APP_URL.replace(/\/$/, '')}/api/ai/segregate`, {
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
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      const err = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
      throw new Error(
        err.error || 'Hosted Gemini endpoint is unreachable or requires authentication.'
      );
    }
    const parsed = (await res.json()) as MobileSegregatedOutput;
    return { ...parsed, sourceMode: 'gemini' };
  }

  if (!apiKey) {
    return parseParagraphOffline(paragraph, logDate, projects);
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'Analyze the work paragraph strictly against Existing Projects. Never invent project names, dates, or tasks. Return strict JSON matching: summary, matchedProjectIds, unmatchedProjectMentions, completedActivities, pendingActivities, blockers, followUpActions, meetingUpdates, importantDates, tasks (array of {title, description, status, priority, dueDate, projectId, suggestedProjectName}).',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Date: ${logDate}\nProjects: ${JSON.stringify(
                  projects.map((p) => ({ id: p.id, name: p.name, category: p.category }))
                )}\nParagraph: ${paragraph}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini request failed (${response.status})`);
  }

  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(text) as MobileSegregatedOutput;
  return { ...parsed, sourceMode: 'gemini' };
}

export function retrieveRelevantContext(
  query: string,
  projects: Project[],
  tasks: Task[],
  logs: DailyLog[]
): RetrievedContextPreview {
  const q = query.toLowerCase();
  const tokens = q
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !['what', 'when', 'where', 'show', 'give', 'the', 'this', 'with', 'about', 'work', 'worked', 'last', 'did'].includes(w)
    );

  const wantsAllPending = /pending|todo|open|remaining|unresolved|issue|blocker/.test(q);
  const wantsWeek = /week|recent|yesterday|today/.test(q);
  const wantsMonth = /month|report|summary|all/.test(q);

  const matchedProjects = projects.filter((p) => {
    const hay = `${p.name} ${p.description} ${p.category}`.toLowerCase();
    return tokens.some((t) => hay.includes(t)) || (wantsMonth && p.status === 'Active');
  });
  const selectedProjects = matchedProjects.length > 0 ? matchedProjects : projects.slice(0, 5);
  const matchedProjIds = new Set(matchedProjects.map((p) => p.id));

  const cutoffDays = wantsMonth ? 31 : wantsWeek ? 8 : 30;
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - cutoffDays);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  let selectedTasks = tasks.filter((t) => {
    const hay = `${t.title} ${t.description} ${t.status} ${t.priority}`.toLowerCase();
    const tokenHit = tokens.some((tok) => hay.includes(tok));
    const projHit = t.projectId ? matchedProjIds.has(t.projectId) : false;
    const statusHit = wantsAllPending && t.status !== 'Completed';
    return tokenHit || projHit || statusHit;
  });

  selectedTasks = selectedTasks.length === 0 ? tasks.slice(0, 8) : selectedTasks.slice(0, 15);

  let selectedLogs = logs.filter((l) => {
    const hay = `${l.summary} ${l.completedActivities.join(' ')} ${l.pendingActivities.join(' ')} ${l.blockers.join(' ')} ${l.meetingUpdates.join(' ')}`.toLowerCase();
    const tokenHit = tokens.some((tok) => hay.includes(tok));
    const projHit = l.projectIds.some((pid) => matchedProjIds.has(pid));
    const dateHit = (wantsWeek || wantsMonth) && l.logDate >= cutoffIso;
    const issueHit = /issue|blocker|unresolved|problem/.test(q) && l.blockers.length > 0;
    return tokenHit || projHit || dateHit || issueHit;
  });

  selectedLogs = selectedLogs.length === 0 ? logs.slice(0, 5) : selectedLogs.slice(0, 12);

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
    const logBlockers = context.dailyLogs.flatMap((l) =>
      l.blockers.map((b) => ({ date: l.logDate, text: b, id: l.id }))
    );
    const lines: string[] = [];
    if (blockedTasks.length > 0) {
      lines.push(`Blocked Tasks (${blockedTasks.length}):`);
      blockedTasks.forEach((t) => {
        lines.push(`• ${t.title} [${t.priority}] (${t.projectId ? projectMap.get(t.projectId) || 'Project' : 'Unassigned'})`);
        citations.push({ type: 'task', id: t.id, label: t.title });
      });
    }
    if (logBlockers.length > 0) {
      lines.push(`\nLogged Blockers (${logBlockers.length}):`);
      logBlockers.forEach((b) => {
        lines.push(`• ${b.date}: ${b.text}`);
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
      lines.push(`• [${t.status}] ${t.title} · ${t.priority}${t.dueDate ? ` · Due ${t.dueDate}` : ''}`);
      citations.push({ type: 'task', id: t.id, label: t.title });
    }
    return { content: lines.join('\n'), citations };
  }

  const lines: string[] = [`Local SQLite Summary (${context.summaryText}):`];
  if (context.dailyLogs.length > 0) {
    lines.push('\nRecent Matching Daily Updates:');
    for (const l of context.dailyLogs.slice(0, 6)) {
      const pNames = l.projectIds.map((pid) => projectMap.get(pid) || 'Project').join(', ');
      lines.push(`• ${l.logDate}${pNames ? ` (${pNames})` : ''}: ${l.summary}`);
      citations.push({ type: 'daily_log', id: l.id, label: `${l.logDate} Log`, date: l.logDate });
    }
  }
  if (context.tasks.length > 0) {
    lines.push('\nMatching Tasks:');
    for (const t of context.tasks.slice(0, 6)) {
      lines.push(`• [${t.status}] ${t.title}`);
      citations.push({ type: 'task', id: t.id, label: t.title });
    }
  }
  if (context.projects.length === 0 && context.tasks.length === 0 && context.dailyLogs.length === 0) {
    lines.push('\nNo records found yet in your device SQLite database. Create projects, daily logs, or import a backup from Settings.');
  }

  return { content: lines.join('\n'), citations };
}

export async function askAssistantWithGemini(
  query: string,
  context: RetrievedContextPreview
): Promise<{ content: string; citations: AssistantCitation[] }> {
  const apiKey = await getStoredGeminiApiKey();

  const payloadContext = {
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
  };

  if (!apiKey && DEFAULT_APP_URL) {
    const res = await fetch(`${DEFAULT_APP_URL.replace(/\/$/, '')}/api/ai/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, context: payloadContext }),
    });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      const err = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
      throw new Error(
        err.error || 'Hosted Gemini endpoint is unreachable or requires authentication.'
      );
    }
    const data = await res.json();
    return {
      content: String(data.answer || ''),
      citations: Array.isArray(data.citations) ? data.citations : [],
    };
  }

  if (!apiKey) {
    throw new Error('Offline fallback active.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are the TrackFlow AI Work Assistant. Answer strictly and exclusively using the Retrieved Local SQLite Records JSON. Return JSON: { "answer": string, "citations": [{ "type": "project"|"task"|"daily_log", "id": string, "label": string, "date"?: string }] }.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Question: ${query}\nRecords: ${JSON.stringify(payloadContext)}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini Assistant failed (${response.status})`);
  }

  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{"answer":"No response generated.","citations":[]}';
  const parsed = JSON.parse(text);
  return {
    content: String(parsed.answer || ''),
    citations: Array.isArray(parsed.citations) ? parsed.citations : [],
  };
}
