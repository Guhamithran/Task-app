import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listDailyLogs, upsertDailyLog } from '../../src/db/database';
import { DailyLog } from '../../src/types/models';

export default function DailyTrackerScreen() {
  const router = useRouter();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState('');

  const load = useCallback(async () => {
    setLogs(await listDailyLogs());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable style={styles.smartBtn} onPress={() => router.push('/smart-segregate')}>
        <Text style={styles.btnText}>Open Smart AI Paragraph Segregation</Text>
      </Pressable>

      <View style={styles.card}>
        <Text style={styles.title}>Manual Daily Update</Text>
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor="#64748B"
          style={styles.input}
        />
        <TextInput
          value={summary}
          onChangeText={setSummary}
          multiline
          placeholder="Summary of today's work..."
          placeholderTextColor="#64748B"
          style={[styles.input, { minHeight: 80 }]}
        />
        <Pressable
          style={styles.saveBtn}
          onPress={async () => {
            if (!summary.trim()) return;
            const now = new Date().toISOString();
            await upsertDailyLog({
              id: `log_${Date.now()}`,
              logDate: date,
              summary: summary.trim(),
              completedActivities: [],
              pendingActivities: [],
              blockers: [],
              nextDayPlans: [],
              meetingUpdates: [],
              importantDates: [],
              rawParagraph: '',
              entryMode: 'manual',
              projectIds: [],
              createdAt: now,
              updatedAt: now,
            });
            setSummary('');
            await load();
          }}
        >
          <Text style={styles.btnText}>Save Manual Log</Text>
        </Pressable>
      </View>

      {logs.map((l) => (
        <View key={l.id} style={styles.card}>
          <Text style={styles.meta}>
            {l.logDate} · {l.entryMode === 'ai' ? 'AI Segregated' : 'Manual'}
          </Text>
          <Text style={styles.body}>{l.summary}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 14 },
  smartBtn: {
    backgroundColor: '#7C5CFF',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  saveBtn: {
    backgroundColor: '#3B82F6',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  card: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  title: { color: '#F2F4F8', fontSize: 16, fontWeight: '600' },
  input: { backgroundColor: '#0B0D12', color: '#F2F4F8', borderRadius: 10, padding: 12, fontSize: 14 },
  meta: { color: '#949DB2', fontSize: 12 },
  body: { color: '#E2E8F0', fontSize: 14 },
});
