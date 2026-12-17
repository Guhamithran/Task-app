import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  getSettings,
  listDailyLogs,
  listProjects,
  listTasks,
  saveSettings,
} from '../../src/db/database';
import {
  askAssistantWithGemini,
  buildOfflineAssistantReply,
  retrieveRelevantContext,
} from '../../src/services/gemini';
import { useAppTheme } from '../../src/theme/ThemeContext';
import {
  AppSettings,
  AssistantMessage,
  DailyLog,
  Project,
  RetrievedContextPreview,
  Task,
} from '../../src/types/models';

const EXAMPLE_QUESTIONS = [
  'What did I work on yesterday?',
  'Show all pending tasks.',
  'What issues remain unresolved?',
  'Give me my monthly work report.',
];

export default function AssistantScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      mode: 'gemini',
      timestamp: new Date().toISOString(),
      content:
        'Ask about your work history, pending tasks, project progress, or blockers. TrackFlow searches your local SQLite database first and only shares relevant records with your consent.',
    },
  ]);

  useFocusEffect(
    useCallback(() => {
      void Promise.all([listProjects(), listTasks(), listDailyLogs(), getSettings()]).then(
        ([p, t, l, s]) => {
          setProjects(p);
          setTasks(t);
          setLogs(l);
          setSettings(s);
        }
      );
    }, [])
  );

  const isOffline = Boolean(settings?.offlineOnlyMode || !settings?.aiEnabled);

  const executeQuery = async (
    queryText: string,
    context: RetrievedContextPreview,
    forceOffline: boolean
  ) => {
    setLoading(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `usr_${Date.now()}`,
        role: 'user',
        mode: forceOffline ? 'offline' : 'gemini',
        timestamp: new Date().toISOString(),
        content: queryText,
      },
    ]);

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
          content: `${errMsg}\n\nOffline SQLite Answer:\n${localFallback.content}`,
          citations: localFallback.citations,
          contextSummary: context.summaryText,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = (preset?: string) => {
    const q = (preset ?? query).trim();
    if (!q || loading) return;
    if (!preset) setQuery('');

    const retrieved = retrieveRelevantContext(q, projects, tasks, logs);
    if (isOffline) {
      void executeQuery(q, retrieved, true);
      return;
    }

    if (settings?.aiConsentMode === 'session_approved') {
      void executeQuery(q, retrieved, false);
    } else {
      Alert.alert(
        'Approve Gemini Context?',
        `TrackFlow retrieved ${retrieved.summaryText} locally. Send only these relevant records to Gemini?`,
        [
          { text: 'Answer Offline', onPress: () => void executeQuery(q, retrieved, true) },
          { text: 'Send to Gemini', onPress: () => void executeQuery(q, retrieved, false) },
        ]
      );
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.rowBetween}>
        <View>
          <Text style={[styles.heading, { color: colors.text }]}>Work Assistant</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            Grounded strictly in your local SQLite records
          </Text>
        </View>
        <Pressable
          onPress={async () => {
            const next = !settings?.offlineOnlyMode;
            await saveSettings({ offlineOnlyMode: next });
            setSettings((prev) => (prev ? { ...prev, offlineOnlyMode: next } : prev));
          }}
          style={[
            styles.modeBadge,
            {
              backgroundColor: isOffline ? 'rgba(245,158,11,0.14)' : colors.card,
              borderColor: isOffline ? colors.warning : colors.border,
            },
          ]}
        >
          <Text style={{ color: isOffline ? colors.warning : colors.accent, fontSize: 11, fontWeight: '700' }}>
            {isOffline ? 'Offline SQLite' : 'Gemini Connected'}
          </Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {EXAMPLE_QUESTIONS.map((q) => (
          <Pressable
            key={q}
            onPress={() => handleAsk(q)}
            style={[styles.suggestionChip, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Ask about pending tasks, blockers, or past work..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
          ]}
        />
        <Pressable
          style={[styles.btn, { backgroundColor: colors.accent }]}
          onPress={() => handleAsk()}
          disabled={loading}
        >
          <Text style={styles.btnText}>{loading ? '...' : 'Ask'}</Text>
        </Pressable>
      </View>

      {messages.map((m) => (
        <View
          key={m.id}
          style={[
            styles.card,
            {
              backgroundColor: m.role === 'user' ? colors.cardAlt : colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={{ color: m.mode === 'offline' ? colors.warning : colors.accent, fontSize: 11, fontWeight: '700' }}>
            {m.role === 'user' ? 'You' : m.mode === 'offline' ? 'Offline SQLite' : 'TrackFlow Gemini'}
            {m.contextSummary ? ` · Retrieved ${m.contextSummary}` : ''}
          </Text>
          <Text style={[styles.body, { color: colors.text }]}>{m.content}</Text>
          {m.citations && m.citations.length > 0 && (
            <View style={styles.citationsWrap}>
              {m.citations.slice(0, 5).map((c, idx) => (
                <Pressable
                  key={`${c.id}_${idx}`}
                  disabled={c.type !== 'project'}
                  onPress={() => {
                    if (c.type === 'project') router.push(`/project/${c.id}`);
                  }}
                  style={[styles.citChip, { backgroundColor: colors.inputBg }]}
                >
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{c.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  heading: { fontSize: 20, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modeBadge: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipsRow: { gap: 8 },
  suggestionChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    fontSize: 14,
  },
  btn: { borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  card: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 6,
  },
  body: { fontSize: 14, lineHeight: 20 },
  citationsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  citChip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
});
