import 'dotenv/config';
import express from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_BRAND_SETTINGS,
  DEFAULT_CHARACTERS,
  DEFAULT_PROVIDERS,
} from './src/data/studioDefaults.ts';
import type { GroundedResearchPayload, HomeworkPack, SceneItem, VideoProject } from './src/types/studio.ts';
import {
  buildOutputFileName,
  generateInteractiveCharacterReply,
  generateScenePlan,
} from './server/promptEngine.ts';
import {
  researchTopicAndBuildScript,
  sanitizeReferenceUrls,
} from './server/aiCurriculumEngine.ts';
import { fetchWebGroundedResearch } from './server/webCurriculumFetcher.ts';
import { synthesizeHumanNarration, synthesizeTwoWayDialogue } from './server/voiceEngine.ts';
import {
  clearLoginFailures,
  extractBearerToken,
  isRateLimited,
  issueAdminSessionToken,
  recordLoginFailure,
  requireAdminAuth,
  revokeAdminSessionToken,
  verifyAdminCredentials,
  verifyAdminSessionToken,
} from './server/adminAuth.ts';
import {
  controlRenderJob,
  deleteHomeworkPack,
  deleteServerProject,
  detectHardwareCapabilities,
  getConfinedJobDir,
  getRenderJob,
  listHomeworkPacks,
  listRenderJobs,
  listServerProjects,
  regenerateSingleSceneInJob,
  saveHomeworkPack,
  saveServerProject,
  startRenderJob,
  updateHomeworkPack,
  updateJobCoverThumbnail,
} from './server/videoPipeline.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Neural Human Speech + Phoneme Viseme Timeline Endpoint
app.post('/api/tts/speak', async (req, res) => {
  try {
    const body = req.body || {};
    const narrationEn = typeof body.narrationEn === 'string' ? body.narrationEn.slice(0, 1200) : '';
    const narrationKn = typeof body.narrationKn === 'string' ? body.narrationKn.slice(0, 1200) : '';
    if (!narrationEn.trim() && !narrationKn.trim()) {
      res.status(400).json({ error: 'Narration text is required.' });
      return;
    }
    const result = await synthesizeHumanNarration({
      narrationEn,
      narrationKn,
      language: body.language || 'English',
      voiceStyle: body.voiceStyle || 'Friendly Female Teacher',
      ageGroup: body.ageGroup || '7-9',
    });
    const fileName = path.basename(result.mp3Path);
    res.json({
      audioUrl: `/api/tts/audio/${fileName}`,
      durationSec: result.durationSec,
      visemes: result.visemes,
      voiceName: result.voiceName,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'TTS synthesis failed.' });
  }
});

// Two-Way Multi-Speaker Dialogue Voice + Parallel Lip-Sync Timelines
app.post('/api/tts/dialogue', async (req, res) => {
  try {
    const body = req.body || {};
    const turns = Array.isArray(body.turns) ? body.turns : [];
    if (turns.length === 0) {
      res.status(400).json({ error: 'At least one dialogue turn is required.' });
      return;
    }
    const result = await synthesizeTwoWayDialogue({
      turns,
      language: body.language || 'English',
      primaryVoiceStyle: body.primaryVoiceStyle || 'Friendly Robot',
      secondaryVoiceStyle: body.secondaryVoiceStyle || 'Young Narrator',
      ageGroup: body.ageGroup || '7-9',
    });
    const fileName = path.basename(result.mp3Path);
    res.json({
      audioUrl: `/api/tts/audio/${fileName}`,
      durationSec: result.durationSec,
      turns: result.turns,
      primaryVisemes: result.primaryVisemes,
      secondaryVisemes: result.secondaryVisemes,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Dialogue synthesis failed.' });
  }
});

// Live Two-Way Communication Endpoint (User asks/speaks -> Character replies with voice & lip-sync)
app.post('/api/interact/reply', async (req, res) => {
  try {
    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 400) : '';
    if (!message) {
      res.status(400).json({ error: 'Message is required for two-way interaction.' });
      return;
    }
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : 'Smart Learning';
    const characterName =
      typeof body.characterName === 'string' ? body.characterName.trim().slice(0, 80) : 'Junior Bot';
    const ageGroup = body.ageGroup || '7-9';
    const language = body.language || 'English';
    const voiceStyle = body.voiceStyle || 'Friendly Robot';

    const reply = generateInteractiveCharacterReply({
      userMessage: message,
      topic,
      characterName,
      ageGroup,
    });

    const speech = await synthesizeHumanNarration({
      narrationEn: reply.replyEn,
      narrationKn: reply.replyKn,
      language,
      voiceStyle,
      ageGroup,
    });
    const fileName = path.basename(speech.mp3Path);

    res.json({
      replyEn: reply.replyEn,
      replyKn: reply.replyKn,
      keyword: reply.keyword,
      audioUrl: `/api/tts/audio/${fileName}`,
      durationSec: speech.durationSec,
      visemes: speech.visemes,
      voiceName: speech.voiceName,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Interactive reply failed.' });
  }
});

app.get('/api/tts/audio/:fileName', (req, res) => {
  const safeName = req.params.fileName.replace(/[^a-zA-Z0-9._-]/g, '');
  const ttsDir = path.resolve('/tmp/natton_tts_cache');
  const audioPath = path.resolve(ttsDir, safeName);
  if (!audioPath.startsWith(ttsDir + path.sep) || !fs.existsSync(audioPath)) {
    res.status(404).json({ error: 'Audio clip not found.' });
    return;
  }
  res.setHeader('Content-Type', 'audio/mpeg');
  res.sendFile(audioPath);
});

// Hardware & Inference Engine Capability Probe
app.get('/api/system/capabilities', async (_req, res) => {
  try {
    const caps = await detectHardwareCapabilities();
    res.json(caps);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to probe capabilities.' });
  }
});

// Prompt Engine & Bilingual Scene Plan Generator (Works 100% locally without Gemini)
app.post('/api/scripts/generate', (req, res) => {
  try {
    const body = req.body || {};
    const topic = typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim().slice(0, 300) : 'What is Artificial Intelligence?';
    const ageGroup = body.ageGroup || '7-9';
    const language = body.language || 'English';
    const durationSec = Math.min(1800, Math.max(15, Number(body.durationSec) || 30));
    const aspectRatio = body.aspectRatio || '9:16';
    const templateId = typeof body.templateId === 'string' ? body.templateId : 'tpl-what-is-ai';
    const character =
      body.character ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.characterId) ||
      DEFAULT_CHARACTERS[0];
    const secondaryCharacter =
      body.secondaryCharacter ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.secondaryCharacterId) ||
      DEFAULT_CHARACTERS.find((c) => c.id !== character.id) ||
      DEFAULT_CHARACTERS[1];
    const twoWayDialogueEnabled = body.twoWayDialogueEnabled !== false;

    const sourceTitle = typeof body.sourceTitle === 'string' ? body.sourceTitle.slice(0, 120) : undefined;
    const sourceSections = Array.isArray(body.sourceSections)
      ? body.sourceSections
          .filter((s: unknown): s is { heading: string; content: string } => {
            if (!s || typeof s !== 'object') return false;
            const rec = s as Record<string, unknown>;
            return typeof rec.heading === 'string' && typeof rec.content === 'string';
          })
          .slice(0, 20)
      : undefined;

    const subTopics = Array.isArray(body.subTopics)
      ? body.subTopics
          .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s: string) => s.trim().slice(0, 140))
          .slice(0, 12)
      : undefined;

    const previousLesson =
      body.previousLesson &&
      typeof body.previousLesson === 'object' &&
      typeof (body.previousLesson as Record<string, unknown>).topic === 'string' &&
      ((body.previousLesson as Record<string, unknown>).topic as string).trim().length > 0
        ? {
            id:
              typeof (body.previousLesson as Record<string, unknown>).id === 'string'
                ? ((body.previousLesson as Record<string, unknown>).id as string).slice(0, 80)
                : undefined,
            topic: ((body.previousLesson as Record<string, unknown>).topic as string).trim().slice(0, 200),
            subTopics: Array.isArray((body.previousLesson as Record<string, unknown>).subTopics)
              ? ((body.previousLesson as Record<string, unknown>).subTopics as unknown[])
                  .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
                  .map((x) => x.trim().slice(0, 120))
                  .slice(0, 8)
              : undefined,
            lessonSummary:
              typeof (body.previousLesson as Record<string, unknown>).lessonSummary === 'string'
                ? ((body.previousLesson as Record<string, unknown>).lessonSummary as string).trim().slice(0, 500)
                : undefined,
          }
        : undefined;

    const researchedData =
      body.researchedData && typeof body.researchedData === 'object'
        ? (body.researchedData as GroundedResearchPayload)
        : undefined;
    const homeworkQuestionCount =
      typeof body.homeworkQuestionCount === 'number' && Number.isFinite(body.homeworkQuestionCount)
        ? Math.min(40, Math.max(20, Math.round(body.homeworkQuestionCount)))
        : undefined;

    const scenes = generateScenePlan({
      topic,
      subTopics,
      previousLesson,
      ageGroup,
      language,
      durationSec,
      aspectRatio,
      character,
      secondaryCharacter,
      twoWayDialogueEnabled,
      templateId,
      sourceTitle,
      sourceSections,
      researchedData,
      homeworkQuestionCount,
    });

    res.json({
      topic,
      subTopics,
      ageGroup,
      language,
      durationSec,
      aspectRatio,
      scenes,
      outputFileName: buildOutputFileName(body.projectName || topic, body.episodeNumber),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid script parameters.' });
  }
});

// Live Google Search + YouTube/Web URL Context Research & Script Generation
app.post('/api/curriculum/research-and-script', async (req, res) => {
  try {
    const body = req.body || {};
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 300) : '';
    if (!topic) {
      res.status(400).json({ error: 'Main Topic is required before researching web sources.' });
      return;
    }

    const ageGroup = body.ageGroup || '7-9';
    const language = body.language || 'English';
    const durationSec = Math.min(1800, Math.max(15, Number(body.durationSec) || 75));
    const aspectRatio = body.aspectRatio || '16:9';
    const templateId = typeof body.templateId === 'string' ? body.templateId : 'tpl-what-is-ai';
    const character =
      body.character ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.characterId) ||
      DEFAULT_CHARACTERS[0];
    const secondaryCharacter =
      body.secondaryCharacter ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.secondaryCharacterId) ||
      DEFAULT_CHARACTERS.find((c) => c.id !== character.id) ||
      DEFAULT_CHARACTERS[1];
    const twoWayDialogueEnabled = body.twoWayDialogueEnabled !== false;
    const sourceTitle = typeof body.sourceTitle === 'string' ? body.sourceTitle.slice(0, 120) : undefined;
    const sourceSections = Array.isArray(body.sourceSections)
      ? body.sourceSections
          .filter((s: unknown): s is { heading: string; content: string } => {
            if (!s || typeof s !== 'object') return false;
            const rec = s as Record<string, unknown>;
            return typeof rec.heading === 'string' && typeof rec.content === 'string';
          })
          .slice(0, 20)
      : undefined;

    const subTopics = Array.isArray(body.subTopics)
      ? body.subTopics
          .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s: string) => s.trim().slice(0, 140))
          .slice(0, 12)
      : [];

    const previousLesson =
      body.previousLesson &&
      typeof body.previousLesson === 'object' &&
      typeof (body.previousLesson as Record<string, unknown>).topic === 'string' &&
      ((body.previousLesson as Record<string, unknown>).topic as string).trim().length > 0
        ? {
            id:
              typeof (body.previousLesson as Record<string, unknown>).id === 'string'
                ? ((body.previousLesson as Record<string, unknown>).id as string).slice(0, 80)
                : undefined,
            topic: ((body.previousLesson as Record<string, unknown>).topic as string).trim().slice(0, 200),
            subTopics: Array.isArray((body.previousLesson as Record<string, unknown>).subTopics)
              ? ((body.previousLesson as Record<string, unknown>).subTopics as unknown[])
                  .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
                  .map((x) => x.trim().slice(0, 120))
                  .slice(0, 8)
              : undefined,
            lessonSummary:
              typeof (body.previousLesson as Record<string, unknown>).lessonSummary === 'string'
                ? ((body.previousLesson as Record<string, unknown>).lessonSummary as string).trim().slice(0, 500)
                : undefined,
          }
        : undefined;

    const referenceUrls = sanitizeReferenceUrls(body.referenceUrls);
    const sourceText = sourceSections
      ?.map((s: { heading: string; content: string }) => `${s.heading}: ${s.content}`)
      .join('\n');

    const researched = await researchTopicAndBuildScript({
      mainTopic: topic,
      subTopics,
      ageGroup,
      language,
      teacherName: character.name.split('(')[0].trim(),
      studentName: secondaryCharacter.name.split('(')[0].trim(),
      referenceUrls,
      sourceText,
    });

    const hwCount = Math.min(40, Math.max(20, researched.homeAssignmentItems.length || 26));
    const scenes = generateScenePlan({
      topic,
      subTopics: subTopics.length > 0 ? subTopics : researched.subTopics,
      previousLesson,
      ageGroup,
      language,
      durationSec,
      aspectRatio,
      character,
      secondaryCharacter,
      twoWayDialogueEnabled,
      templateId,
      sourceTitle,
      sourceSections,
      researchedData: researched,
      homeworkQuestionCount: hwCount,
    });

    res.json({
      researched,
      scenes,
      outputFileName: buildOutputFileName(body.projectName || topic, body.episodeNumber),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to research topic sources right now.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// Live Open Web / Wikipedia / YouTube oEmbed Curriculum Fetch (Zero-Quota Fallback & Direct Lookup)
app.post('/api/curriculum/web-lookup', async (req, res) => {
  try {
    const body = req.body || {};
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 300) : '';
    if (!topic) {
      res.status(400).json({ error: 'Main Topic is required.' });
      return;
    }

    const ageGroup = body.ageGroup || '7-9';
    const language = body.language || 'English';
    const durationSec = Math.min(1800, Math.max(15, Number(body.durationSec) || 75));
    const aspectRatio = body.aspectRatio || '16:9';
    const templateId = typeof body.templateId === 'string' ? body.templateId : 'tpl-what-is-ai';
    const character =
      body.character ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.characterId) ||
      DEFAULT_CHARACTERS[0];
    const secondaryCharacter =
      body.secondaryCharacter ||
      DEFAULT_CHARACTERS.find((c) => c.id === body.secondaryCharacterId) ||
      DEFAULT_CHARACTERS.find((c) => c.id !== character.id) ||
      DEFAULT_CHARACTERS[1];
    const twoWayDialogueEnabled = body.twoWayDialogueEnabled !== false;
    const sourceTitle = typeof body.sourceTitle === 'string' ? body.sourceTitle.slice(0, 120) : undefined;
    const sourceSections = Array.isArray(body.sourceSections)
      ? body.sourceSections
          .filter((s: unknown): s is { heading: string; content: string } => {
            if (!s || typeof s !== 'object') return false;
            const rec = s as Record<string, unknown>;
            return typeof rec.heading === 'string' && typeof rec.content === 'string';
          })
          .slice(0, 20)
      : undefined;

    const subTopics = Array.isArray(body.subTopics)
      ? body.subTopics
          .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s: string) => s.trim().slice(0, 140))
          .slice(0, 12)
      : [];

    const previousLesson =
      body.previousLesson &&
      typeof body.previousLesson === 'object' &&
      typeof (body.previousLesson as Record<string, unknown>).topic === 'string' &&
      ((body.previousLesson as Record<string, unknown>).topic as string).trim().length > 0
        ? {
            id:
              typeof (body.previousLesson as Record<string, unknown>).id === 'string'
                ? ((body.previousLesson as Record<string, unknown>).id as string).slice(0, 80)
                : undefined,
            topic: ((body.previousLesson as Record<string, unknown>).topic as string).trim().slice(0, 200),
            subTopics: Array.isArray((body.previousLesson as Record<string, unknown>).subTopics)
              ? ((body.previousLesson as Record<string, unknown>).subTopics as unknown[])
                  .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
                  .map((x) => x.trim().slice(0, 120))
                  .slice(0, 8)
              : undefined,
            lessonSummary:
              typeof (body.previousLesson as Record<string, unknown>).lessonSummary === 'string'
                ? ((body.previousLesson as Record<string, unknown>).lessonSummary as string).trim().slice(0, 500)
                : undefined,
          }
        : undefined;

    const referenceUrls = sanitizeReferenceUrls(body.referenceUrls);
    const sourceText = sourceSections
      ?.map((s: { heading: string; content: string }) => `${s.heading}: ${s.content}`)
      .join('\n');

    const researched = await fetchWebGroundedResearch({
      mainTopic: topic,
      subTopics,
      ageGroup,
      language,
      teacherName: character.name.split('(')[0].trim(),
      studentName: secondaryCharacter.name.split('(')[0].trim(),
      referenceUrls,
      sourceText,
    });

    const hwCount = Math.min(40, Math.max(20, researched.homeAssignmentItems.length || 26));
    const scenes = generateScenePlan({
      topic,
      subTopics: subTopics.length > 0 ? subTopics : researched.subTopics,
      previousLesson,
      ageGroup,
      language,
      durationSec,
      aspectRatio,
      character,
      secondaryCharacter,
      twoWayDialogueEnabled,
      templateId,
      sourceTitle,
      sourceSections,
      researchedData: researched,
      homeworkQuestionCount: hwCount,
    });

    res.json({
      researched,
      scenes,
      outputFileName: buildOutputFileName(body.projectName || topic, body.episodeNumber),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch web curriculum sources.',
    });
  }
});

// Persistent Cross-Device Server Project Library Endpoints
app.get('/api/projects', (_req, res) => {
  res.json({ projects: listServerProjects() });
});

app.post('/api/projects', (req, res) => {
  try {
    const project = req.body?.project as VideoProject | undefined;
    if (!project || !project.id) {
      res.status(400).json({ error: 'Valid project object is required.' });
      return;
    }
    const saved = saveServerProject(project);
    res.json({ project: saved });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save project.' });
  }
});

app.delete('/api/projects/:projectId', (req, res) => {
  try {
    deleteServerProject(req.params.projectId);
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete project.' });
  }
});

// Admin Panel Authentication Endpoints (Bearer token kept in client memory only)
app.post('/api/admin/login', (req, res) => {
  const clientKey = req.ip || 'unknown';
  if (isRateLimited(clientKey)) {
    res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
    return;
  }
  const username = typeof req.body?.username === 'string' ? req.body.username : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!verifyAdminCredentials(username, password)) {
    recordLoginFailure(clientKey);
    res.status(401).json({ error: 'Invalid admin username or password.' });
    return;
  }
  clearLoginFailures(clientKey);
  const session = issueAdminSessionToken(username);
  res.json(session);
});

app.get('/api/admin/session', (req, res) => {
  const token = extractBearerToken(req);
  const session = verifyAdminSessionToken(token);
  if (!session) {
    res.status(401).json({ authenticated: false });
    return;
  }
  res.json({
    authenticated: true,
    username: session.username,
    expiresAt: new Date(session.exp).toISOString(),
  });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    revokeAdminSessionToken(token);
  }
  res.json({ loggedOut: true });
});

// Persistent Admin Homework & Q&A Bank Endpoints
app.get('/api/homework', (_req, res) => {
  res.json({ homeworkPacks: listHomeworkPacks() });
});

app.post('/api/homework', (req, res) => {
  try {
    const homeworkPack = req.body?.homeworkPack as HomeworkPack | undefined;
    if (!homeworkPack || !homeworkPack.id || !homeworkPack.mainTopic) {
      res.status(400).json({ error: 'Valid homeworkPack object is required.' });
      return;
    }
    const saved = saveHomeworkPack(homeworkPack);
    res.json({ homeworkPack: saved });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save homework pack.' });
  }
});

app.patch('/api/homework/:homeworkId', requireAdminAuth, (req, res) => {
  try {
    const updated = updateHomeworkPack(req.params.homeworkId, {
      completedForNextDay:
        typeof req.body?.completedForNextDay === 'boolean'
          ? req.body.completedForNextDay
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Homework pack not found.' });
      return;
    }
    res.json({ homeworkPack: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update homework pack.' });
  }
});

app.delete('/api/homework/:homeworkId', requireAdminAuth, (req, res) => {
  try {
    deleteHomeworkPack(req.params.homeworkId);
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete homework pack.' });
  }
});

// Real FFmpeg Render Queue Endpoints
app.get('/api/jobs', (_req, res) => {
  res.json({ jobs: listRenderJobs(), providers: DEFAULT_PROVIDERS });
});

app.post('/api/jobs', (req, res) => {
  try {
    const body = req.body || {};
    const project = body.project as VideoProject;
    if (!project || !project.topic || !Array.isArray(project.scenes) || project.scenes.length === 0) {
      res.status(400).json({ error: 'Project with at least one scene is required to start video rendering.' });
      return;
    }
    const character =
      body.character ||
      DEFAULT_CHARACTERS.find((c) => c.id === project.characterId) ||
      DEFAULT_CHARACTERS[0];
    const secondaryCharacter =
      body.secondaryCharacter ||
      (project.secondaryCharacterId
        ? DEFAULT_CHARACTERS.find((c) => c.id === project.secondaryCharacterId)
        : undefined);

    const jobState = startRenderJob({
      project,
      character,
      secondaryCharacter,
      brandSettings: body.brandSettings || DEFAULT_BRAND_SETTINGS,
      providerId: typeof body.providerId === 'string' ? body.providerId : 'prov-local-ffmpeg',
    });
    res.status(201).json(jobState);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to enqueue render job.' });
  }
});

app.get('/api/jobs/:jobId', (req, res) => {
  try {
    const job = getRenderJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Render job not found.' });
      return;
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid job ID.' });
  }
});

app.post('/api/jobs/:jobId/control', (req, res) => {
  try {
    const action = req.body?.action;
    if (!['pause', 'resume', 'cancel', 'retry'].includes(action)) {
      res.status(400).json({ error: 'Unsupported queue action.' });
      return;
    }
    const updated = controlRenderJob(req.params.jobId, action);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Control action failed.' });
  }
});

app.post('/api/jobs/:jobId/scenes/:sceneIndex/regenerate', async (req, res) => {
  try {
    const sceneIndex = Number(req.params.sceneIndex);
    if (!Number.isInteger(sceneIndex) || sceneIndex < 0) {
      res.status(400).json({ error: 'Invalid scene index.' });
      return;
    }
    const updatedScene = req.body?.scene as Partial<SceneItem> | undefined;
    const state = await regenerateSingleSceneInJob(req.params.jobId, sceneIndex, updatedScene);
    res.json(state);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Scene regeneration failed.' });
  }
});

app.post('/api/jobs/:jobId/thumbnail', async (req, res) => {
  try {
    const thumbnailIndex = Number(req.body?.thumbnailIndex ?? 0);
    const state = await updateJobCoverThumbnail(req.params.jobId, thumbnailIndex);
    res.json(state);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to update MP4 cover thumbnail.',
    });
  }
});

app.get('/api/jobs/:jobId/video', (req, res) => {
  try {
    const job = getRenderJob(req.params.jobId);
    const jobDir = getConfinedJobDir(req.params.jobId);
    const mp4Path = path.resolve(jobDir, 'final.mp4');
    if (!mp4Path.startsWith(jobDir + path.sep) || !fs.existsSync(mp4Path)) {
      res.status(404).json({ error: 'Rendered MP4 file not found.' });
      return;
    }
    const rawName = (job?.outputFileName || 'NATTON_Junior_Video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileName = rawName.toLowerCase().endsWith('.mp4')
      ? rawName
      : `${rawName.replace(/\.[a-z0-9]+$/i, '')}.mp4`;
    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
      );
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'video/mp4');
    res.sendFile(mp4Path);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid video request.' });
  }
});

app.get('/api/jobs/:jobId/thumbnails/:idx', (req, res) => {
  try {
    const idx = Number(req.params.idx);
    if (![0, 1, 2].includes(idx)) {
      res.status(400).json({ error: 'Thumbnail index must be 0, 1, or 2.' });
      return;
    }
    const jobDir = getConfinedJobDir(req.params.jobId);
    const thumbPath = path.resolve(jobDir, `thumb_${idx}.jpg`);
    if (!thumbPath.startsWith(jobDir + path.sep) || !fs.existsSync(thumbPath)) {
      res.status(404).json({ error: 'Thumbnail not found.' });
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.sendFile(thumbPath);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid thumbnail request.' });
  }
});

const execFileAsync = promisify(execFile);

function hasSupportedVideoSignature(buf: Buffer): boolean {
  if (buf.length < 16) return false;
  // EBML (WebM / Matroska)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  // ISO BMFF (MP4 / MOV)
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return true;
  // Ogg / RIFF
  const head4 = buf.subarray(0, 4).toString('ascii');
  if (head4 === 'OggS' || head4 === 'RIFF') return true;
  return false;
}

app.post(
  '/api/video/remux-mp4',
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '120mb' }),
  async (req, res) => {
    const rawBody = req.body;
    if (!Buffer.isBuffer(rawBody) || rawBody.length < 64) {
      res.status(400).json({ error: 'Valid non-empty video recording is required.' });
      return;
    }
    if (!hasSupportedVideoSignature(rawBody)) {
      res.status(400).json({ error: 'Unsupported video container format.' });
      return;
    }

    const tmpRoot = path.resolve(os.tmpdir());
    const workDir = path.resolve(tmpRoot, `natton_remux_${crypto.randomUUID()}`);
    if (!workDir.startsWith(tmpRoot + path.sep)) {
      res.status(500).json({ error: 'Temporary directory check failed.' });
      return;
    }

    try {
      await fs.promises.mkdir(workDir, { recursive: true });
      const inPath = path.resolve(workDir, 'input.vid');
      const outPath = path.resolve(workDir, 'output.mp4');
      await fs.promises.writeFile(inPath, rawBody);

      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          inPath,
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '22',
          '-pix_fmt',
          'yuv420p',
          '-vf',
          'scale=trunc(iw/2)*2:trunc(ih/2)*2',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          outPath,
        ],
        { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
      );

      const mp4Buffer = await fs.promises.readFile(outPath);
      const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'NATTON_SkillX_Junior_Video.mp4';
      const safeBase = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.[a-z0-9]+$/i, '') || 'NATTON_SkillX_Junior_Video';
      const fileName = `${safeBase}.mp4`;

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
      );
      res.send(mp4Buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to convert video to MP4 format.',
      });
    } finally {
      await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
);

async function startServer() {
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';
  if (isProd && fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NATTON SkillX Junior AI Video Studio server running on port ${PORT}`);
  });
}

void startServer();
