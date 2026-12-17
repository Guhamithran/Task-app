import React, { useState } from 'react';
import { Bot, Database, Send, Shield, WifiOff } from 'lucide-react';
import {
  AppSettings,
  AssistantMessage,
  DailyLog,
  Project,
  RetrievedContextPreview,
  Task,
} from '../types/trackflow';
import {
  askAssistantWithGemini,
  buildOfflineAssistantReply,
  retrieveRelevantContext,
} from '../services/aiClient';
import { AiConsentModal } from './Overlays';

interface AssistantViewProps {
  settings: AppSettings;
  projects: Project[];
  tasks: Task[];
  dailyLogs: DailyLog[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenProjectDetail: (projectId: string) => void;
}

const EXAMPLE_QUESTIONS = [
  'What did I work on yesterday?',
  'Summarize my banking project this week.',
  'Show all pending tasks.',
  'When did I last work on API validation?',
  'Give me my monthly work report.',
  'What issues remain unresolved?',
];

export function AssistantView({
  settings,
  projects,
  tasks,
  dailyLogs,
  onUpdateSettings,
  onOpenProjectDetail,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      mode: settings.offlineOnlyMode || !settings.aiEnabled ? 'offline' : 'gemini',
      timestamp: new Date().toISOString(),
      content:
        'Ask about your work history, pending tasks, project progress, or blockers. TrackFlow searches your local SQLite database first and only shares relevant records if you consent.',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [pendingContext, setPendingContext] = useState<RetrievedContextPreview | null>(null);

  const runQuery = async (queryText: string, context: RetrievedContextPreview, forceOffline: boolean) => {
    setLoading(true);
    const userMsg: AssistantMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      mode: forceOffline ? 'offline' : 'gemini',
      timestamp: new Date().toISOString(),
      content: queryText,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      if (forceOffline) {
        const local = buildOfflineAssistantReply(queryText, context);
        setMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: 'assistant',
            mode: 'offline',
            timestamp: new Date().toISOString(),
            content: local.content,
            citations: local.citations,
            contextSummary: context.summaryText,
          },
        ]);
      } else {
        const reply = await askAssistantWithGemini(queryText, context);
        setMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: 'assistant',
            mode: 'gemini',
            timestamp: new Date().toISOString(),
            content: reply.content,
            citations: reply.citations,
            contextSummary: context.summaryText,
          },
        ]);
      }
    } catch (err) {
      const localFallback = buildOfflineAssistantReply(queryText, context);
      const errMsg = err instanceof Error ? err.message : 'AI service unavailable.';
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_${Date.now()}`,
          role: 'assistant',
          mode: 'offline',
          timestamp: new Date().toISOString(),
          content: `${errMsg}\n\nOffline Local SQLite Answer:\n${localFallback.content}`,
          citations: localFallback.citations,
          contextSummary: context.summaryText,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = (questionText?: string) => {
    const query = (questionText ?? input).trim();
    if (!query || loading) return;
    if (!questionText) setInput('');

    const retrieved = retrieveRelevantContext(query, projects, tasks, dailyLogs);
    const shouldOffline = settings.offlineOnlyMode || !settings.aiEnabled;

    if (shouldOffline) {
      void runQuery(query, retrieved, true);
      return;
    }

    if (settings.aiConsentMode === 'session_approved') {
      void runQuery(query, retrieved, false);
    } else {
      setPendingQuery(query);
      setPendingContext(retrieved);
    }
  };

  const isOffline = settings.offlineOnlyMode || !settings.aiEnabled;

  return (
    <div className="flex flex-col h-[calc(100vh-148px)] lg:h-[calc(100vh-64px)] space-y-4">
      {/* Header + Offline Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Work Assistant</h1>
          <p className="text-xs text-slate-500 dark:text-[#949DB2]">
            Grounded strictly in your local SQLite records
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ offlineOnlyMode: !settings.offlineOnlyMode })}
          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
            isOffline
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
              : 'bg-white dark:bg-[#131620] border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200'
          }`}
        >
          {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5 text-[#7C5CFF]" />}
          <span>{isOffline ? 'Offline Local Mode' : 'Gemini + Consent Mode'}</span>
        </button>
      </div>

      {/* Quick Example Prompts */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
        {EXAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => handleAsk(q)}
            className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] hover:border-[#7C5CFF]/50 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="flex-1 overflow-y-auto rounded-2xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] p-4 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 space-y-2 ${
                m.role === 'user'
                  ? 'bg-[#7C5CFF] text-white'
                  : 'bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-100'
              }`}
            >
              {m.role === 'assistant' && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#949DB2]">
                  <Bot className="w-3.5 h-3.5 text-[#7C5CFF]" />
                  <span>{m.mode === 'offline' ? 'Local SQLite Search' : 'Gemini AI (Grounded)'}</span>
                  {m.contextSummary && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Database className="w-3 h-3" />
                        {m.contextSummary}
                      </span>
                    </>
                  )}
                </div>
              )}

              <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>

              {m.citations && m.citations.length > 0 && (
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.06] flex flex-wrap gap-1.5">
                  {m.citations.slice(0, 6).map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (c.type === 'project') onOpenProjectDetail(c.id);
                      }}
                      className="text-[11px] text-[#3B82F6] hover:underline"
                    >
                      [{c.label}]
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 dark:text-[#949DB2] px-2">
            Retrieving local SQLite records and generating grounded response...
          </div>
        )}
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about yesterday's work, pending tasks, blockers, or project summaries..."
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#131620] border border-slate-200 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#7C5CFF]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send query"
          className="min-h-[48px] min-w-[48px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AFF] disabled:opacity-50 text-white flex items-center justify-center transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      <AiConsentModal
        open={Boolean(pendingQuery && pendingContext)}
        dataSummary={`Question + ${pendingContext?.summaryText || 'selected local records'} retrieved from SQLite.`}
        transmissionDetail="Only matching records for your question are transmitted—never your entire database or file attachments."
        onApproveOnce={() => {
          if (pendingQuery && pendingContext) {
            const q = pendingQuery;
            const c = pendingContext;
            setPendingQuery(null);
            setPendingContext(null);
            void runQuery(q, c, false);
          }
        }}
        onApproveSession={async () => {
          if (pendingQuery && pendingContext) {
            const q = pendingQuery;
            const c = pendingContext;
            setPendingQuery(null);
            setPendingContext(null);
            await onUpdateSettings({ aiConsentMode: 'session_approved' });
            void runQuery(q, c, false);
          }
        }}
        onUseOffline={() => {
          if (pendingQuery && pendingContext) {
            const q = pendingQuery;
            const c = pendingContext;
            setPendingQuery(null);
            setPendingContext(null);
            void runQuery(q, c, true);
          }
        }}
        onCancel={() => {
          setPendingQuery(null);
          setPendingContext(null);
        }}
      />
    </div>
  );
}
