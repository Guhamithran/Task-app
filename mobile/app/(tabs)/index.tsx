import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getSettings, listDailyLogs, listProjects, listTasks, upsertTask } from '../../src/db/database';
import { useAppTheme } from '../../src/theme/ThemeContext';
import { AppSettings, DailyLog, Project, Task } from '../../src/types/models';

export default function DashboardScreen() {
  const router = useRouter();
  const { colors, setThemeMode } = useAppTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const load = useCallback(async () => {
    const [p, t, l, s] = await Promise.all([listProjects(), listTasks(), listDailyLogs(), getSettings()]);
    setProjects(p);
    setTasks(t);
    setLogs(l);
    setSettings(s);
    setThemeMode(s.theme === 'light' ? 'light' : 'dark');
  }, [setThemeMode]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const activeProjects = projects.filter((p) => p.status === 'Active');
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const openTasks = tasks.filter((t) => t.status !== 'Completed');
  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayLogs = logs.filter((l) => l.logDate === todayIso);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const toggleComplete = async (task: Task) => {
    await upsertTask({
      ...task,
      status: task.status === 'Completed' ? 'In Progress' : 'Completed',
      updatedAt: new Date().toISOString(),
    });
    await load();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <View>
        <Text style={[styles.date, { color: colors.textMuted }]}>{new Date().toDateString()}</Text>
        <Text style={[styles.heading, { color: colors.text }]}>
          {settings?.profileName ? `Welcome, ${settings.profileName}` : 'TrackFlow AI'}
        </Text>
        {settings?.profileRole ? (
          <Text style={[styles.meta, { color: colors.textMuted }]}>{settings.profileRole}</Text>
        ) : null}
      </View>

      <View style={styles.kpiGrid}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>Total Projects</Text>
          <Text style={[styles.cardValue, { color: colors.text }]}>{projects.length}</Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>Active Folders</Text>
          <Text style={[styles.cardValue, { color: colors.accent }]}>{activeProjects.length}</Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>Completed Tasks</Text>
          <Text style={[styles.cardValue, { color: colors.success }]}>{completedCount}</Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
            Pending {blockedCount > 0 ? `(${blockedCount} blocked)` : ''}
          </Text>
          <Text style={[styles.cardValue, { color: colors.secondary }]}>{openTasks.length}</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          onPress={() => router.push('/smart-segregate')}
        >
          <Text style={styles.primaryBtnText}>Smart AI Paragraph</Text>
        </Pressable>
        <Pressable
          style={[styles.secondaryBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => router.push('/(tabs)/tracker')}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Daily Update</Text>
        </Pressable>
      </View>

      {/* Today's Work Summary */}
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Today&apos;s Work Summary</Text>
          <Pressable onPress={() => router.push('/(tabs)/tracker')}>
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>Open Tracker</Text>
          </Pressable>
        </View>
        {todayLogs.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            No updates recorded for {todayIso} yet.
          </Text>
        ) : (
          todayLogs.map((l) => (
            <View key={l.id} style={[styles.subBox, { backgroundColor: colors.inputBg }]}>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{l.summary}</Text>
              {l.blockers.length > 0 && (
                <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>
                  Blockers: {l.blockers.join('; ')}
                </Text>
              )}
            </View>
          ))
        )}
      </View>

      {/* Pending & Blocked Tasks */}
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Pending &amp; Active Tasks</Text>
        {openTasks.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            No pending tasks. Add tasks inside a project or via Smart AI Paragraph.
          </Text>
        ) : (
          openTasks.slice(0, 6).map((t) => {
            const proj = t.projectId ? projectMap.get(t.projectId) : null;
            return (
              <Pressable
                key={t.id}
                onPress={() => void toggleComplete(t)}
                style={[styles.taskRow, { backgroundColor: colors.inputBg }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.body, { color: colors.text, fontWeight: '600' }]}>{t.title}</Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>
                    {t.status} · {t.priority}
                    {proj ? ` · ${proj.name}` : ''}
                    {t.dueDate ? ` · Due ${t.dueDate}` : ''}
                  </Text>
                </View>
                <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>Mark Done</Text>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Active Projects Quick Access */}
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Active Project Folders</Text>
          <Pressable onPress={() => router.push('/(tabs)/projects')}>
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>All Projects</Text>
          </Pressable>
        </View>
        {activeProjects.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            No active projects yet. Create a folder in Projects or import a JSON backup in Settings.
          </Text>
        ) : (
          activeProjects.slice(0, 4).map((p) => (
            <Pressable
              key={p.id}
              onPress={() => router.push(`/project/${p.id}`)}
              style={[styles.taskRow, { backgroundColor: colors.inputBg }]}
            >
              <View style={[styles.dot, { backgroundColor: p.accentColor || colors.accent }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.body, { color: colors.text, fontWeight: '600' }]}>{p.name}</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {p.category} · Started {p.startDate}
                </Text>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Open →</Text>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  date: { fontSize: 12 },
  heading: { fontSize: 24, fontWeight: '700', marginTop: 2 },
  meta: { fontSize: 12, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    width: '48%',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  cardLabel: { fontSize: 12 },
  cardValue: { fontSize: 22, fontWeight: '700', marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  secondaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  secondaryBtnText: { fontWeight: '600', fontSize: 14 },
  panel: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelTitle: { fontSize: 16, fontWeight: '600' },
  muted: { fontSize: 13 },
  body: { fontSize: 14, lineHeight: 20 },
  subBox: { borderRadius: 12, padding: 12 },
  taskRow: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: { width: 10, height: 10, borderRadius: 99 },
});
