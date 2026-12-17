import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const ai = getGeminiClient();
    res.json({ ok: true, aiConfigured: Boolean(ai) });
  });

  app.post('/api/ai/segregate', async (req, res) => {
    try {
      const { paragraph, logDate, projects } = req.body || {};
      if (typeof paragraph !== 'string' || paragraph.trim().length < 5) {
        return res.status(400).json({ error: 'Please enter a work paragraph to analyze.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini AI service is not configured in this environment. Switch to Offline Local Parser or configure GEMINI_API_KEY in Settings > Secrets.',
        });
      }

      const projectList = Array.isArray(projects) ? projects : [];
      const prompt = [
        `Entry Date: ${typeof logDate === 'string' ? logDate : 'Unknown'}`,
        `Existing User Projects (JSON): ${JSON.stringify(projectList)}`,
        `User Work Paragraph:\n"""\n${paragraph.trim()}\n"""`,
      ].join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: [
          'You are TrackFlow AI, a strict local-first work log parser.',
          'Analyze ONLY the user work paragraph and match against the Existing User Projects list.',
          'CRITICAL RULES:',
          '1. NEVER invent project names, dates, activities, or task statuses that are not explicitly supported by the paragraph.',
          '2. Only set projectId to an id from Existing User Projects if you are confident it matches. Otherwise set projectId to "" and put the inferred topic/project name in suggestedProjectName and unmatchedProjectMentions.',
          '3. Separate clearly into: summary, completedActivities, pendingActivities, blockers, followUpActions, meetingUpdates, importantDates, and individual tasks.',
          '4. Task status must be one of: "Not Started", "In Progress", "Completed", "Blocked".',
          '5. Task priority must be one of: "Low", "Medium", "High", "Urgent".',
          '6. Keep dueDate as "" unless an explicit date or relative timeframe like tomorrow can be mapped from Entry Date.',
        ].join('\n'),
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              matchedProjectIds: { type: 'array', items: { type: 'string' } },
              unmatchedProjectMentions: { type: 'array', items: { type: 'string' } },
              completedActivities: { type: 'array', items: { type: 'string' } },
              pendingActivities: { type: 'array', items: { type: 'string' } },
              blockers: { type: 'array', items: { type: 'string' } },
              followUpActions: { type: 'array', items: { type: 'string' } },
              meetingUpdates: { type: 'array', items: { type: 'string' } },
              importantDates: { type: 'array', items: { type: 'string' } },
              tasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                    status: { type: 'string' },
                    priority: { type: 'string' },
                    dueDate: { type: 'string' },
                    projectId: { type: 'string' },
                    suggestedProjectName: { type: 'string' },
                    confidence: { type: 'string' },
                  },
                  required: ['title', 'description', 'status', 'priority', 'dueDate', 'projectId', 'suggestedProjectName', 'confidence'],
                },
              },
            },
            required: [
              'summary',
              'matchedProjectIds',
              'unmatchedProjectMentions',
              'completedActivities',
              'pendingActivities',
              'blockers',
              'followUpActions',
              'meetingUpdates',
              'importantDates',
              'tasks',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unexpected Gemini AI error';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const { query, context } = req.body || {};
      if (typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'Query is required.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini AI service is not configured in this environment. Switch to Offline Mode for local SQLite search and summaries.',
        });
      }

      const prompt = [
        `Today's Date: ${new Date().toISOString().slice(0, 10)}`,
        `User Question: ${query.trim()}`,
        `Retrieved Local SQLite Records (JSON):\n${JSON.stringify(context || {})}`,
      ].join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: [
          'You are the TrackFlow AI Work Assistant.',
          'Answer the user question strictly and exclusively using the Retrieved Local SQLite Records provided in JSON.',
          'CRITICAL RULES:',
          '1. NEVER fabricate or guess historical work, dates, projects, or task statuses that do not appear in the provided records.',
          '2. If the provided records do not contain enough information to answer, state clearly what is missing.',
          '3. Keep answers concise, structured with clear bullet points, and reference exact dates and project names from the records.',
          '4. Return citations referencing the exact record ids and labels used.',
        ].join('\n'),
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    id: { type: 'string' },
                    label: { type: 'string' },
                    date: { type: 'string' },
                  },
                  required: ['type', 'id', 'label'],
                },
              },
            },
            required: ['answer', 'citations'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{"answer":"No response generated.","citations":[]}';
      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unexpected Gemini AI error';
      return res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TrackFlow AI server running on http://localhost:${PORT}`);
  });
}

startServer();
