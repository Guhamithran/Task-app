import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { listDailyLogs, listProjects, listTasks } from '../../src/db/database';
import { DailyLog, Project, Task } from '../../src/types/models';

export default function DashboardScreen() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [p, t, l] = await Promise.all([listProjects(), listTasks(), listDailyLogs()]);
        setProjects(p);
        setTasks(t);
        setLogs(l);
      })();
    }, [])
  );

  const activeCount = projects.filter((p) => p.status === 'Active').length;
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const pendingCount = tasks.filter((t) => t.status !== 'Completed').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayLogs = logs.filter((l) => l.logDate === todayIso);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.date}>{new Date().toDateString()}</Text>
      <Text style={styles.heading}>TrackFlow AI</Text>

      <View style={styles.kpiGrid}>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Total Projects</Text>
          <Text style={styles.cardValue}>{projects.length}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Active</Text>
          <Text style={[styles.cardValue, { color: '#7C5CFF' }]}>{activeCount}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Completed</Text>
          <Text style={[styles.cardValue, { color: '#10B981' }]}>{completedCount}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Pending</Text>
          <Text style={[styles.cardValue, { color: '#3B82F6' }]}>{pendingCount}</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable style={styles.primaryBtn} onPress={() => router.push('/smart-segregate')}>
          <Text style={styles.primaryBtnText}>Smart AI Paragraph</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => router.push('/(tabs)/tracker')}>
          <Text style={styles.secondaryBtnText}>Daily Update</Text>
        </Pressable>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Today&apos;s Work Summary</Text>
        {todayLogs.length === 0 ? (
          <Text style={styles.muted}>No updates recorded for {todayIso} yet.</Text>
        ) : (
          todayLogs.map((l) => (
            <Text key={l.id} style={styles.body}>
              • {l.summary}
            </Text>
          ))
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Upcoming Pending Tasks</Text>
        {tasks
          .filter((t) => t.status !== 'Completed')
          .slice(0, 5)
          .map((t) => (
            <Text key={t.id} style={styles.body}>
              [{t.priority}] {t.title}
            </Text>
          ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 16 },
  date: { color: '#949DB2', fontSize: 12 },
  heading: { color: '#F2F4F8', fontSize: 24, fontWeight: '700' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    width: '48%',
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  cardLabel: { color: '#949DB2', fontSize: 12 },
  cardValue: { color: '#F2F4F8', fontSize: 22, fontWeight: '700', marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#7C5CFF',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#131620',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  secondaryBtnText: { color: '#F2F4F8', fontWeight: '600', fontSize: 14 },
  panel: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 8,
  },
  panelTitle: { color: '#F2F4F8', fontSize: 16, fontWeight: '600' },
  muted: { color: '#949DB2', fontSize: 13 },
  body: { color: '#E2E8F0', fontSize: 14, lineHeight: 20 },
});
