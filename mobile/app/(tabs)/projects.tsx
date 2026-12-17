import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listProjects, upsertProject } from '../../src/db/database';
import { Project, ProjectCategory } from '../../src/types/models';

export default function ProjectsScreen() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Professional');

  const load = useCallback(async () => {
    setProjects(await listProjects());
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
      description: '',
      category,
      startDate: now.slice(0, 10),
      status: 'Active',
      accentColor: '#7C5CFF',
      createdAt: now,
      updatedAt: now,
    });
    setName('');
    await load();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.composer}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="New project folder name..."
          placeholderTextColor="#64748B"
          style={styles.input}
        />
        <View style={styles.row}>
          {(['Professional', 'Personal'] as ProjectCategory[]).map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setCategory(cat)}
              style={[styles.catBtn, category === cat && styles.catBtnActive]}
            >
              <Text style={styles.catText}>{cat}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.addBtn} onPress={handleCreate}>
            <Text style={styles.addBtnText}>Add Folder</Text>
          </Pressable>
        </View>
      </View>

      {projects.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => router.push(`/project/${p.id}`)}
          style={styles.folderCard}
        >
          <Text style={styles.folderTitle}>{p.name}</Text>
          <Text style={styles.folderMeta}>
            {p.category} · {p.status} · Started {p.startDate}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 12 },
  composer: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  input: {
    backgroundColor: '#0B0D12',
    color: '#F2F4F8',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
  },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  catBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0B0D12',
  },
  catBtnActive: { backgroundColor: '#3B82F6' },
  catText: { color: '#F2F4F8', fontSize: 12, fontWeight: '600' },
  addBtn: {
    marginLeft: 'auto',
    backgroundColor: '#7C5CFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  folderCard: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 4,
  },
  folderTitle: { color: '#F2F4F8', fontSize: 16, fontWeight: '600' },
  folderMeta: { color: '#949DB2', fontSize: 12 },
});
