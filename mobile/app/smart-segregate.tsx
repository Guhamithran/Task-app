import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  getSettings,
  listProjects,
  upsertDailyLog,
  upsertProject,
  upsertTask,
} from '../src/db/database';
import {
  MobileSegregatedOutput,
  parseParagraphOffline,
  segregateParagraphOnDevice,
} from '../src/services/gemini';
import { useAppTheme } from '../src/theme/ThemeContext';
import { AppSettings, Project, TaskPriority, TaskStatus } from '../src/types/models';

const STATUS_CYCLE: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'Blocked'];
const PRIORITY_CYCLE: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export default function SmartSegregateScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [paragraph, setParagraph] = useState('');
  const [draft, setDraft] = useState<MobileSegregatedOutput | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void Promise.all([listProjects(), getSettings()]).then(([p, s]) => {
      setProjects(p.filter((proj) => proj.status !== 'Archived'));
      setSettings(s);
    });
  }, []);

  const runAnalysis = async (forceOffline = false) => {
    setLoading(true);
    try {
      const offline = forceOffline || Boolean(settings?.offlineOnlyMode || !settings?.aiEnabled);
      const output = await segregateParagraphOnDevice(paragraph, logDate, projects, offline);
      setDraft(output);
    } catch (e) {
      const fallback = parseParagraphOffline(paragraph, logDate, projects);
      setDraft(fallback);
      Alert.alert(
        'Switched to Offline Parser',
        e instanceof Error ? `${e.message}\n\nUsed local offline parser instead.` : 'Used local offline parser.'
      );
    } finally {
      setLoading(false);
    }
  };

  const askConsentAndAnalyze = () => {
    if (!paragraph.trim()) return;
    if (settings?.offlineOnlyMode || !settings?.aiEnabled) {
      void runAnalysis(true);
      return;
    }
    if (settings?.aiConsentMode === 'session_approved') {
      void runAnalysis(false);
      return;
    }
    Alert.alert(
      'Consent Required',
      'Your paragraph and project names will be sent to Google Gemini for segregation. Records are never stored externally.',
      [
        { text: 'Use Offline Parser', onPress: () => void runAnalysis(true) },
        { text: 'Approve & Analyze', onPress: () => void runAnalysis(false) },
      ]
    );
  };

  const createProjectInline = async (projectName: string) => {
    const clean = projectName.trim();
    if (!clean) return;
    const now = new Date().toISOString();
    const created: Project = {
      id: `proj_${Date.now()}`,
      name: clean,
      description: 'Created from Smart AI Segregation review',
      category: 'Professional',
      startDate: logDate,
      status: 'Active',
      accentColor: '#7C5CFF',
      createdAt: now,
      updatedAt: now,
    };
    await upsertProject(created);
    setProjects((prev) => [created, ...prev]);
    if (draft) {
      setDraft({
        ...draft,
        matchedProjectIds: Array.from(new Set([...(draft.matchedProjectIds || []), created.id])),
        unmatchedProjectMentions: (draft.unmatchedProjectMentions || []).filter((m) => m !== projectName),
        tasks: (draft.tasks || []).map((t) =>
          !t.projectId && t.suggestedProjectName?.toLowerCase() === clean.toLowerCase()
            ? { ...t, projectId: created.id }
            : t
        ),
      });
    }
  };

  const approveAndSave = async () => {
    if (!draft) return;
    const now = new Date().toISOString();
    for (const t of draft.tasks || []) {
      if (!t.title.trim()) continue;
      await upsertTask({
        id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        projectId: t.projectId || null,
        title: t.title.trim(),
        description: t.description || '',
        status: t.status || 'Not Started',
        priority: t.priority || 'Medium',
        dueDate: t.dueDate || null,
        createdAt: now,
        updatedAt: now,
      });
    }
    await upsertDailyLog({
      id: `log_${Date.now()}`,
      logDate,
      summary: draft.summary || paragraph.slice(0, 120),
      completedActivities: draft.completedActivities || [],
      pendingActivities: draft.pendingActivities || [],
      blockers: draft.blockers || [],
      nextDayPlans: draft.followUpActions || [],
      meetingUpdates: draft.meetingUpdates || [],
      importantDates: draft.importantDates || [],
      rawParagraph: paragraph,
      entryMode: 'ai',
      projectIds: draft.matchedProjectIds || [],
      createdAt: now,
      updatedAt: now,
    });
    router.back();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <TextInput
        value={logDate}
        onChangeText={setLogDate}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          { backgroundColor: colors.card, color: colors.text, borderColor: colors.border, borderWidth: 1 },
        ]}
      />
      <TextInput
        value={paragraph}
        onChangeText={setParagraph}
        multiline
        placeholder="Write your full day work paragraph across personal or professional projects..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.textarea,
          { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
        ]}
      />
      <Pressable
        style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
        onPress={askConsentAndAnalyze}
        disabled={loading}
      >
        <Text style={styles.btnText}>
          {loading ? 'Analyzing...' : 'Segregate into Review Cards'}
        </Text>
      </Pressable>

      {draft && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.title, { color: colors.text }]}>Review Before Saving</Text>
            <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>
              {draft.sourceMode === 'offline_parser' ? 'Offline Parser' : 'Gemini AI'}
            </Text>
          </View>

          <Text style={[styles.meta, { color: colors.textMuted }]}>Daily Summary</Text>
          <TextInput
            value={draft.summary}
            onChangeText={(text) => setDraft({ ...draft, summary: text })}
            multiline
            style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text }]}
          />

          {/* Matched Project Chips */}
          {projects.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.meta, { color: colors.textMuted }]}>Tagged Projects</Text>
              <View style={styles.wrapRow}>
                {projects.map((p) => {
                  const selected = (draft.matchedProjectIds || []).includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        const curr = draft.matchedProjectIds || [];
                        setDraft({
                          ...draft,
                          matchedProjectIds: selected
                            ? curr.filter((x) => x !== p.id)
                            : [...curr, p.id],
                        });
                      }}
                      style={[
                        styles.chip,
                        { backgroundColor: selected ? colors.accent : colors.inputBg },
                      ]}
                    >
                      <Text style={{ color: selected ? '#FFFFFF' : colors.textMuted, fontSize: 12 }}>
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* Unmatched project suggestions */}
          {(draft.unmatchedProjectMentions || []).length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.meta, { color: colors.warning }]}>
                Unmatched Project Mentions (Tap to Create Folder):
              </Text>
              <View style={styles.wrapRow}>
                {draft.unmatchedProjectMentions.map((mention, i) => (
                  <Pressable
                    key={`${mention}_${i}`}
                    onPress={() => void createProjectInline(mention)}
                    style={[styles.chip, { backgroundColor: 'rgba(245,158,11,0.16)' }]}
                  >
                    <Text style={{ color: colors.warning, fontSize: 12, fontWeight: '600' }}>
                      + Create &quot;{mention}&quot;
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Editable Tasks */}
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            Extracted Tasks ({(draft.tasks || []).length})
          </Text>
          {(draft.tasks || []).map((t, idx) => (
            <View key={idx} style={[styles.taskCard, { backgroundColor: colors.inputBg }]}>
              <TextInput
                value={t.title}
                onChangeText={(text) => {
                  const next = [...draft.tasks];
                  next[idx] = { ...t, title: text };
                  setDraft({ ...draft, tasks: next });
                }}
                style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text }]}
              />
              <View style={styles.wrapRow}>
                <Pressable
                  style={[styles.chip, { backgroundColor: 'rgba(124,92,255,0.16)' }]}
                  onPress={() => {
                    const next = [...draft.tasks];
                    const nextStatus =
                      STATUS_CYCLE[(STATUS_CYCLE.indexOf(t.status) + 1) % STATUS_CYCLE.length];
                    next[idx] = { ...t, status: nextStatus };
                    setDraft({ ...draft, tasks: next });
                  }}
                >
                  <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '600' }}>{t.status}</Text>
                </Pressable>
                <Pressable
                  style={[styles.chip, { backgroundColor: colors.cardAlt }]}
                  onPress={() => {
                    const next = [...draft.tasks];
                    const nextPri =
                      PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(t.priority) + 1) % PRIORITY_CYCLE.length];
                    next[idx] = { ...t, priority: nextPri };
                    setDraft({ ...draft, tasks: next });
                  }}
                >
                  <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{t.priority}</Text>
                </Pressable>
                <Pressable
                  style={{ marginLeft: 'auto', paddingHorizontal: 6, paddingVertical: 4 }}
                  onPress={() => {
                    const next = draft.tasks.filter((_, i) => i !== idx);
                    setDraft({ ...draft, tasks: next });
                  }}
                >
                  <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))}

          <Pressable
            style={[styles.saveBtn, { backgroundColor: colors.success }]}
            onPress={approveAndSave}
          >
            <Text style={styles.btnText}>Approve &amp; Save to SQLite</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  textarea: {
    minHeight: 130,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  primaryBtn: { borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtn: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  card: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  taskCard: { borderRadius: 12, padding: 10, gap: 8 },
  title: { fontSize: 16, fontWeight: '600' },
  input: { borderRadius: 10, padding: 11, fontSize: 14 },
  meta: { fontSize: 12, fontWeight: '600' },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
});
