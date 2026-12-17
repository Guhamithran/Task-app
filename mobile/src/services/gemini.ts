import { Project } from '../types/models';
import { getStoredGeminiApiKey } from './secureStore';

export interface MobileSegregatedOutput {
  summary: string;
  matchedProjectIds: string[];
  unmatchedProjectMentions: string[];
  completedActivities: string[];
  pendingActivities: string[];
  blockers: string[];
  followUpActions: string[];
  meetingUpdates: string[];
  importantDates: string[];
  tasks: {
    title: string;
    description: string;
    status: 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';
    priority: 'Low' | 'Medium' | 'High' | 'Urgent';
    projectId: string;
    suggestedProjectName: string;
  }[];
}

const DEFAULT_APP_URL = process.env.EXPO_PUBLIC_APP_URL || '';

export async function segregateParagraphOnDevice(
  paragraph: string,
  logDate: string,
  projects: Project[]
): Promise<MobileSegregatedOutput> {
  const apiKey = await getStoredGeminiApiKey();

  // If no per-device key is set in SecureStore but an app backend URL is configured, route via /api/ai/segregate
  if (!apiKey && DEFAULT_APP_URL) {
    const res = await fetch(`${DEFAULT_APP_URL.replace(/\/$/, '')}/api/ai/segregate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paragraph,
        logDate,
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          description: p.description,
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`AI backend request failed (${res.status})`);
    }
    return (await res.json()) as MobileSegregatedOutput;
  }

  if (!apiKey) {
    throw new Error('No Gemini API key configured in SecureStore. Add one in Settings or use Offline mode.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'Analyze the work paragraph strictly against Existing Projects. Never invent project names, dates, or tasks. Return strict JSON matching the requested fields.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Date: ${logDate}\nProjects: ${JSON.stringify(
                  projects.map((p) => ({ id: p.id, name: p.name, category: p.category }))
                )}\nParagraph: ${paragraph}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini request failed (${response.status})`);
  }

  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(text) as MobileSegregatedOutput;
}
