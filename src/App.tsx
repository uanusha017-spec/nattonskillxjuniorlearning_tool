import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  FileText,
  FileUp,
  Film,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Play,
  Plus,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { AdminAndEnginesView } from './components/AdminAndEnginesView.tsx';
import { CharacterStudioView } from './components/CharacterStudioView.tsx';
import { CoursesAndTemplatesView } from './components/CoursesAndTemplatesView.tsx';
import { TimelineEditorView } from './components/TimelineEditorView.tsx';
import { VideoGallerySection } from './components/VideoGallerySection.tsx';
import { VideoWatchModal } from './components/VideoWatchModal.tsx';
import {
  DEFAULT_BRAND_SETTINGS,
  DEFAULT_CHARACTERS,
  DEFAULT_PROVIDERS,
  MUSIC_LIBRARY,
  NATTON_BRAND_LOGO_URL,
  VIDEO_TEMPLATES,
  VOICE_LIBRARY,
} from './data/studioDefaults.ts';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  signInWithGoogle,
  signOutStudio,
} from './lib/firebase.ts';
import {
  getBrowserHardwareCapabilities,
  startBrowserRenderJob,
  unlockStudioAudioContext,
} from './lib/browserVideoRenderer.ts';
import {
  extractDocumentContent,
  type ParsedDocument,
} from './lib/documentParser.ts';
import {
  deletePermanentProject,
  isProjectDeleted,
  loadAllPermanentVideoJobs,
  loadPermanentProjects,
  savePermanentProject,
  savePermanentVideoBlob,
  unmarkProjectDeleted,
} from './lib/localVideoArchive.ts';
import {
  buildOutputFileName,
  generateScenePlan,
  type DocumentSourceSection,
} from './lib/promptEngine.ts';
import {
  deleteProjectFromFirestore,
  fetchUserCharacters,
  fetchUserCourses,
  fetchUserProjects,
  saveBrandSettingsToFirestore,
  saveCharacterToFirestore,
  saveCourseToFirestore,
  saveProjectToFirestore,
  saveProviderToFirestore,
  syncScenesToFirestore,
  updateProjectMetadataInFirestore,
  updateProjectStatusInFirestore,
} from './lib/studioStore.ts';
import type {
  AgeGroup,
  AspectRatio,
  BrandSettings,
  CharacterProfile,
  CourseSeries,
  HardwareCapabilities,
  RenderJobState,
  SceneItem,
  VideoLanguage,
  VideoProject,
  VideoProviderConfig,
  VideoResolution,
  VideoTemplate,
  VoiceStyle,
} from './types/studio.ts';

type NavTab =
  | 'dashboard'
  | 'create'
  | 'characters'
  | 'timeline'
  | 'courses'
  | 'templates'
  | 'media'
  | 'queue'
  | 'admin';

const DURATION_PRESETS = [
  { label: '15 sec', sec: 15 },
  { label: '30 sec', sec: 30 },
  { label: '45 sec', sec: 45 },
  { label: '60 sec', sec: 60 },
  { label: '90 sec', sec: 90 },
  { label: '2 min', sec: 120 },
  { label: '3 min', sec: 180 },
  { label: '5 min', sec: 300 },
  { label: '10 min', sec: 600 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  // Studio Domain State
  const [characters, setCharacters] = useState<CharacterProfile[]>(DEFAULT_CHARACTERS);
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [courses, setCourses] = useState<CourseSeries[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [watchProjectId, setWatchProjectId] = useState<string>('');
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(0);

  // Render Jobs & System Hardware
  const [jobs, setJobs] = useState<RenderJobState[]>([]);
  const [capabilities, setCapabilities] = useState<HardwareCapabilities | null>(null);
  const [providers, setProviders] = useState<VideoProviderConfig[]>(DEFAULT_PROVIDERS);
  const [brandSettings, setBrandSettings] = useState<BrandSettings>(DEFAULT_BRAND_SETTINGS);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegeneratingScene, setIsRegeneratingScene] = useState<number | null>(null);
  const [studioMessage, setStudioMessage] = useState<string>('');
  const hydratingProjectsRef = useRef<Set<string>>(new Set());

  // Create Video Form State
  const [topic, setTopic] = useState('What is Artificial Intelligence?');
  const [projectName, setProjectName] = useState('What is Artificial Intelligence');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('7-9');
  const [language, setLanguage] = useState<VideoLanguage>('English');
  const [durationSec, setDurationSec] = useState<number>(30);
  const [customDurationMode, setCustomDurationMode] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [fps, setFps] = useState<number>(24);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(DEFAULT_CHARACTERS[0].id);
  const [secondaryCharacterId, setSecondaryCharacterId] = useState<string>(DEFAULT_CHARACTERS[1].id);
  const [twoWayDialogueEnabled, setTwoWayDialogueEnabled] = useState<boolean>(true);
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>('Friendly Robot');
  const [templateId, setTemplateId] = useState<string>('tpl-what-is-ai');
  const [autoTopic, setAutoTopic] = useState('What is AI?');

  // Document Upload (PDF / PPT / Word) + Manual vs Automatic Options
  const [parsedDoc, setParsedDoc] = useState<ParsedDocument | null>(null);
  const [isParsingDoc, setIsParsingDoc] = useState(false);
  const [docError, setDocError] = useState('');
  const [manualOutlineText, setManualOutlineText] = useState('');
  const [manualStepMode, setManualStepMode] = useState<'render_now' | 'edit_script_first'>('render_now');

  const isAdminUser = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  const syncProjectToServer = (proj: VideoProject) => {
    void fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: proj }),
    }).catch(() => {});
  };

  const deleteProjectOnServer = (projId: string) => {
    void fetch(`/api/projects/${encodeURIComponent(projId)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  const hydrateProjectMp4OnThisDevice = async (proj: VideoProject): Promise<void> => {
    if (!proj || proj.scenes.length === 0 || hydratingProjectsRef.current.has(proj.id)) {
      return;
    }
    hydratingProjectsRef.current.add(proj.id);
    const char = characters.find((c) => c.id === proj.characterId) || DEFAULT_CHARACTERS[0];
    const secChar = proj.twoWayDialogueEnabled
      ? characters.find((c) => c.id === proj.secondaryCharacterId) || DEFAULT_CHARACTERS[1]
      : undefined;

    await new Promise<void>((resolve) => {
      let settled = false;
      void startBrowserRenderJob({
        project: proj,
        character: char,
        secondaryCharacter: secChar,
        brandSettings,
        onUpdate: (updatedState) => {
          setJobs((prev) =>
            prev.some((j) => j.projectId === updatedState.projectId)
              ? prev.map((j) => (j.projectId === updatedState.projectId ? updatedState : j))
              : [updatedState, ...prev]
          );
          if (updatedState.status === 'Completed' || updatedState.status === 'Failed') {
            setProjects((prev) =>
              prev.map((item) => {
                if (item.id !== proj.id) return item;
                const nextItem: VideoProject = {
                  ...item,
                  status: updatedState.status,
                  renderJobId: updatedState.jobId,
                  qualityReport: updatedState.qualityReport || item.qualityReport,
                };
                void savePermanentProject(nextItem);
                return nextItem;
              })
            );
            if (!settled) {
              settled = true;
              resolve();
            }
          }
        },
      }).catch(() => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });
    });
  };

  // Load permanent saved projects/videos + server cross-device manifest + starter demo if empty
  useEffect(() => {
    void (async () => {
      try {
        const [savedProjects, savedVideoJobs, capRes, jobsRes, serverProjRes] = await Promise.all([
          loadPermanentProjects(),
          loadAllPermanentVideoJobs(),
          fetch('/api/system/capabilities').catch(() => null),
          fetch('/api/jobs').catch(() => null),
          fetch('/api/projects').catch(() => null),
        ]);

        if (capRes?.ok) {
          setCapabilities((await capRes.json()) as HardwareCapabilities);
        } else {
          setCapabilities(getBrowserHardwareCapabilities());
        }

        let serverJobs: RenderJobState[] = [];
        if (jobsRes?.ok) {
          const data = (await jobsRes.json()) as { jobs: RenderJobState[] };
          serverJobs = (data.jobs || []).filter((j) => !isProjectDeleted(j.projectId));
        }

        let serverProjectsList: VideoProject[] = [];
        if (serverProjRes?.ok) {
          const pData = (await serverProjRes.json()) as { projects: VideoProject[] };
          serverProjectsList = (pData.projects || []).filter(
            (p) => p && typeof p.id === 'string' && !isProjectDeleted(p.id)
          );
        }

        // Merge saved permanent IndexedDB video jobs with live server jobs (preferring valid mp4Url)
        const jobMap = new Map<string, RenderJobState>();
        for (const sj of savedVideoJobs) {
          jobMap.set(sj.projectId, sj);
        }
        for (const srv of serverJobs) {
          const existing = jobMap.get(srv.projectId);
          if (!existing || srv.status === 'Completed' || !existing.mp4Url) {
            jobMap.set(srv.projectId, srv);
          }
        }
        const mergedJobs = Array.from(jobMap.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );
        if (mergedJobs.length > 0) {
          setJobs(mergedJobs);
        }

        // Merge local IndexedDB projects and cross-device server projects
        const combinedProjMap = new Map<string, VideoProject>();
        for (const sp of savedProjects) {
          combinedProjMap.set(sp.id, sp);
        }
        for (const srvProj of serverProjectsList) {
          const prev = combinedProjMap.get(srvProj.id);
          if (!prev || (srvProj.updatedAt || '') >= (prev.updatedAt || '')) {
            combinedProjMap.set(srvProj.id, srvProj);
            void savePermanentProject(srvProj);
          }
        }
        const combinedProjects = Array.from(combinedProjMap.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );

        if (combinedProjects.length > 0) {
          const hydrated = combinedProjects.map((proj) => {
            const matchedJob = jobMap.get(proj.id);
            if (matchedJob) {
              return {
                ...proj,
                renderJobId: matchedJob.jobId,
                status: matchedJob.status,
                qualityReport: matchedJob.qualityReport || proj.qualityReport,
              };
            }
            return proj;
          });
          setProjects((prev) => (prev.length === 0 ? hydrated : prev));
          setActiveProjectId((prev) => prev || hydrated[0].id);
          return;
        }

        // Only generate the sample starter project if not previously deleted and library is empty
        if (isProjectDeleted('proj-starter-ai')) {
          return;
        }

        const scriptRes = await fetch('/api/scripts/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: 'What is Artificial Intelligence?',
            projectName: 'What is Artificial Intelligence',
            ageGroup: '7-9',
            language: 'English',
            durationSec: 30,
            aspectRatio: '9:16',
            character: DEFAULT_CHARACTERS[0],
            secondaryCharacter: DEFAULT_CHARACTERS[1],
            twoWayDialogueEnabled: true,
            templateId: 'tpl-what-is-ai',
          }),
        }).catch(() => null);

        let sc: { scenes: SceneItem[]; outputFileName: string };
        if (scriptRes?.ok) {
          sc = (await scriptRes.json()) as {
            scenes: SceneItem[];
            outputFileName: string;
          };
        } else {
          sc = {
            scenes: generateScenePlan({
              topic: 'What is Artificial Intelligence?',
              ageGroup: '7-9',
              language: 'English',
              durationSec: 30,
              aspectRatio: '9:16',
              character: DEFAULT_CHARACTERS[0],
              secondaryCharacter: DEFAULT_CHARACTERS[1],
              twoWayDialogueEnabled: true,
              templateId: 'tpl-what-is-ai',
            }),
            outputFileName: buildOutputFileName('What is Artificial Intelligence'),
          };
        }

        const now = new Date().toISOString();
        const starter: VideoProject = {
          id: 'proj-starter-ai',
          name: 'What is Artificial Intelligence',
          topic: 'What is Artificial Intelligence?',
          ageGroup: '7-9',
          language: 'English',
          durationSec: 30,
          aspectRatio: '9:16',
          resolution: '720p',
          fps: 24,
          characterId: DEFAULT_CHARACTERS[0].id,
          secondaryCharacterId: DEFAULT_CHARACTERS[1].id,
          twoWayDialogueEnabled: true,
          voiceStyle: 'Friendly Robot',
          templateId: 'tpl-what-is-ai',
          status: 'Queued',
          watermarkEnabled: true,
          watermarkPosition: 'Top-right',
          introEnabled: true,
          outroEnabled: true,
          musicTrackId: MUSIC_LIBRARY[0].id,
          selectedThumbnailIndex: 0,
          outputFileName: sc.outputFileName,
          scenes: sc.scenes,
          ownerId: 'local',
          createdAt: now,
          updatedAt: now,
        };

        void savePermanentProject(starter);
        const existingStarterJob = serverJobs.find((j) => j.projectId === starter.id);
        if (existingStarterJob) {
          starter.renderJobId = existingStarterJob.jobId;
          starter.status = existingStarterJob.status;
          setProjects((prev) => (prev.length === 0 ? [starter] : prev));
          setActiveProjectId((prev) => prev || starter.id);
        } else {
          setProjects((prev) => (prev.length === 0 ? [starter] : prev));
          setActiveProjectId((prev) => prev || starter.id);
          await enqueueProjectRender(starter, DEFAULT_CHARACTERS[0], DEFAULT_CHARACTERS[1]);
        }
      } catch {
        setCapabilities((prev) => prev || getBrowserHardwareCapabilities());
      }
    })();
  }, []);

  // Unlock browser AudioContext & upgrade any old pre-v2 silent/no-intro cached renders
  useEffect(() => {
    const needsVoiceRefresh = jobs.find(
      (j) =>
        j.jobId.startsWith('browser_job_') &&
        j.status === 'Completed' &&
        !j.qualityReport?.checks.some(
          (c) => c.check === 'Opening & Scene Human Voiceover (v2)' && c.passed
        )
    );
    if (!needsVoiceRefresh) return;

    const handleUnlock = () => {
      unlockStudioAudioContext();
      const proj = projects.find((p) => p.id === needsVoiceRefresh.projectId);
      if (!proj) return;
      const char = characters.find((c) => c.id === proj.characterId) || characters[0];
      const secChar = proj.twoWayDialogueEnabled
        ? characters.find((c) => c.id === proj.secondaryCharacterId)
        : undefined;
      void enqueueProjectRender(proj, char, secChar);
    };

    window.addEventListener('pointerdown', handleUnlock, { once: true });
    return () => window.removeEventListener('pointerdown', handleUnlock);
  }, [jobs, projects, characters]);

  // Firebase Auth listener + merge persisted Firestore studio records with permanent local library
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [remoteChars, remoteProjectsRaw, remoteCourses, localProjects, localJobs] = await Promise.all([
            fetchUserCharacters(nextUser.uid),
            fetchUserProjects(nextUser.uid),
            fetchUserCourses(nextUser.uid),
            loadPermanentProjects(),
            loadAllPermanentVideoJobs(),
          ]);
          const remoteProjects = remoteProjectsRaw.filter((rp) => !isProjectDeleted(rp.id));

          if (remoteChars.length > 0) {
            setCharacters((prev) => {
              const merged = [...DEFAULT_CHARACTERS];
              for (const rc of remoteChars) {
                const idx = merged.findIndex((c) => c.id === rc.id);
                if (idx >= 0) merged[idx] = rc;
                else merged.push(rc);
              }
              for (const lc of prev) {
                if (!merged.some((m) => m.id === lc.id)) merged.push(lc);
              }
              return merged;
            });
          }

          // Merge local permanent projects + remote Firestore projects cleanly
          const localJobByProj = new Map<string, RenderJobState>();
          for (const lj of localJobs) localJobByProj.set(lj.projectId, lj);

          const mergedProjMap = new Map<string, VideoProject>();
          for (const lp of localProjects) {
            mergedProjMap.set(lp.id, lp);
          }
          for (const rp of remoteProjects) {
            const existingLocal = mergedProjMap.get(rp.id);
            const cachedJob = localJobByProj.get(rp.id);
            const hydratedRemote: VideoProject = {
              ...rp,
              ...(cachedJob ? { renderJobId: cachedJob.jobId, status: cachedJob.status } : {}),
              qualityReport: rp.qualityReport || existingLocal?.qualityReport,
              scenes: rp.scenes.length > 0 ? rp.scenes : existingLocal?.scenes || [],
            };
            if (!existingLocal || (rp.updatedAt || '') >= (existingLocal.updatedAt || '')) {
              mergedProjMap.set(rp.id, hydratedRemote);
              void savePermanentProject(hydratedRemote);
            }
          }

          // Sync any non-starter local-only projects up to Firestore under signed-in user
          for (const lp of localProjects) {
            if (lp.id !== 'proj-starter-ai' && !remoteProjects.some((rp) => rp.id === lp.id)) {
              const promoted = { ...lp, ownerId: nextUser.uid };
              mergedProjMap.set(lp.id, promoted);
              void savePermanentProject(promoted);
              void saveProjectToFirestore(promoted, nextUser.uid).catch(() => {});
            }
          }

          const mergedList = Array.from(mergedProjMap.values()).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || '')
          );
          if (mergedList.length > 0) {
            setProjects(mergedList);
            setActiveProjectId((prev) =>
              prev && mergedList.some((p) => p.id === prev) ? prev : mergedList[0].id
            );
            // Check server jobs once before hydrating missing cross-device MP4s locally
            const srvRes = await fetch('/api/jobs').catch(() => null);
            const srvJobs: RenderJobState[] = srvRes?.ok
              ? (((await srvRes.json()) as { jobs?: RenderJobState[] }).jobs || [])
              : [];
            const missingMp4Projects = mergedList.filter(
              (p) =>
                p.scenes.length > 0 &&
                !localJobByProj.get(p.id)?.mp4Url &&
                !srvJobs.some((sj) => sj.projectId === p.id && sj.status === 'Completed' && sj.mp4Url)
            );
            if (srvJobs.length > 0) {
              setJobs((prev) => {
                const map = new Map<string, RenderJobState>();
                for (const j of prev) map.set(j.projectId, j);
                for (const sj of srvJobs) {
                  if (!isProjectDeleted(sj.projectId)) map.set(sj.projectId, sj);
                }
                return Array.from(map.values()).sort((a, b) =>
                  (b.updatedAt || '').localeCompare(a.updatedAt || '')
                );
              });
            }
            if (missingMp4Projects.length > 0) {
              void (async () => {
                for (const mp of missingMp4Projects.slice(0, 6)) {
                  await hydrateProjectMp4OnThisDevice(mp);
                }
              })();
            }
          }

          if (remoteCourses.length > 0) {
            setCourses(remoteCourses);
          }
        } catch {
          // Keep local permanent library if Firestore fetch temporarily errors
        }
      }
    });
    return unsub;
  }, []);

  // Poll active server rendering jobs and persist completed outputs permanently
  useEffect(() => {
    const activeServerJobs = jobs.filter(
      (j) =>
        !j.jobId.startsWith('browser_job_') &&
        j.status !== 'Completed' &&
        j.status !== 'Failed'
    );
    if (activeServerJobs.length === 0) return;

    const interval = window.setInterval(async () => {
      try {
        const res = await fetch('/api/jobs');
        if (!res.ok) return;
        const data = (await res.json()) as { jobs: RenderJobState[] };
        const filteredServerJobs = (data.jobs || []).filter((j) => !isProjectDeleted(j.projectId));

        setJobs((prev) => {
          const byProj = new Map<string, RenderJobState>();
          for (const pj of prev) byProj.set(pj.projectId, pj);
          for (const sj of filteredServerJobs) byProj.set(sj.projectId, sj);
          return Array.from(byProj.values()).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || '')
          );
        });

        // Sync completed/failed status & cache completed server MP4 blob into IndexedDB
        setProjects((prev) =>
          prev.map((p) => {
            const match = filteredServerJobs.find((j) => j.jobId === p.renderJobId);
            if (!match) return p;
            if (match.status !== p.status) {
              const updatedProj: VideoProject = {
                ...p,
                status: match.status,
                qualityReport: match.qualityReport || p.qualityReport,
                updatedAt: new Date().toISOString(),
              };
              void savePermanentProject(updatedProj);
              if (match.status === 'Completed' && match.mp4Url) {
                void fetch(match.mp4Url)
                  .then((r) => (r.ok ? r.blob() : null))
                  .then((blob) => {
                    if (blob && blob.size > 0) {
                      return savePermanentVideoBlob(p.id, blob, match);
                    }
                  })
                  .catch(() => {});
              }
              if (user && p.ownerId === user.uid) {
                void updateProjectStatusInFirestore(
                  p.id,
                  match.status,
                  match.outputFileName,
                  match.jobId
                ).catch(() => {});
              }
              return updatedProj;
            }
            return p;
          })
        );
      } catch {
        // Ignore transient poll errors
      }
    }, 900);

    return () => window.clearInterval(interval);
  }, [jobs, user]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeCharacter = useMemo(() => {
    const charId = activeProject?.characterId || selectedCharacterId;
    return characters.find((c) => c.id === charId) || characters[0];
  }, [characters, activeProject, selectedCharacterId]);

  const activeSecondaryCharacter = useMemo(() => {
    const secId = activeProject?.secondaryCharacterId || secondaryCharacterId;
    return characters.find((c) => c.id === secId && c.id !== activeCharacter.id) || characters.find((c) => c.id !== activeCharacter.id);
  }, [characters, activeProject, secondaryCharacterId, activeCharacter.id]);

  const activeJob = useMemo(() => {
    if (!activeProject) return null;
    return (
      jobs.find(
        (j) =>
          j.projectId === activeProject.id ||
          (activeProject.renderJobId && j.jobId === activeProject.renderJobId)
      ) || null
    );
  }, [jobs, activeProject]);

  const watchProject = useMemo(
    () => (watchProjectId ? projects.find((p) => p.id === watchProjectId) || null : null),
    [projects, watchProjectId]
  );

  // Dashboard Metrics
  const stats = useMemo(() => {
    const completed = projects.filter((p) => p.status === 'Completed').length;
    const processing = jobs.filter(
      (j) => j.status !== 'Completed' && j.status !== 'Failed'
    ).length;
    const failed = jobs.filter((j) => j.status === 'Failed').length;
    const totalBytes = jobs.reduce((acc, j) => acc + (j.fileSizeBytes || 0), 0);
    return {
      totalProjects: projects.length,
      videosGenerated: jobs.filter((j) => j.status === 'Completed').length,
      charactersCount: characters.length,
      completedVideos: completed,
      processingQueue: processing,
      failedGenerations: failed,
      storageUsedLabel:
        totalBytes > 1024 * 1024
          ? `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.round(totalBytes / 1024)} KB`,
    };
  }, [projects, jobs, characters]);

  async function enqueueProjectRender(
    targetProject: VideoProject,
    char: CharacterProfile,
    secChar?: CharacterProfile
  ): Promise<RenderJobState | null> {
    const twoWay = Boolean(targetProject.twoWayDialogueEnabled && secChar);
    const jobRes = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: targetProject,
        character: char,
        secondaryCharacter: twoWay ? secChar : undefined,
        brandSettings,
      }),
    }).catch(() => null);

    if (jobRes?.ok) {
      const serverJob = (await jobRes.json()) as RenderJobState;
      setJobs((prev) => [serverJob, ...prev.filter((j) => j.projectId !== serverJob.projectId)]);
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== targetProject.id) return p;
          const updated = { ...p, renderJobId: serverJob.jobId, status: serverJob.status };
          void savePermanentProject(updated);
          return updated;
        })
      );
      return serverJob;
    }

    // Browser-native fallback (runs automatically on Vercel / static hosting without Express)
    return new Promise<RenderJobState>((resolve) => {
      let resolved = false;
      void startBrowserRenderJob({
        project: targetProject,
        character: char,
        secondaryCharacter: twoWay ? secChar : undefined,
        brandSettings,
        onUpdate: (updatedState) => {
          setJobs((prev) =>
            prev.some((j) => j.projectId === updatedState.projectId)
              ? prev.map((j) => (j.projectId === updatedState.projectId ? updatedState : j))
              : [updatedState, ...prev]
          );
          setProjects((prev) =>
            prev.map((p) => {
              if (p.id !== targetProject.id) return p;
              const updatedProj: VideoProject = {
                ...p,
                renderJobId: updatedState.jobId,
                status: updatedState.status,
                qualityReport: updatedState.qualityReport || p.qualityReport,
                updatedAt: new Date().toISOString(),
              };
              if (updatedState.status === 'Completed' || updatedState.status === 'Failed') {
                void savePermanentProject(updatedProj);
                if (user && updatedProj.ownerId === user.uid) {
                  void updateProjectStatusInFirestore(
                    updatedProj.id,
                    updatedState.status,
                    updatedState.outputFileName,
                    updatedState.jobId
                  ).catch(() => {});
                }
              }
              return updatedProj;
            })
          );
          if (!resolved) {
            resolved = true;
            resolve(updatedState);
          }
        },
      }).catch(() => {
        if (!resolved) {
          resolved = true;
          resolve({
            jobId: `browser_job_${Date.now()}`,
            projectId: targetProject.id,
            projectName: targetProject.name,
            status: 'Failed',
            progress: 0,
            currentStepLabel: 'Browser MP4 export interrupted',
            totalScenes: targetProject.scenes.length,
            completedScenes: 0,
            outputFileName: targetProject.outputFileName,
            providerId: 'prov-webgpu',
            thumbnails: [],
            errorMessage: 'Unable to initialize browser video recorder.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      });
    });
  }

  async function buildAndRenderProject(params: {
    pName: string;
    pTopic: string;
    pAge: AgeGroup;
    pLang: VideoLanguage;
    pDur: number;
    pRatio: AspectRatio;
    pRes: VideoResolution;
    pFps: number;
    pCharId: string;
    pSecondaryCharId?: string;
    pTwoWay?: boolean;
    pVoice: VoiceStyle;
    pTemplateId: string;
    sourceTitle?: string;
    sourceSections?: DocumentSourceSection[];
    courseId?: string;
    seriesName?: string;
    episodeNumber?: number;
    startRender?: boolean;
    navigateToTimeline?: boolean;
  }): Promise<VideoProject | null> {
    const char = characters.find((c) => c.id === params.pCharId) || characters[0];
    const secChar =
      characters.find((c) => c.id === (params.pSecondaryCharId || secondaryCharacterId) && c.id !== char.id) ||
      characters.find((c) => c.id !== char.id) ||
      characters[1];
    const twoWay = params.pTwoWay !== undefined ? params.pTwoWay : twoWayDialogueEnabled;
    setIsGenerating(true);
    setStudioMessage('');

    try {
      let scriptData: { scenes: SceneItem[]; outputFileName: string } | null = null;
      const scriptRes = await fetch('/api/scripts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: params.pTopic,
          projectName: params.pName,
          ageGroup: params.pAge,
          language: params.pLang,
          durationSec: params.pDur,
          aspectRatio: params.pRatio,
          character: char,
          secondaryCharacter: secChar,
          twoWayDialogueEnabled: twoWay,
          templateId: params.pTemplateId,
          episodeNumber: params.episodeNumber,
          sourceTitle: params.sourceTitle,
          sourceSections: params.sourceSections,
        }),
      }).catch(() => null);

      if (scriptRes?.ok) {
        scriptData = (await scriptRes.json()) as {
          scenes: SceneItem[];
          outputFileName: string;
        };
      } else {
        scriptData = {
          scenes: generateScenePlan({
            topic: params.pTopic,
            ageGroup: params.pAge,
            language: params.pLang,
            durationSec: params.pDur,
            aspectRatio: params.pRatio,
            character: char,
            secondaryCharacter: secChar,
            twoWayDialogueEnabled: twoWay,
            templateId: params.pTemplateId,
            sourceTitle: params.sourceTitle,
            sourceSections: params.sourceSections,
          }),
          outputFileName: buildOutputFileName(params.pName || params.pTopic, params.episodeNumber),
        };
      }

      const now = new Date().toISOString();
      const projId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newProject: VideoProject = {
        id: projId,
        name: params.pName || params.pTopic.slice(0, 60),
        topic: params.pTopic,
        ageGroup: params.pAge,
        language: params.pLang,
        durationSec: params.pDur,
        aspectRatio: params.pRatio,
        resolution: params.pRes,
        fps: params.pFps,
        characterId: char.id,
        secondaryCharacterId: secChar?.id,
        twoWayDialogueEnabled: twoWay,
        voiceStyle: params.pVoice,
        templateId: params.pTemplateId,
        status: params.startRender ? 'Queued' : 'Preparing',
        courseId: params.courseId,
        seriesName: params.seriesName,
        episodeNumber: params.episodeNumber,
        watermarkEnabled: brandSettings.defaultWatermark,
        watermarkPosition: brandSettings.defaultWatermarkPosition,
        introEnabled: true,
        outroEnabled: true,
        musicTrackId: MUSIC_LIBRARY[0].id,
        selectedThumbnailIndex: 0,
        outputFileName: scriptData.outputFileName,
        scenes: scriptData.scenes,
        ownerId: user?.uid || 'local',
        createdAt: now,
        updatedAt: now,
      };

      unmarkProjectDeleted(newProject.id);
      setProjects((prev) => [newProject, ...prev]);
      setActiveProjectId(newProject.id);
      setActiveSceneIndex(0);
      await savePermanentProject(newProject);
      syncProjectToServer(newProject);

      if (user) {
        await saveProjectToFirestore(newProject, user.uid);
      }

      if (params.startRender !== false) {
        const startedJob = await enqueueProjectRender(newProject, char, twoWay ? secChar : undefined);
        if (startedJob) {
          newProject.renderJobId = startedJob.jobId;
          await savePermanentProject(newProject);
        }
      }

      if (params.navigateToTimeline !== false) {
        setActiveTab('timeline');
      }
      setStudioMessage(
        `Project "${newProject.name}" saved permanently with ${newProject.scenes.length} consistent scenes.`
      );
      return newProject;
    } catch (err) {
      setStudioMessage(err instanceof Error ? err.message : 'Unable to create project.');
      return null;
    } finally {
      setIsGenerating(false);
    }
  }

  function parseOutlineTextToSections(
    outlineText: string,
    fallbackTitle: string
  ): DocumentSourceSection[] | undefined {
    const clean = outlineText.trim();
    if (!clean) return undefined;
    const blocks = clean
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);
    const parsed: DocumentSourceSection[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      if (lines[0].startsWith('##')) {
        const heading = lines[0].replace(/^#+\s*/, '').trim();
        const content = lines.slice(1).join(' ').trim() || heading;
        parsed.push({ heading, content });
      } else if (lines.length > 1 && lines[0].length <= 72) {
        parsed.push({ heading: lines[0], content: lines.slice(1).join(' ') });
      } else {
        parsed.push({
          heading: `${fallbackTitle} - Point ${i + 1}`,
          content: lines.join(' '),
        });
      }
    }
    return parsed.length > 0 ? parsed : undefined;
  }

  const handleDocumentUpload = async (file: File | null) => {
    if (!file) return;
    setIsParsingDoc(true);
    setDocError('');
    try {
      const result = await extractDocumentContent(file);
      setParsedDoc(result);
      setTopic(result.title);
      setProjectName(result.title);
      setAutoTopic(result.title);
      setManualOutlineText(
        result.sections.map((s) => `## ${s.heading}\n${s.content}`).join('\n\n')
      );
      setStudioMessage(
        `Loaded ${result.fileType} "${result.fileName}" (${result.sections.length} structured lesson sections). Choose Manual or Automatic video generation.`
      );
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to parse uploaded document.');
    } finally {
      setIsParsingDoc(false);
    }
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockStudioAudioContext();
    const cleanTopic = topic.trim() || parsedDoc?.title || 'What is Artificial Intelligence?';
    const customSections = parseOutlineTextToSections(manualOutlineText, cleanTopic) || parsedDoc?.sections;
    await buildAndRenderProject({
      pName: projectName.trim() || cleanTopic,
      pTopic: cleanTopic,
      pAge: ageGroup,
      pLang: language,
      pDur: durationSec,
      pRatio: aspectRatio,
      pRes: resolution,
      pFps: fps,
      pCharId: selectedCharacterId,
      pSecondaryCharId: secondaryCharacterId,
      pTwoWay: twoWayDialogueEnabled,
      pVoice: voiceStyle,
      pTemplateId: templateId,
      sourceTitle: parsedDoc?.title || cleanTopic,
      sourceSections: customSections,
      startRender: manualStepMode === 'render_now',
    });
  };

  const runAutoCreate = async (overrideDoc?: ParsedDocument | null) => {
    unlockStudioAudioContext();
    const activeDoc = overrideDoc !== undefined ? overrideDoc : parsedDoc;
    const cleanTopic = (activeDoc?.title || autoTopic.trim() || topic.trim() || 'What is AI?').trim();
    const isCode = /\b(code|coding|python|robot)\b/i.test(cleanTopic);
    const chosenChar = isCode ? DEFAULT_CHARACTERS[1] : DEFAULT_CHARACTERS[0];
    const coChar = isCode ? DEFAULT_CHARACTERS[0] : DEFAULT_CHARACTERS[1];
    const autoSections =
      activeDoc?.sections || parseOutlineTextToSections(manualOutlineText, cleanTopic);
    const autoDur = autoSections && autoSections.length >= 5 ? Math.min(120, autoSections.length * 10) : 30;
    await buildAndRenderProject({
      pName: cleanTopic,
      pTopic: cleanTopic,
      pAge: '7-9',
      pLang: language || 'English',
      pDur: autoDur,
      pRatio: '16:9',
      pRes: '720p',
      pFps: 24,
      pCharId: chosenChar.id,
      pSecondaryCharId: coChar.id,
      pTwoWay: true,
      pVoice: chosenChar.voiceStyle,
      pTemplateId: isCode ? 'tpl-coding-basics' : 'tpl-what-is-ai',
      sourceTitle: activeDoc?.title || cleanTopic,
      sourceSections: autoSections,
      startRender: true,
    });
  };

  const handleAutoCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAutoCreate();
  };

  const handleRenderActiveProject = async () => {
    if (!activeProject) return;
    unlockStudioAudioContext();
    const char = characters.find((c) => c.id === activeProject.characterId) || characters[0];
    const secChar = activeProject.twoWayDialogueEnabled
      ? characters.find((c) => c.id === activeProject.secondaryCharacterId)
      : undefined;
    setStudioMessage('');
    try {
      const job = await enqueueProjectRender(activeProject, char, secChar);
      if (!job || job.status === 'Failed') {
        throw new Error('Failed to start MP4 render.');
      }
      setStudioMessage(`Rendering "${activeProject.name}" into MP4...`);
    } catch (err) {
      setStudioMessage(err instanceof Error ? err.message : 'Render error.');
    }
  };

  const handleRegenerateSingleScene = async (sceneIdx: number) => {
    if (!activeProject) return;
    const scene = activeProject.scenes[sceneIdx];
    if (!scene) return;
    if (!activeProject.renderJobId || activeProject.renderJobId.startsWith('browser_job_')) {
      setIsRegeneratingScene(sceneIdx);
      try {
        await handleRenderActiveProject();
        setStudioMessage(`Scene ${sceneIdx + 1} updated and MP4 re-rendered.`);
      } finally {
        setIsRegeneratingScene(null);
      }
      return;
    }
    setIsRegeneratingScene(sceneIdx);
    try {
      const res = await fetch(
        `/api/jobs/${activeProject.renderJobId}/scenes/${sceneIdx}/regenerate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scene }),
        }
      ).catch(() => null);
      if (res?.ok) {
        const updatedJob = (await res.json()) as RenderJobState;
        setJobs((prev) => prev.map((j) => (j.jobId === updatedJob.jobId ? updatedJob : j)));
        setStudioMessage(`Scene ${sceneIdx + 1} regenerated and stitched cleanly.`);
      } else {
        await handleRenderActiveProject();
      }
    } catch (err) {
      setStudioMessage(err instanceof Error ? err.message : 'Unable to regenerate scene.');
    } finally {
      setIsRegeneratingScene(null);
    }
  };

  const handleUpdateProject = (patch: Partial<VideoProject>) => {
    if (!activeProject) return;
    const updatedProj: VideoProject = {
      ...activeProject,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? updatedProj : p))
    );
    void savePermanentProject(updatedProj);
    syncProjectToServer(updatedProj);
    if (user && updatedProj.ownerId === user.uid) {
      if (patch.scenes) {
        void syncScenesToFirestore(updatedProj.id, patch.scenes, user.uid);
      } else {
        void updateProjectMetadataInFirestore(updatedProj.id, patch).catch(() => {});
      }
    }

    if (
      patch.selectedThumbnailIndex !== undefined &&
      activeProject.renderJobId
    ) {
      const thumbIdx = patch.selectedThumbnailIndex;
      if (!activeProject.renderJobId.startsWith('browser_job_')) {
        void fetch(`/api/jobs/${activeProject.renderJobId}/thumbnail`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ thumbnailIndex: thumbIdx }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(async (updatedJob: RenderJobState | null) => {
            if (!updatedJob) return;
            setJobs((prev) =>
              prev.map((j) => (j.jobId === updatedJob.jobId ? updatedJob : j))
            );
            if (updatedJob.mp4Url) {
              const mp4Res = await fetch(updatedJob.mp4Url).catch(() => null);
              if (mp4Res?.ok) {
                const blob = await mp4Res.blob();
                if (blob.size > 0) {
                  await savePermanentVideoBlob(updatedProj.id, blob, updatedJob);
                }
              }
            }
          })
          .catch(() => {});
      } else {
        const char = characters.find((c) => c.id === updatedProj.characterId) || characters[0];
        const secChar = updatedProj.twoWayDialogueEnabled
          ? characters.find((c) => c.id === updatedProj.secondaryCharacterId)
          : undefined;
        void enqueueProjectRender(updatedProj, char, secChar);
      }
    }
  };

  const handleUpdateScene = (sceneIdx: number, patch: Partial<SceneItem>) => {
    if (!activeProject) return;
    const nextScenes = activeProject.scenes.map((s, i) =>
      i === sceneIdx ? { ...s, ...patch } : s
    );
    handleUpdateProject({ scenes: nextScenes });
  };

  const handleReorderScenes = (fromIdx: number, toIdx: number) => {
    if (!activeProject) return;
    const copy = [...activeProject.scenes];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const reindexed = copy.map((s, i) => ({ ...s, order: i + 1 }));
    handleUpdateProject({ scenes: reindexed });
  };

  const handleDuplicateProject = (proj: VideoProject) => {
    const copy: VideoProject = {
      ...proj,
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${proj.name} (Copy)`,
      status: 'Queued',
      renderJobId: undefined,
      ownerId: user?.uid || 'local',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [copy, ...prev]);
    void savePermanentProject(copy);
    syncProjectToServer(copy);
    if (user) void saveProjectToFirestore(copy, user.uid).catch(() => {});
  };

  const handleDeleteProject = (projId: string) => {
    const removedJobs = jobs.filter((j) => j.projectId === projId);
    for (const rj of removedJobs) {
      if (rj.mp4Url && rj.mp4Url.startsWith('blob:')) {
        URL.revokeObjectURL(rj.mp4Url);
      }
    }
    setJobs((prev) => prev.filter((j) => j.projectId !== projId));
    if (watchProjectId === projId) setWatchProjectId('');
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== projId);
      if (activeProjectId === projId) {
        setActiveProjectId(remaining[0]?.id || '');
      }
      return remaining;
    });
    void deletePermanentProject(projId);
    deleteProjectOnServer(projId);
    if (user) void deleteProjectFromFirestore(projId, user.uid).catch(() => {});
  };

  const handleExportProjectJson = (proj: VideoProject) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.replace(/[^a-zA-Z0-9]+/g, '_')}.natton.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCharacter = (char: CharacterProfile) => {
    const withOwner = { ...char, ownerId: user?.uid || 'local' };
    setCharacters((prev) => [withOwner, ...prev]);
    if (user) void saveCharacterToFirestore(withOwner, user.uid).catch(() => {});
  };

  const handleToggleCharacterLock = (charId: string) => {
    setCharacters((prev) =>
      prev.map((c) => {
        if (c.id !== charId) return c;
        const updated = { ...c, isLocked: !c.isLocked };
        if (user && updated.ownerId === user.uid) {
          void saveCharacterToFirestore(updated, user.uid).catch(() => {});
        }
        return updated;
      })
    );
  };

  const handleCreateCourseSeries = async (params: {
    title: string;
    mode: 'course' | 'series';
    ageGroup: AgeGroup;
    language: VideoLanguage;
    characterId: string;
    narratorVoice: VoiceStyle;
    lessonTitles: string[];
  }) => {
    const courseId = `course_${Date.now()}`;
    const newCourse: CourseSeries = {
      id: courseId,
      title: params.title,
      mode: params.mode,
      ageGroup: params.ageGroup,
      language: params.language,
      characterId: params.characterId,
      narratorVoice: params.narratorVoice,
      lessonTitles: params.lessonTitles,
      projectIds: [],
      ownerId: user?.uid || 'local',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCourses((prev) => [newCourse, ...prev]);
    if (user) void saveCourseToFirestore(newCourse, user.uid).catch(() => {});

    for (let i = 0; i < params.lessonTitles.length; i++) {
      const lessonTitle = params.lessonTitles[i];
      await buildAndRenderProject({
        pName: `${params.title} - ${lessonTitle}`,
        pTopic: lessonTitle,
        pAge: params.ageGroup,
        pLang: params.language,
        pDur: 30,
        pRatio: '16:9',
        pRes: '720p',
        pFps: 24,
        pCharId: params.characterId,
        pVoice: params.narratorVoice,
        pTemplateId: params.mode === 'course' ? 'tpl-course-intro' : 'tpl-ai-adventure',
        courseId,
        seriesName: params.title,
        episodeNumber: i + 1,
        startRender: true,
        navigateToTimeline: i === 0,
      });
    }
  };

  const handleUseTemplate = (tpl: VideoTemplate) => {
    setTemplateId(tpl.id);
    setTopic(tpl.sampleTopic);
    setProjectName(tpl.title);
    setDurationSec(tpl.defaultDurationSec);
    setAspectRatio(tpl.defaultAspectRatio);
    setSelectedCharacterId(tpl.recommendedCharacterId);
    const char = characters.find((c) => c.id === tpl.recommendedCharacterId);
    if (char) setVoiceStyle(char.voiceStyle);
    setActiveTab('create');
  };

  const handleControlJob = async (
    jobId: string,
    action: 'pause' | 'resume' | 'cancel' | 'retry'
  ) => {
    if (jobId.startsWith('browser_job_')) {
      return;
    }
    const res = await fetch(`/api/jobs/${jobId}/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    if (res?.ok) {
      const updated = (await res.json()) as RenderJobState;
      setJobs((prev) => prev.map((j) => (j.jobId === jobId ? updated : j)));
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'create', label: 'Create Video', icon: Plus },
    { id: 'characters', label: 'Character Studio', icon: Users },
    { id: 'timeline', label: 'Timeline Editor', icon: Layers },
    { id: 'courses', label: 'Courses & Series', icon: BookOpen },
    { id: 'templates', label: 'Templates (15)', icon: LayoutTemplate },
    { id: 'media', label: 'Voices & Brand Kit', icon: Volume2 },
    { id: 'queue', label: 'Render Queue', icon: Film },
    { id: 'admin', label: 'Admin Panel', icon: Settings },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || 'Studio';

  return (
    <div className="min-h-screen flex bg-[#F5FAFD] text-[#071B4D] overflow-x-hidden">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#071B4D]/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden lg:flex'
        } w-64 shrink-0 flex-col bg-[#071B4D] text-white border-r border-[#0B245C]`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="bg-white rounded-lg px-3 py-2 w-full flex items-center justify-center">
            <img
              src={NATTON_BRAND_LOGO_URL}
              alt="NATTON SkillX Junior"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-white/80 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#25B9E6]/20 text-white border border-[#25B9E6]/40'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#25B9E6]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-300 space-y-2">
          <p className="font-semibold text-[#20C5D8]">Active Character Lock</p>
          <div className="flex items-center gap-2.5 bg-[#0B245C] rounded-lg p-2">
            <img
              src={activeCharacter.referenceImage}
              alt={activeCharacter.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-cover border border-[#25B9E6]"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{activeCharacter.name}</p>
              <p className="text-[11px] text-slate-300 truncate">{activeCharacter.characterCode}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb — Auth — 1 Primary Action */}
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 text-[#071B4D] shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="font-display font-bold text-[#071B4D] truncate">
                <span className="sm:hidden">NATTON Studio</span>
                <span className="hidden sm:inline">NATTON SkillX Junior Studio</span>
              </span>
              <span className="hidden md:inline text-slate-400" aria-hidden="true">/</span>
              <span className="hidden md:inline text-slate-600 font-medium truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {authReady && user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline text-xs font-medium text-slate-600 truncate max-w-[150px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutStudio()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  void signInWithGoogle().catch((err) => {
                    setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
                  });
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg text-[#071B4D] hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="sm:hidden">Sync</span>
                <span className="hidden sm:inline">Sign In to Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors whitespace-nowrap shrink-0"
            >
              <Video className="w-3.5 h-3.5" />
              <span className="sm:hidden">Create</span>
              <span className="hidden sm:inline">CREATE MY VIDEO</span>
            </button>
          </div>
        </header>

        {/* Studio Notifications */}
        {(studioMessage || authError) && (
          <div className="px-4 sm:px-6 pt-4">
            <div className="bg-white border border-[#25B9E6] rounded-lg px-4 py-2.5 flex items-center justify-between text-xs text-[#071B4D]">
              <span>{authError || studioMessage}</span>
              <button
                type="button"
                onClick={() => {
                  setStudioMessage('');
                  setAuthError('');
                }}
                className="text-slate-400 hover:text-[#071B4D]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Active View Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              {/* Hero Workspace Banner */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-3">
                  <p className="text-xs font-semibold text-[#20C5D8]">
                    NATTON Junior Future Learning World
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#071B4D] text-balance">
                    Educational AI Video Studio Built for Consistent Child-Safe Storytelling
                  </h1>
                  <p className="text-sm text-slate-600 max-w-2xl">
                    Unlimited project generation — subject to available processing resources. Create 30-second Reels, 5-minute lessons, or full multi-episode courses in English and Kannada with locked character continuity and real FFmpeg MP4 rendering.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('create')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4" />
                      CREATE MY VIDEO
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('characters')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-200 text-[#071B4D] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Character Studio
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="rounded-xl overflow-hidden border border-slate-200 aspect-video bg-[#071B4D]">
                    <img
                      src="/src/assets/images/env_future_classroom_1797585183620.jpg"
                      alt="NATTON Junior Future Learning Classroom"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[
                  { label: 'Total Projects', val: stats.totalProjects },
                  { label: 'Videos Generated', val: stats.videosGenerated },
                  { label: 'Characters', val: stats.charactersCount },
                  { label: 'Completed Videos', val: stats.completedVideos },
                  { label: 'Processing Queue', val: stats.processingQueue },
                  { label: 'Failed Renders', val: stats.failedGenerations },
                  { label: 'Storage Used', val: stats.storageUsedLabel },
                ].map((kpi, idx) => (
                  <div
                    key={kpi.label}
                    className={`bg-white border border-slate-200 rounded-xl p-4 ${
                      idx === 6 ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  >
                    <p className="text-xs text-slate-500 truncate">{kpi.label}</p>
                    <p className="font-display text-xl font-bold text-[#071B4D] mt-1 tabular-nums">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Cross-Device Responsive Video Gallery */}
              <VideoGallerySection
                projects={projects}
                characters={characters}
                jobs={jobs}
                onWatchVideo={(proj) => {
                  unlockStudioAudioContext();
                  setActiveProjectId(proj.id);
                  setWatchProjectId(proj.id);
                }}
                onOpenTimeline={(proj) => {
                  setActiveProjectId(proj.id);
                  setActiveSceneIndex(0);
                  setActiveTab('timeline');
                }}
                onCreateNew={() => setActiveTab('create')}
                onRenameProject={(proj) => {
                  const next = window.prompt('Rename project:', proj.name);
                  if (next && next.trim()) {
                    const renamed: VideoProject = {
                      ...proj,
                      name: next.trim().slice(0, 140),
                      updatedAt: new Date().toISOString(),
                    };
                    setProjects((prev) =>
                      prev.map((item) => (item.id === proj.id ? renamed : item))
                    );
                    void savePermanentProject(renamed);
                    syncProjectToServer(renamed);
                    if (user && renamed.ownerId === user.uid) {
                      void updateProjectMetadataInFirestore(proj.id, {
                        name: renamed.name,
                      }).catch(() => {});
                    }
                  }
                }}
                onDuplicateProject={handleDuplicateProject}
                onExportJson={handleExportProjectJson}
                onDeleteProject={handleDeleteProject}
                onPrepareMp4OnDevice={(proj) => {
                  unlockStudioAudioContext();
                  void hydrateProjectMp4OnThisDevice(proj);
                }}
                onNotice={(msg) => setStudioMessage(msg)}
              />
            </div>
          )}

          {activeTab === 'create' && (
            <div className="space-y-6">
              {/* Document Upload Bar: PDF, PowerPoint (PPT/PPTX), Word (DOC/DOCX) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-[#25B9E6] text-xs font-bold">
                      <FileUp className="w-4 h-4" />
                      DOCUMENT-TO-VIDEO STUDIO (PDF · PPT / PPTX · WORD DOC / DOCX)
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#071B4D] mt-0.5">
                      Upload Lesson Document — Generate Automatically or Customize Manually
                    </h2>
                    <p className="text-xs text-slate-600">
                      Upload a PDF, PowerPoint presentation, or Word document to extract slides and key concepts into a talking two-way cartoon video.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] cursor-pointer transition-colors whitespace-nowrap shrink-0">
                    {isParsingDoc ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileUp className="w-4 h-4 text-[#25B9E6]" />
                    )}
                    {isParsingDoc ? 'Reading Document...' : 'Upload PDF / PPT / Word'}
                    <input
                      type="file"
                      accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,.md"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        void handleDocumentUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {docError && (
                  <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {docError}
                  </p>
                )}

                {parsedDoc && (
                  <div className="bg-[#F5FAFD] border border-[#25B9E6]/50 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#071B4D] text-[#25B9E6] shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#071B4D] truncate">
                          [{parsedDoc.fileType}] {parsedDoc.fileName}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {parsedDoc.pageOrSlideCount} pages/slides · {parsedDoc.sections.length} structured lesson scenes · {parsedDoc.wordCount} words extracted
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => void runAutoCreate(parsedDoc)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8] disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Auto Generate from Document
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setParsedDoc(null);
                          setManualOutlineText('');
                        }}
                        className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      >
                        Clear File
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Manual Mode Generator */}
                <form
                  onSubmit={handleGenerateVideo}
                  className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="border-b border-slate-100 pb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-[#F47B32] text-xs font-bold mb-1">
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        MANUAL CREATE MODE
                      </div>
                      <h2 className="font-display text-xl font-bold text-[#071B4D]">
                        Customize Script, Characters, Format & Voice Manually
                      </h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Educational Topic
                      </label>
                      <input
                        required
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g. What is Artificial Intelligence?"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Manual Lesson Points / Script Outline (Optional — auto-filled when uploading PDF/PPT/Word)
                      </label>
                      <textarea
                        rows={4}
                        value={manualOutlineText}
                        onChange={(e) => setManualOutlineText(e.target.value)}
                        placeholder={'Write manual sections or edit extracted PDF/PPT/Word text here:\n## Slide 1: What is Solar Energy?\nSunlight can be captured by solar panels to power homes cleanly.'}
                        className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6] font-mono"
                      />
                    </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Project Name
                    </label>
                    <input
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Template Style
                    </label>
                    <select
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {VIDEO_TEMPLATES.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Target Age / Level
                    </label>
                    <select
                      value={ageGroup}
                      onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="4-6">Age 4–6 (Simple Everyday Examples)</option>
                      <option value="7-9">Age 7–9 (Curious Explorers)</option>
                      <option value="10-12">Age 10–12 (Guided Logic)</option>
                      <option value="13-15">Age 13–15 (Applied STEM)</option>
                      <option value="Beginner">Beginner Track</option>
                      <option value="Intermediate">Intermediate Track</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Narration & Subtitle Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as VideoLanguage)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="English">English</option>
                      <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                      <option value="English + Kannada">English + Kannada (Bilingual)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Locked Character Reference
                    </label>
                    <select
                      value={selectedCharacterId}
                      onChange={(e) => setSelectedCharacterId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.isLocked ? '(Locked)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Narrator Voice
                    </label>
                    <select
                      value={voiceStyle}
                      onChange={(e) => setVoiceStyle(e.target.value as VoiceStyle)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {VOICE_LIBRARY.map((v) => (
                        <option key={v.id} value={v.name}>{v.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#071B4D] mb-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={twoWayDialogueEnabled}
                        onChange={(e) => setTwoWayDialogueEnabled(e.target.checked)}
                        className="accent-[#25B9E6]"
                      />
                      Two-Way Character Dialogue (Co-Host)
                    </label>
                    <select
                      value={secondaryCharacterId}
                      disabled={!twoWayDialogueEnabled}
                      onChange={(e) => setSecondaryCharacterId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                    >
                      {characters
                        .filter((c) => c.id !== selectedCharacterId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Co-Host: {c.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Video Duration
                    </label>
                    <div className="flex gap-2">
                      {!customDurationMode ? (
                        <select
                          value={durationSec}
                          onChange={(e) => setDurationSec(Number(e.target.value))}
                          className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white tabular-nums"
                        >
                          {DURATION_PRESETS.map((d) => (
                            <option key={d.sec} value={d.sec}>{d.label}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="number"
                          min={15}
                          max={1800}
                          value={durationSec}
                          onChange={(e) => setDurationSec(Math.max(15, Number(e.target.value) || 30))}
                          className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setCustomDurationMode((v) => !v)}
                        className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {customDurationMode ? 'Presets' : 'Custom'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Format & Aspect Ratio
                    </label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="9:16">9:16 (Instagram Reels / YouTube Shorts)</option>
                      <option value="16:9">16:9 (YouTube / Website / Presentation)</option>
                      <option value="1:1">1:1 (Square Social)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Export Resolution & FPS
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value as VideoResolution)}
                        className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="720p">720p HD (Fast)</option>
                        <option value="1080p">1080p Full HD</option>
                        <option value="4K">4K Ready</option>
                      </select>
                      <select
                        value={fps}
                        onChange={(e) => setFps(Number(e.target.value))}
                        className="w-24 px-2 py-2 text-sm border border-slate-200 rounded-lg bg-white tabular-nums"
                      >
                        <option value={24}>24 FPS</option>
                        <option value={25}>25 FPS</option>
                        <option value={30}>30 FPS</option>
                        <option value={60}>60 FPS</option>
                      </select>
                    </div>
                  </div>
                </div>

                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-semibold text-[#071B4D]">Manual Output Option:</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="manualStepMode"
                          checked={manualStepMode === 'render_now'}
                          onChange={() => setManualStepMode('render_now')}
                          className="accent-[#F47B32]"
                        />
                        <span>Generate & Render Video Now</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="manualStepMode"
                          checked={manualStepMode === 'edit_script_first'}
                          onChange={() => setManualStepMode('edit_script_first')}
                          className="accent-[#25B9E6]"
                        />
                        <span>Create Script First (Edit Scenes Manually Before Render)</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <p className="text-xs text-slate-500">
                        Unlimited project generation — subject to available processing resources.
                      </p>
                      <button
                        type="submit"
                        disabled={isGenerating}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] disabled:opacity-60 transition-colors"
                      >
                        <Video className="w-4 h-4" />
                        {isGenerating
                          ? 'Preparing Pipeline...'
                          : manualStepMode === 'edit_script_first'
                            ? 'CREATE MANUAL SCRIPT'
                            : 'GENERATE VIDEO (MANUAL)'}
                      </button>
                    </div>
                  </div>
                </form>

                {/* AUTO CREATE One-Input Panel */}
                <div className="lg:col-span-4 space-y-5">
                  <form
                    onSubmit={handleAutoCreate}
                    className="bg-[#071B4D] text-white rounded-xl p-6 space-y-4"
                  >
                    <div className="flex items-center gap-2 text-[#25B9E6]">
                      <Sparkles className="w-4 h-4" />
                      <span className="text-xs font-bold tracking-wide">AUTOMATIC CREATE MODE</span>
                    </div>
                    <h3 className="font-display text-lg font-bold">
                      {parsedDoc
                        ? 'Auto Generate from Uploaded Document or Topic'
                        : 'Enter One Topic — Studio Decides Everything'}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Automatically selects the script, two-way cartoon hosts, voices, lip-sync, subtitles, NATTON intro/outro, and renders the MP4.
                    </p>
                    <input
                      required={!parsedDoc}
                      value={autoTopic}
                      onChange={(e) => setAutoTopic(e.target.value)}
                      placeholder="e.g. What is AI?"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white text-[#071B4D] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isGenerating}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8] transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      {parsedDoc ? 'AUTO CREATE FROM DOCUMENT' : 'AUTO CREATE VIDEO'}
                    </button>
                  </form>

                  {/* Active Cast Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#071B4D]">
                      Selected Cast Continuity
                    </h4>
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          (characters.find((c) => c.id === selectedCharacterId) || characters[0])
                            .referenceImage
                        }
                        alt="Selected character"
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover border border-[#25B9E6]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#071B4D] truncate">
                          {(characters.find((c) => c.id === selectedCharacterId) || characters[0]).name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {(characters.find((c) => c.id === selectedCharacterId) || characters[0]).characterCode}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'characters' && (
            <CharacterStudioView
              characters={characters}
              selectedCharacterId={selectedCharacterId}
              onSelectCharacter={(id) => {
                setSelectedCharacterId(id);
                const c = characters.find((ch) => ch.id === id);
                if (c) setVoiceStyle(c.voiceStyle);
              }}
              onSaveCharacter={handleSaveCharacter}
              onToggleLock={handleToggleCharacterLock}
            />
          )}

          {activeTab === 'timeline' && activeProject && (
            <TimelineEditorView
              project={activeProject}
              character={activeCharacter}
              secondaryCharacter={activeSecondaryCharacter}
              allCharacters={characters}
              brandSettings={brandSettings}
              renderJob={activeJob}
              activeSceneIndex={activeSceneIndex}
              onSelectScene={setActiveSceneIndex}
              onUpdateProject={handleUpdateProject}
              onUpdateScene={handleUpdateScene}
              onReorderScenes={handleReorderScenes}
              onRegenerateSingleScene={(idx) => void handleRegenerateSingleScene(idx)}
              onRenderFullVideo={() => void handleRenderActiveProject()}
              isRegeneratingScene={isRegeneratingScene}
            />
          )}

          {(activeTab === 'courses' || activeTab === 'templates') && (
            <CoursesAndTemplatesView
              mode={activeTab}
              characters={characters}
              courses={courses}
              onCreateCourseSeries={(p) => void handleCreateCourseSeries(p)}
              onUseTemplate={handleUseTemplate}
            />
          )}

          {(activeTab === 'media' || activeTab === 'queue' || activeTab === 'admin') && (
            <AdminAndEnginesView
              activeSection={activeTab}
              jobs={jobs}
              capabilities={capabilities}
              providers={providers}
              brandSettings={brandSettings}
              isAdminUser={isAdminUser}
              userEmail={user?.email || null}
              onControlJob={(id, act) => void handleControlJob(id, act)}
              onToggleProvider={(key) => {
                setProviders((prev) =>
                  prev.map((p) => {
                    if (p.providerKey !== key) return p;
                    const updated = { ...p, enabled: !p.enabled };
                    if (user && isAdminUser) {
                      void saveProviderToFirestore(updated, user.uid).catch(() => {});
                    }
                    return updated;
                  })
                );
              }}
              onUpdateProviderEndpoint={(key, url) => {
                setProviders((prev) =>
                  prev.map((p) => (p.providerKey === key ? { ...p, endpointUrl: url } : p))
                );
              }}
              onSaveBrandSettings={(next) => {
                setBrandSettings(next);
                if (user && isAdminUser) {
                  void saveBrandSettingsToFirestore(next, user.uid).catch(() => {});
                }
              }}
              onWatchJobProject={(projId) => {
                const match = projects.find((p) => p.id === projId);
                if (match) {
                  unlockStudioAudioContext();
                  setActiveProjectId(match.id);
                  setWatchProjectId(match.id);
                }
              }}
            />
          )}
        </main>
      </div>

      {watchProject && (() => {
        const wChar = characters.find((c) => c.id === watchProject.characterId) || characters[0];
        const wSecChar = watchProject.twoWayDialogueEnabled
          ? characters.find((c) => c.id === watchProject.secondaryCharacterId && c.id !== wChar.id) ||
            characters.find((c) => c.id !== wChar.id)
          : undefined;
        const wJob =
          jobs.find(
            (j) =>
              j.projectId === watchProject.id ||
              (watchProject.renderJobId && j.jobId === watchProject.renderJobId)
          ) || null;
        return (
          <VideoWatchModal
            project={watchProject}
            character={wChar}
            secondaryCharacter={wSecChar}
            brandSettings={brandSettings}
            renderJob={wJob}
            onClose={() => setWatchProjectId('')}
            onOpenTimeline={() => {
              setActiveProjectId(watchProject.id);
              setActiveSceneIndex(0);
              setWatchProjectId('');
              setActiveTab('timeline');
            }}
            onPrepareMp4={() => {
              unlockStudioAudioContext();
              void hydrateProjectMp4OnThisDevice(watchProject);
            }}
          />
        );
      })()}
    </div>
  );
}
