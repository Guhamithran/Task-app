import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  deleteNote,
  deleteProject,
  deleteTask,
  listAttachments,
  listDailyLogs,
  listNotes,
  listProjects,
  listTasks,
  upsertNote,
  upsertProject,
  upsertTask,
} from '../../src/db/database';
import {
  deleteProjectAttachment,
  exportProjectCsvMobile,
  exportProjectPdfMobile,
  formatBytes,
  saveProjectAttachmentFromPicker,
  shareLocalFile,
} from '../../src/services/storage';
import { useAppTheme } from '../../src/theme/ThemeContext';
import {
  AttachmentRecord,
  DailyLog,
  Project,
  ProjectCategory,
  ProjectNote,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
} from '../../src/types/models';

type DetailTab = 'overview' | 'logs' | 'tasks' | 'pending' | 'notes' | 'attachments' | 'reports';

const STATUS_CYCLE: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'Blocked'];
const PRIORITY_CYCLE: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useAppTheme();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState<ProjectCategory>('Professional');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('Active');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('Medium');
  const [newTaskDue, setNewTaskDue] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const [allP, t, l, n, a] = await Promise.all([
      listProjects(),
      listTasks(id),
      listDailyLogs(),
      listNotes(id),
      listAttachments(id),
    ]);
    const found = allP.find((p) => p.id === id) || null;
    setProject(found);
    if (found) {
      setEditName(found.name);
      setEditDesc(found.description);
      setEditCat(found.category);
      setEditStatus(found.status);
    }
    setTasks(t);
    setLogs(l.filter((log) => log.projectIds.includes(id)));
    setNotes(n);
    setAttachments(a);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!project) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, padding: 16 }]}>
        <Text style={{ color: colors.textMuted }}>Loading project folder...</Text>
      </View>
    );
  }

  const pendingTasks = tasks.filter((t) => t.status !== 'Completed');
  const completedTasks = tasks.filter((t) => t.status === 'Completed');

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* Project Header */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {editing ? (
          <View style={{ gap: 10 }}>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Project name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              value={editDesc}
              onChangeText={setEditDesc}
              placeholder="Description"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 60 }]}
            />
            <View style={styles.row}>
              {(['Professional', 'Personal'] as ProjectCategory[]).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setEditCat(c)}
                  style={[styles.chip, { backgroundColor: editCat === c ? colors.accent : colors.inputBg }]}
                >
                  <Text style={{ color: editCat === c ? '#FFFFFF' : colors.textMuted, fontSize: 12 }}>{c}</Text>
                </Pressable>
              ))}
              {(['Active', 'Completed', 'Archived'] as ProjectStatus[]).map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setEditStatus(s)}
                  style={[styles.chip, { backgroundColor: editStatus === s ? colors.secondary : colors.inputBg }]}
                >
                  <Text style={{ color: editStatus === s ? '#FFFFFF' : colors.textMuted, fontSize: 12 }}>{s}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.row}>
              <Pressable
                style={[styles.addBtn, { backgroundColor: colors.accent }]}
                onPress={async () => {
                  if (!editName.trim()) return;
                  await upsertProject({
                    ...project,
                    name: editName.trim(),
                    description: editDesc.trim(),
                    category: editCat,
                    status: editStatus,
                    updatedAt: new Date().toISOString(),
                  });
                  setEditing(false);
                  await load();
                }}
              >
                <Text style={styles.btnText}>Save Changes</Text>
              </Pressable>
              <Pressable
                style={[styles.smallBtn, { backgroundColor: colors.cardAlt }]}
                onPress={() => setEditing(false)}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{project.name}</Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              {project.category} · {project.status} · Started {project.startDate}
            </Text>
            {project.description ? (
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{project.description}</Text>
            ) : null}
            <View style={styles.row}>
              <Pressable
                style={[styles.smallBtn, { backgroundColor: colors.cardAlt }]}
                onPress={() => setEditing(true)}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Edit</Text>
              </Pressable>
              <Pressable
                style={[styles.smallBtn, { backgroundColor: colors.cardAlt }]}
                onPress={async () => {
                  await upsertProject({
                    ...project,
                    status: project.status === 'Archived' ? 'Active' : 'Archived',
                    updatedAt: new Date().toISOString(),
                  });
                  await load();
                }}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                  {project.status === 'Archived' ? 'Restore' : 'Archive'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.smallBtn, { backgroundColor: colors.danger }]}
                onPress={() =>
                  Alert.alert('Delete Project?', 'This permanently deletes this project folder.', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: async () => {
                        await deleteProject(project.id);
                        router.back();
                      },
                    },
                  ])
                }
              >
                <Text style={styles.btnText}>Delete</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>

      {/* 7 Sub-tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'logs', label: `Daily Logs (${logs.length})` },
            { id: 'tasks', label: `Tasks (${tasks.length})` },
            { id: 'pending', label: `Pending (${pendingTasks.length})` },
            { id: 'notes', label: `Notes (${notes.length})` },
            { id: 'attachments', label: `Attachments (${attachments.length})` },
            { id: 'reports', label: 'Reports' },
          ] as { id: DetailTab; label: string }[]
        ).map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? colors.accent : colors.card,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : colors.textMuted, fontSize: 12, fontWeight: '600' }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Folder Summary</Text>
          <View style={styles.statsRow}>
            <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Completed Tasks</Text>
              <Text style={{ color: colors.success, fontSize: 18, fontWeight: '700' }}>{completedTasks.length}</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Pending Tasks</Text>
              <Text style={{ color: colors.secondary, fontSize: 18, fontWeight: '700' }}>{pendingTasks.length}</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: colors.inputBg }]}>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Daily Logs</Text>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{logs.length}</Text>
            </View>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            Notes: {notes.length} · Attachments: {attachments.length}
          </Text>
        </View>
      )}

      {/* DAILY LOGS */}
      {tab === 'logs' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Project Daily Updates</Text>
          {logs.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>No daily logs tagged with this project yet.</Text>
          ) : (
            logs.map((l) => (
              <View key={l.id} style={[styles.itemBox, { backgroundColor: colors.inputBg }]}>
                <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>
                  {l.logDate} · {l.entryMode === 'ai' ? 'AI Segregated' : 'Manual'}
                </Text>
                <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }}>{l.summary}</Text>
                {l.blockers.length > 0 && (
                  <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>
                    Blockers: {l.blockers.join('; ')}
                  </Text>
                )}
              </View>
            ))
          )}
        </View>
      )}

      {/* TASKS */}
      {tab === 'tasks' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Tasks</Text>
          <TextInput
            value={newTaskTitle}
            onChangeText={setNewTaskTitle}
            placeholder="New task title..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
          />
          <View style={styles.row}>
            <TextInput
              value={newTaskDue}
              onChangeText={setNewTaskDue}
              placeholder="Due YYYY-MM-DD (optional)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { flex: 1, backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
            />
            <Pressable
              style={[styles.smallBtn, { backgroundColor: colors.cardAlt }]}
              onPress={() => {
                const idx = PRIORITY_CYCLE.indexOf(newTaskPriority);
                setNewTaskPriority(PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length]);
              }}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{newTaskPriority}</Text>
            </Pressable>
            <Pressable
              style={[styles.addBtn, { backgroundColor: colors.accent }]}
              onPress={async () => {
                if (!newTaskTitle.trim()) return;
                const now = new Date().toISOString();
                await upsertTask({
                  id: `task_${Date.now()}`,
                  projectId: project.id,
                  title: newTaskTitle.trim(),
                  description: '',
                  status: 'Not Started',
                  priority: newTaskPriority,
                  dueDate: newTaskDue.trim() || null,
                  createdAt: now,
                  updatedAt: now,
                });
                setNewTaskTitle('');
                setNewTaskDue('');
                await load();
              }}
            >
              <Text style={styles.btnText}>Add</Text>
            </Pressable>
          </View>

          {tasks.map((t) => (
            <View key={t.id} style={[styles.itemBox, { backgroundColor: colors.inputBg }]}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{t.title}</Text>
              <View style={[styles.row, { marginTop: 6, flexWrap: 'wrap' }]}>
                <Pressable
                  style={[styles.miniPill, { backgroundColor: 'rgba(124,92,255,0.16)' }]}
                  onPress={async () => {
                    const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(t.status) + 1) % STATUS_CYCLE.length];
                    await upsertTask({ ...t, status: next, updatedAt: new Date().toISOString() });
                    await load();
                  }}
                >
                  <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '600' }}>{t.status}</Text>
                </Pressable>
                <Pressable
                  style={[styles.miniPill, { backgroundColor: colors.cardAlt }]}
                  onPress={async () => {
                    const next = PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(t.priority) + 1) % PRIORITY_CYCLE.length];
                    await upsertTask({ ...t, priority: next, updatedAt: new Date().toISOString() });
                    await load();
                  }}
                >
                  <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{t.priority}</Text>
                </Pressable>
                {t.dueDate ? (
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>Due {t.dueDate}</Text>
                ) : null}
                <Pressable
                  style={{ marginLeft: 'auto' }}
                  onPress={async () => {
                    await deleteTask(t.id);
                    await load();
                  }}
                >
                  <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* PENDING */}
      {tab === 'pending' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Pending Activities &amp; Open Tasks</Text>
          {pendingTasks.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>No pending tasks in this project.</Text>
          ) : (
            pendingTasks.map((t) => (
              <Pressable
                key={t.id}
                onPress={async () => {
                  await upsertTask({ ...t, status: 'Completed', updatedAt: new Date().toISOString() });
                  await load();
                }}
                style={[styles.itemBox, { backgroundColor: colors.inputBg }]}
              >
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{t.title}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  [{t.status}] {t.priority} · Tap to mark Completed
                </Text>
              </Pressable>
            ))
          )}
        </View>
      )}

      {/* NOTES */}
      {tab === 'notes' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Project Notes</Text>
          <TextInput
            value={noteTitle}
            onChangeText={setNoteTitle}
            placeholder="Note title..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={noteContent}
            onChangeText={setNoteContent}
            placeholder="Write project notes..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 80 }]}
          />
          <Pressable
            style={[styles.addBtn, { backgroundColor: colors.accent, alignItems: 'center' }]}
            onPress={async () => {
              if (!noteTitle.trim() && !noteContent.trim()) return;
              const now = new Date().toISOString();
              await upsertNote({
                id: `note_${Date.now()}`,
                projectId: project.id,
                title: noteTitle.trim() || 'Untitled Note',
                content: noteContent.trim(),
                createdAt: now,
                updatedAt: now,
              });
              setNoteTitle('');
              setNoteContent('');
              await load();
            }}
          >
            <Text style={styles.btnText}>Save Note</Text>
          </Pressable>
          {notes.map((n) => (
            <View key={n.id} style={[styles.itemBox, { backgroundColor: colors.inputBg }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{n.title}</Text>
                <Pressable
                  onPress={async () => {
                    await deleteNote(n.id);
                    await load();
                  }}
                >
                  <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>Delete</Text>
                </Pressable>
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>{n.content}</Text>
            </View>
          ))}
        </View>
      )}

      {/* ATTACHMENTS */}
      {tab === 'attachments' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Private Local Attachments</Text>
          <Pressable
            style={[styles.addBtn, { backgroundColor: colors.accent, alignItems: 'center' }]}
            onPress={async () => {
              await saveProjectAttachmentFromPicker(project.id);
              await load();
            }}
          >
            <Text style={styles.btnText}>Attach File to Device Storage</Text>
          </Pressable>
          {attachments.map((a) => (
            <View key={a.id} style={[styles.itemBox, { backgroundColor: colors.inputBg }]}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{a.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>{formatBytes(a.sizeBytes)}</Text>
              <View style={[styles.row, { marginTop: 6 }]}>
                <Pressable
                  style={[styles.miniPill, { backgroundColor: colors.cardAlt }]}
                  onPress={() => void shareLocalFile(a.localUri)}
                >
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>Open / Share</Text>
                </Pressable>
                <Pressable
                  style={[styles.miniPill, { backgroundColor: 'rgba(239,68,68,0.14)' }]}
                  onPress={async () => {
                    await deleteProjectAttachment(a.id, a.localUri);
                    await load();
                  }}
                >
                  <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* REPORTS */}
      {tab === 'reports' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Export Project Report</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            Generate a formatted PDF report or CSV spreadsheet of tasks and daily logs for {project.name}.
          </Text>
          <View style={styles.row}>
            <Pressable
              style={[styles.addBtn, { flex: 1, backgroundColor: colors.accent, alignItems: 'center' }]}
              onPress={() => void exportProjectPdfMobile(project, tasks, logs)}
            >
              <Text style={styles.btnText}>Export PDF</Text>
            </Pressable>
            <Pressable
              style={[styles.smallBtn, { flex: 1, backgroundColor: colors.cardAlt, alignItems: 'center' }]}
              onPress={() => void exportProjectCsvMobile(project, tasks, logs)}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Export CSV</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  muted: { fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  tabsRow: { gap: 8 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 12, padding: 10, gap: 4 },
  input: { borderRadius: 10, padding: 11, borderWidth: 1, fontSize: 14 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  miniPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  addBtn: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10 },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10 },
  btnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  itemBox: { borderRadius: 12, padding: 12, gap: 2 },
});
