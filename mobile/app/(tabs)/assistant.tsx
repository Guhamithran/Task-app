import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listDailyLogs, listProjects, listTasks } from '../../src/db/database';

export default function AssistantScreen() {
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState('Ask about your local tasks, blockers, or daily logs.');

  const handleSearchLocal = async () => {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const [projects, tasks, logs] = await Promise.all([listProjects(), listTasks(), listDailyLogs()]);
    const matchingTasks = tasks.filter(
      (t) => t.title.toLowerCase().includes(q) || (q.includes('pending') && t.status !== 'Completed')
    );
    const matchingLogs = logs.filter(
      (l) => l.summary.toLowerCase().includes(q) || l.logDate.includes(q)
    );
    const matchingProjects = projects.filter((p) => p.name.toLowerCase().includes(q));

    setAnswer(
      [
        `Local SQLite Matches:`,
        `Projects (${matchingProjects.length}): ${matchingProjects.map((p) => p.name).join(', ') || 'None'}`,
        `Tasks (${matchingTasks.length}): ${matchingTasks.map((t) => `[${t.status}] ${t.title}`).join('; ') || 'None'}`,
        `Daily Logs (${matchingLogs.length}): ${matchingLogs.map((l) => `${l.logDate}: ${l.summary}`).join('\n') || 'None'}`,
      ].join('\n\n')
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Ask about pending tasks, blockers, or past work..."
        placeholderTextColor="#64748B"
        style={styles.input}
      />
      <Pressable style={styles.btn} onPress={handleSearchLocal}>
        <Text style={styles.btnText}>Search Local SQLite Records</Text>
      </Pressable>
      <View style={styles.card}>
        <Text style={styles.body}>{answer}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, gap: 12 },
  input: {
    backgroundColor: '#131620',
    color: '#F2F4F8',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  btn: { backgroundColor: '#7C5CFF', borderRadius: 12, padding: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600' },
  card: {
    backgroundColor: '#131620',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  body: { color: '#E2E8F0', fontSize: 14, lineHeight: 21 },
});
