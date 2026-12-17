import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  deleteProject,
  listAttachments,
  listDailyLogs,
  listNotes,
  listProjects,
  listTasks,
  upsertProject,
  upsertTask,
} from '../../src/db/database';
import {
  exportProjectCsvMobile,
  exportProjectPdfMobile,
  saveProjectAttachmentFromPicker,
} from '../../src/services/storage';
import { AttachmentRecord, DailyLog, Project, ProjectNote, Task } from '../../src/types/models';

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const [allP, t, l, n, a] = await Promise.all([
      listProjects(),
      listTasks(id),
      listDailyLogs(),
      listNotes(id),
      listAttachments(id),
    ]);
    setProject(allP.find((p) => p.id === id) || null);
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
      <View style={styles.container}>
        <Text style={styles.muted}>Loading project folder...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>{project.name}</Text>
        <Text style={styles.muted}>
          {project.category} · {project.status} · Started {project.startDate}
        </Text>
        <View style={styles.row}>
          <Pressable
            style={styles.smallBtn}
            onPress={async () => {
              await upsertProject({
                ...project,
                status: project.status === 'Archived' ? 'Active' : 'Archived',
                updatedAt: new Date().toISOString(),
              });
              await load();
            }}
          >
            <Text style={styles.btnText}>{project.status === 'Archived' ? 'Restore' : 'Archive'}</Text>
          </Pressable>
          <Pressable
            style={[styles.smallBtn, { backgroundColor: '#DC2626' }]}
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
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Tasks ({tasks.length})</Text>
        <View style={styles.row}>
          <TextInput
            value={newTaskTitle}
            onChangeText={setNewTaskTitle}
            placeholder="New task title..."
            placeholderTextColor="#64748B"
            style={styles.input}
          />
          <Pressable
            style={styles.addBtn}
            onPress={async () => {
              if (!newTaskTitle.trim()) return;
              const now = new Date().toISOString();
              await upsertTask({
                id: `task_${Date.now()}`,
                projectId: project.id,
                title: newTaskTitle.trim(),
                description: '',
                status: 'Not Started',
                priority: 'Medium',
                dueDate: null,
                createdAt: now,
                updatedAt: now,
              });
              setNewTaskTitle('');
              await load();
            }}
          >
            <Text style={styles.btnText}>Add</Text>
          </Pressable>
        </View>
        {tasks.map((t) => (
          <Text key={t.id} style={styles.item}>
            [{t.status}] {t.title} · {t.priority}
          </Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Attachments ({attachments.length})</Text>
        <Pressable
          style={styles.smallBtn}
          onPress={async () => {
            await saveProjectAttachmentFromPicker(project.id);
            await load();
          }}
        >
          <Text style={styles.btnText}>Attach Private File</Text>
        </Pressable>
        {attachments.map((a) => (
          <Text key={a.id} style={styles.item}>
            {a.name} ({a.sizeBytes} B)
          </Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Reports &amp; Notes ({notes.length} notes · {logs.length} logs)</Text>
        <View style={styles.row}>
          <Pressable style={styles.addBtn} onPress={() => exportProjectPdfMobile(project, tasks, logs)}>
            <Text style={styles.btnText}>Export PDF</Text>
          </Pressable>
          <Pressable style={styles.smallBtn} onPress={() => exportProjectCsvMobile(project, tasks, logs)}>
            <Text style={styles.btnText}>Export CSV</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 14 },
  card: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  title: { color: '#F2F4F8', fontSize: 20, fontWeight: '700' },
  sectionTitle: { color: '#F2F4F8', fontSize: 15, fontWeight: '600' },
  muted: { color: '#949DB2', fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, backgroundColor: '#0B0D12', color: '#F2F4F8', borderRadius: 10, padding: 10 },
  addBtn: { backgroundColor: '#7C5CFF', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  smallBtn: { backgroundColor: '#1E2433', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  btnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  item: { color: '#E2E8F0', fontSize: 13 },
});
