import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listProjects, listTasks, upsertProject } from '../../src/db/database';
import { useAppTheme } from '../../src/theme/ThemeContext';
import { Project, ProjectCategory, Task } from '../../src/types/models';

const ACCENT_OPTIONS = ['#7C5CFF', '#3B82F6', '#10B981', '#F59E0B', '#EC4899'];
type FilterMode = 'All' | 'Professional' | 'Personal' | 'Active' | 'Completed' | 'Archived';

export default function ProjectsScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('All');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Professional');
  const [accentColor, setAccentColor] = useState('#7C5CFF');

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([listProjects(), listTasks()]);
    setProjects(p);
    setTasks(t);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const handleCreate = async () => {
    if (!name.trim()) return;
    const now = new Date().toISOString();
    await upsertProject({
      id: `proj_${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      category,
      startDate: now.slice(0, 10),
      status: 'Active',
      accentColor,
      createdAt: now,
      updatedAt: now,
    });
    setName('');
    setDescription('');
    setShowCreate(false);
    await load();
  };

  const filtered = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filter === 'Professional' || filter === 'Personal') return p.category === filter;
    if (filter === 'Active' || filter === 'Completed' || filter === 'Archived') {
      return p.status === filter;
    }
    return p.status !== 'Archived';
  });

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.rowBetween}>
        <Text style={[styles.heading, { color: colors.text }]}>Projects</Text>
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          onPress={() => setShowCreate((v) => !v)}
        >
          <Text style={styles.primaryBtnText}>{showCreate ? 'Close' : '+ New Folder'}</Text>
        </Pressable>
      </View>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search projects..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.searchInput,
          { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
        ]}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(['All', 'Professional', 'Personal', 'Active', 'Completed', 'Archived'] as FilterMode[]).map(
          (f) => {
            const active = filter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.accent : colors.card,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.textMuted, fontSize: 12, fontWeight: '600' }}>
                  {f}
                </Text>
              </Pressable>
            );
          }
        )}
      </ScrollView>

      {showCreate && (
        <View style={[styles.composer, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Create Project Folder</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Project folder name..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border },
            ]}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Optional description or scope..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 68 },
            ]}
          />
          <View style={styles.row}>
            {(['Professional', 'Personal'] as ProjectCategory[]).map((cat) => (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.catBtn,
                  {
                    backgroundColor: category === cat ? colors.secondary : colors.inputBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: category === cat ? '#FFFFFF' : colors.textMuted, fontSize: 12, fontWeight: '600' }}>
                  {cat}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>Accent:</Text>
            {ACCENT_OPTIONS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setAccentColor(c)}
                style={[
                  styles.colorDot,
                  { backgroundColor: c },
                  accentColor === c && { borderWidth: 2, borderColor: colors.text },
                ]}
              />
            ))}
          </View>
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            onPress={handleCreate}
          >
            <Text style={styles.primaryBtnText}>Create Project Folder</Text>
          </Pressable>
        </View>
      )}

      {filtered.length === 0 ? (
        <View style={[styles.folderCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            No matching project folders. Tap &quot;+ New Folder&quot; to create one.
          </Text>
        </View>
      ) : (
        filtered.map((p) => {
          const projTasks = tasks.filter((t) => t.projectId === p.id);
          const open = projTasks.filter((t) => t.status !== 'Completed').length;
          return (
            <Pressable
              key={p.id}
              onPress={() => router.push(`/project/${p.id}`)}
              style={[styles.folderCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.row, { flex: 1 }]}>
                  <View style={[styles.colorBar, { backgroundColor: p.accentColor || colors.accent }]} />
                  <Text style={[styles.folderTitle, { color: colors.text }]}>{p.name}</Text>
                </View>
                <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>{p.status}</Text>
              </View>
              {p.description ? (
                <Text style={{ color: colors.textSecondary, fontSize: 13 }} numberOfLines={2}>
                  {p.description}
                </Text>
              ) : null}
              <Text style={[styles.folderMeta, { color: colors.textMuted }]}>
                {p.category} · Started {p.startDate} · {projTasks.length} tasks ({open} pending)
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  heading: { fontSize: 22, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    fontSize: 14,
  },
  filterRow: { gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  composer: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
  },
  input: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    fontSize: 14,
  },
  catBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  colorDot: { width: 24, height: 24, borderRadius: 99 },
  primaryBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  folderCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 6,
  },
  colorBar: { width: 4, height: 18, borderRadius: 99 },
  folderTitle: { fontSize: 16, fontWeight: '600' },
  folderMeta: { fontSize: 12 },
});
