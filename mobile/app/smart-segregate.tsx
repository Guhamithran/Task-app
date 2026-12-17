import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listProjects, upsertDailyLog, upsertTask } from '../src/db/database';
import { MobileSegregatedOutput, segregateParagraphOnDevice } from '../src/services/gemini';
import { Project } from '../src/types/models';

export default function SmartSegregateScreen() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [paragraph, setParagraph] = useState('');
  const [draft, setDraft] = useState<MobileSegregatedOutput | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void listProjects().then(setProjects);
  }, []);

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const output = await segregateParagraphOnDevice(paragraph, today, projects);
      setDraft(output);
    } catch (e) {
      Alert.alert('AI Error', e instanceof Error ? e.message : 'Unable to analyze paragraph.');
    } finally {
      setLoading(false);
    }
  };

  const askConsentAndAnalyze = () => {
    if (!paragraph.trim()) return;
    Alert.alert(
      'Consent Required',
      'Your paragraph and project names will be sent to Google Gemini for segregation. Records are never stored externally.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Approve & Analyze', onPress: () => void runAnalysis() },
      ]
    );
  };

  const approveAndSave = async () => {
    if (!draft) return;
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    for (const t of draft.tasks || []) {
      await upsertTask({
        id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        projectId: t.projectId || null,
        title: t.title,
        description: t.description || '',
        status: t.status || 'Not Started',
        priority: t.priority || 'Medium',
        dueDate: null,
        createdAt: now,
        updatedAt: now,
      });
    }
    await upsertDailyLog({
      id: `log_${Date.now()}`,
      logDate: today,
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TextInput
        value={paragraph}
        onChangeText={setParagraph}
        multiline
        placeholder="Write your full day work paragraph..."
        placeholderTextColor="#64748B"
        style={styles.textarea}
      />
      <Pressable style={styles.primaryBtn} onPress={askConsentAndAnalyze} disabled={loading}>
        <Text style={styles.btnText}>{loading ? 'Analyzing...' : 'Segregate into Review Cards'}</Text>
      </Pressable>

      {draft && (
        <View style={styles.card}>
          <Text style={styles.title}>Review Before Saving</Text>
          <TextInput
            value={draft.summary}
            onChangeText={(text) => setDraft({ ...draft, summary: text })}
            style={styles.input}
          />
          {(draft.tasks || []).map((t, idx) => (
            <View key={idx} style={styles.taskCard}>
              <TextInput
                value={t.title}
                onChangeText={(text) => {
                  const next = [...draft.tasks];
                  next[idx] = { ...t, title: text };
                  setDraft({ ...draft, tasks: next });
                }}
                style={styles.input}
              />
              <Text style={styles.meta}>
                {t.status} · {t.priority}
              </Text>
            </View>
          ))}
          <Pressable style={styles.saveBtn} onPress={approveAndSave}>
            <Text style={styles.btnText}>Approve &amp; Save to SQLite</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 14 },
  textarea: {
    minHeight: 130,
    backgroundColor: '#131620',
    color: '#F2F4F8',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    textAlignVertical: 'top',
  },
  primaryBtn: { backgroundColor: '#7C5CFF', borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtn: { backgroundColor: '#10B981', borderRadius: 12, padding: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  card: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  taskCard: { gap: 4 },
  title: { color: '#F2F4F8', fontSize: 16, fontWeight: '600' },
  input: { backgroundColor: '#0B0D12', color: '#F2F4F8', borderRadius: 10, padding: 10 },
  meta: { color: '#949DB2', fontSize: 12 },
});
