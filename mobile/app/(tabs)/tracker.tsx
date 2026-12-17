import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { deleteDailyLog, listDailyLogs, listProjects, upsertDailyLog } from '../../src/db/database';
import { useAppTheme } from '../../src/theme/ThemeContext';
import { DailyLog, Project } from '../../src/types/models';

type CalendarViewMode = 'daily' | 'weekly' | 'monthly';

function getMonthDays(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = first.getDay();
  const total = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= total; d++) {
    cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

function getWeekDates(anchorIso: string): string[] {
  const dt = new Date(`${anchorIso}T12:00:00`);
  const day = dt.getDay();
  const start = new Date(dt);
  start.setDate(dt.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

export default function DailyTrackerScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('daily');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [showComposer, setShowComposer] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [completedText, setCompletedText] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [blockersText, setBlockersText] = useState('');
  const [nextPlansText, setNextPlansText] = useState('');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    const [l, p] = await Promise.all([listDailyLogs(), listProjects()]);
    setLogs(l);
    setProjects(p.filter((proj) => proj.status !== 'Archived'));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const logDatesSet = useMemo(() => new Set(logs.map((l) => l.logDate)), [logs]);

  const monthKey = selectedDate.slice(0, 7);
  const monthCells = useMemo(() => getMonthDays(monthKey), [monthKey]);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const filteredLogs = useMemo(() => {
    if (viewMode === 'daily') return logs.filter((l) => l.logDate === selectedDate);
    if (viewMode === 'weekly') {
      const wSet = new Set(weekDates);
      return logs.filter((l) => wSet.has(l.logDate));
    }
    return logs.filter((l) => l.logDate.startsWith(monthKey));
  }, [logs, viewMode, selectedDate, weekDates, monthKey]);

  const resetForm = () => {
    setEditingId(null);
    setSummary('');
    setCompletedText('');
    setPendingText('');
    setBlockersText('');
    setNextPlansText('');
    setSelectedProjectIds([]);
    setShowComposer(false);
  };

  const splitLines = (v: string) =>
    v
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = async () => {
    if (!summary.trim()) return;
    const now = new Date().toISOString();
    const existing = editingId ? logs.find((l) => l.id === editingId) : null;
    await upsertDailyLog({
      id: editingId || `log_${Date.now()}`,
      logDate: selectedDate,
      summary: summary.trim(),
      completedActivities: splitLines(completedText),
      pendingActivities: splitLines(pendingText),
      blockers: splitLines(blockersText),
      nextDayPlans: splitLines(nextPlansText),
      meetingUpdates: existing?.meetingUpdates || [],
      importantDates: existing?.importantDates || [],
      rawParagraph: existing?.rawParagraph || '',
      entryMode: existing?.entryMode || 'manual',
      projectIds: selectedProjectIds,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    resetForm();
    await load();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <Pressable
        style={[styles.smartBtn, { backgroundColor: colors.accent }]}
        onPress={() => router.push('/smart-segregate')}
      >
        <Text style={styles.btnText}>Smart AI Paragraph Segregation</Text>
      </Pressable>

      {/* Calendar View Switcher */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          {(['daily', 'weekly', 'monthly'] as CalendarViewMode[]).map((m) => {
            const active = viewMode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setViewMode(m)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: active ? colors.accent : colors.inputBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.textMuted, fontSize: 12, fontWeight: '600' }}>
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.row}>
          <TextInput
            value={selectedDate}
            onChangeText={setSelectedDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { flex: 1, backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border },
            ]}
          />
          <Pressable
            style={[styles.secondaryBtn, { backgroundColor: colors.cardAlt }]}
            onPress={() => setSelectedDate(new Date().toISOString().slice(0, 10))}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Today</Text>
          </Pressable>
        </View>

        {viewMode === 'weekly' && (
          <View style={styles.weekRow}>
            {weekDates.map((d) => {
              const active = d === selectedDate;
              const hasLog = logDatesSet.has(d);
              return (
                <Pressable
                  key={d}
                  onPress={() => setSelectedDate(d)}
                  style={[
                    styles.dayChip,
                    { backgroundColor: active ? colors.accent : colors.inputBg },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                    {d.slice(8)}
                  </Text>
                  {hasLog && (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: active ? '#FFFFFF' : colors.accent },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        {viewMode === 'monthly' && (
          <View style={styles.monthGrid}>
            {monthCells.map((cell, idx) =>
              cell ? (
                <Pressable
                  key={cell}
                  onPress={() => setSelectedDate(cell)}
                  style={[
                    styles.monthCell,
                    { backgroundColor: cell === selectedDate ? colors.accent : colors.inputBg },
                  ]}
                >
                  <Text
                    style={{
                      color: cell === selectedDate ? '#FFFFFF' : colors.text,
                      fontSize: 11,
                      fontWeight: '600',
                    }}
                  >
                    {Number(cell.slice(8))}
                  </Text>
                  {logDatesSet.has(cell) && (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: cell === selectedDate ? '#FFFFFF' : colors.accent },
                      ]}
                    />
                  )}
                </Pressable>
              ) : (
                <View key={`empty_${idx}`} style={styles.monthCell} />
              )
            )}
          </View>
        )}
      </View>

      {/* Manual Composer Toggle / Form */}
      <Pressable
        style={[styles.secondaryBtn, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}
        onPress={() => {
          if (showComposer) {
            resetForm();
          } else {
            setShowComposer(true);
          }
        }}
      >
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
          {showComposer ? 'Close Manual Form' : `+ Add Manual Daily Update (${selectedDate})`}
        </Text>
      </Pressable>

      {showComposer && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>
            {editingId ? 'Edit Daily Update' : 'Manual Daily Update'}
          </Text>
          {projects.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Tag Projects:</Text>
              <View style={styles.chipsWrap}>
                {projects.map((p) => {
                  const selected = selectedProjectIds.includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() =>
                        setSelectedProjectIds((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                      style={[
                        styles.tagChip,
                        {
                          backgroundColor: selected ? colors.accent : colors.inputBg,
                          borderColor: colors.border,
                        },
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
          <TextInput
            value={summary}
            onChangeText={setSummary}
            multiline
            placeholder="Summary of today's work..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 72 },
            ]}
          />
          <TextInput
            value={completedText}
            onChangeText={setCompletedText}
            multiline
            placeholder="Completed activities (one per line)..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 56 },
            ]}
          />
          <TextInput
            value={pendingText}
            onChangeText={setPendingText}
            multiline
            placeholder="Pending activities (one per line)..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 56 },
            ]}
          />
          <TextInput
            value={blockersText}
            onChangeText={setBlockersText}
            multiline
            placeholder="Blockers / issues (one per line)..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 56 },
            ]}
          />
          <TextInput
            value={nextPlansText}
            onChangeText={setNextPlansText}
            multiline
            placeholder="Next-day plans (one per line)..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 56 },
            ]}
          />
          <Pressable
            style={[styles.saveBtn, { backgroundColor: colors.secondary }]}
            onPress={handleSave}
          >
            <Text style={styles.btnText}>{editingId ? 'Save Changes' : 'Save Daily Log'}</Text>
          </Pressable>
        </View>
      )}

      {/* Logs List */}
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>
        {filteredLogs.length} update{filteredLogs.length === 1 ? '' : 's'} shown ({viewMode})
      </Text>

      {filteredLogs.length === 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            No updates recorded for this {viewMode} period.
          </Text>
        </View>
      ) : (
        filteredLogs.map((l) => (
          <View key={l.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.meta, { color: colors.accent }]}>
                {l.logDate} · {l.entryMode === 'ai' ? 'AI Segregated' : 'Manual'}
              </Text>
              <View style={styles.row}>
                <Pressable
                  onPress={() => {
                    setEditingId(l.id);
                    setSelectedDate(l.logDate);
                    setSummary(l.summary);
                    setCompletedText(l.completedActivities.join('\n'));
                    setPendingText(l.pendingActivities.join('\n'));
                    setBlockersText(l.blockers.join('\n'));
                    setNextPlansText(l.nextDayPlans.join('\n'));
                    setSelectedProjectIds(l.projectIds);
                    setShowComposer(true);
                  }}
                >
                  <Text style={{ color: colors.secondary, fontSize: 12, fontWeight: '600' }}>Edit</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete Daily Log?', 'Remove this entry from SQLite?', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                          await deleteDailyLog(l.id);
                          await load();
                        },
                      },
                    ])
                  }
                >
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Delete</Text>
                </Pressable>
              </View>
            </View>
            <Text style={[styles.body, { color: colors.text }]}>{l.summary}</Text>
            {l.projectIds.length > 0 && (
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                Projects: {l.projectIds.map((pid) => projectMap.get(pid) || 'Project').join(', ')}
              </Text>
            )}
            {l.completedActivities.length > 0 && (
              <Text style={{ color: colors.success, fontSize: 12 }}>
                Completed: {l.completedActivities.join(' · ')}
              </Text>
            )}
            {l.pendingActivities.length > 0 && (
              <Text style={{ color: colors.warning, fontSize: 12 }}>
                Pending: {l.pendingActivities.join(' · ')}
              </Text>
            )}
            {l.blockers.length > 0 && (
              <Text style={{ color: colors.danger, fontSize: 12 }}>
                Blockers: {l.blockers.join(' · ')}
              </Text>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  smartBtn: { borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtn: { borderRadius: 10, padding: 13, alignItems: 'center' },
  secondaryBtn: { borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  card: { borderRadius: 16, padding: 14, borderWidth: 1, gap: 10 },
  title: { fontSize: 16, fontWeight: '600' },
  input: { borderRadius: 10, padding: 11, borderWidth: 1, fontSize: 14 },
  meta: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  modePill: { flex: 1, paddingVertical: 9, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  weekRow: { flexDirection: 'row', gap: 6 },
  dayChip: { flex: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center', gap: 3 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  monthCell: {
    width: '13.2%',
    aspectRatio: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dot: { width: 5, height: 5, borderRadius: 99 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
});
