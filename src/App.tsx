import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookCheck,
  BookOpen,
  Cloud,
  FileText,
  FileUp,
  Film,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Play,
  Plus,
  Presentation,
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
import { PptAssignmentBuilderView } from './components/PptAssignmentBuilderView.tsx';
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
  deleteHomeworkPackLocal,
  deletePermanentProject,
  isProjectDeleted,
  loadAllPermanentVideoJobs,
  loadHomeworkBankLocal,
  loadPermanentProjects,
  saveHomeworkPackLocal,
  savePermanentProject,
  savePermanentVideoBlob,
  unmarkProjectDeleted,
} from './lib/localVideoArchive.ts';
import {
  downloadStudyDeckPdf,
  downloadStudyDeckPptx,
} from './lib/homeworkExporter.ts';
import {
  buildOutputFileName,
  ensureStudyDeckFields,
  generateChapterHomeworkPack,
  generateContinuousVideoFromPpt,
  generateScenePlan,
  parseSubTopicsInput,
  type DocumentSourceSection,
  type PreviousLessonContext,
} from './lib/promptEngine.ts';
import {
  hydrateCharacterWithLatestMascots,
  normalizeCharacterId,
  resolveEnvironmentUrl,
  selectTeacherStudentMascotPair,
} from './lib/mascotHelper.ts';
import {
  deleteHomeworkPackFromFirestore,
  deleteProjectFromFirestore,
  fetchUserCharacters,
  fetchUserCourses,
  fetchUserHomeworkPacks,
  fetchUserProjects,
  saveBrandSettingsToFirestore,
  saveCharacterToFirestore,
  saveCourseToFirestore,
  saveHomeworkPackToFirestore,
  saveProjectToFirestore,
  saveProviderToFirestore,
  syncScenesToFirestore,
  updateHomeworkStatusInFirestore,
  updateProjectMetadataInFirestore,
  updateProjectStatusInFirestore,
} from './lib/studioStore.ts';
import type {
  AgeGroup,
  AspectRatio,
  BrandSettings,
  CharacterProfile,
  CourseSeries,
  GroundedResearchPayload,
  HardwareCapabilities,
  HomeworkPack,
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
  | 'ppt_builder'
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

function normalizeLegacyProjectAssets(proj: VideoProject): VideoProject {
  const normalizedCharId = normalizeCharacterId(proj.characterId);
  const normalizedSecId = proj.secondaryCharacterId
    ? normalizeCharacterId(proj.secondaryCharacterId)
    : undefined;
  const charMatch =
    DEFAULT_CHARACTERS.find((c) => c.id === normalizedCharId) || DEFAULT_CHARACTERS[0];
  return {
    ...proj,
    characterId: normalizedCharId,
    ...(normalizedSecId ? { secondaryCharacterId: normalizedSecId } : {}),
    scenes: (proj.scenes || []).map((s) => ({
      ...s,
      environmentImage: resolveEnvironmentUrl(s.environmentImage),
      characterImage:
        s.characterImage &&
        !s.characterImage.includes('mascot_junior_robot') &&
        !s.characterImage.includes('char_')
          ? s.characterImage
          : charMatch.referenceImage,
    })),
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [adminToken, setAdminToken] = useState<string>('');
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [adminGoogleUnlocked, setAdminGoogleUnlocked] = useState<boolean>(false);

  // Studio Domain State
  const [characters, setCharacters] = useState<CharacterProfile[]>(DEFAULT_CHARACTERS);
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [courses, setCourses] = useState<CourseSeries[]>([]);
  const [homeworkPacks, setHomeworkPacks] = useState<HomeworkPack[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [watchProjectId, setWatchProjectId] = useState<string>('');
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(0);

  // Render Jobs & System Hardware
  const [jobs, setJobs] = useState<RenderJobState[]>([]);
  const [capabilities, setCapabilities] = useState<HardwareCapabilities | null>(null);
  const [providers, setProviders] = useState<VideoProviderConfig[]>(DEFAULT_PROVIDERS);
  const [brandSettings, setBrandSettings] = useState<BrandSettings>(DEFAULT_BRAND_SETTINGS);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingPpt, setIsGeneratingPpt] = useState(false);
  const [activePptPackId, setActivePptPackId] = useState<string>('');
  const [isRegeneratingScene, setIsRegeneratingScene] = useState<number | null>(null);
  const [studioMessage, setStudioMessage] = useState<string>('');
  const hydratingProjectsRef = useRef<Set<string>>(new Set());
  const homeworkPacksRef = useRef<HomeworkPack[]>([]);

  useEffect(() => {
    homeworkPacksRef.current = homeworkPacks;
  }, [homeworkPacks]);

  // Create Video Form State
  const [topic, setTopic] = useState('What is Artificial Intelligence?');
  const [subTopicsText, setSubTopicsText] = useState(
    'How AI Learns from Examples, Pattern Recognition Around Us, Safe AI Habits'
  );
  const [referenceUrlsText, setReferenceUrlsText] = useState('');
  const [previousProjectId, setPreviousProjectId] = useState<string>('');
  const [autoMatchMascots, setAutoMatchMascots] = useState<boolean>(true);
  const [projectName, setProjectName] = useState('What is Artificial Intelligence');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('7-9');
  const [language, setLanguage] = useState<VideoLanguage>('English');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [customDurationMode, setCustomDurationMode] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [fps, setFps] = useState<number>(24);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(DEFAULT_CHARACTERS[0].id);
  const [secondaryCharacterId, setSecondaryCharacterId] = useState<string>(DEFAULT_CHARACTERS[1].id);
  const [twoWayDialogueEnabled, setTwoWayDialogueEnabled] = useState<boolean>(true);
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>('Friendly Robot');
  const [templateId, setTemplateId] = useState<string>('tpl-what-is-ai');
  const [autoTopic, setAutoTopic] = useState('What is Artificial Intelligence?');

  // Document Upload (PDF / PPT / Word) + Manual vs Automatic Options
  const [parsedDoc, setParsedDoc] = useState<ParsedDocument | null>(null);
  const [isParsingDoc, setIsParsingDoc] = useState(false);
  const [docError, setDocError] = useState('');
  const [manualOutlineText, setManualOutlineText] = useState('');
  const [manualStepMode, setManualStepMode] = useState<'render_now' | 'edit_script_first'>('render_now');

  const isAdminUser = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  const mascotMatchPreview = useMemo(
    () => selectTeacherStudentMascotPair(topic, parseSubTopicsInput(subTopicsText), ageGroup),
    [topic, subTopicsText, ageGroup]
  );

  useEffect(() => {
    if (!autoMatchMascots) return;
    setSelectedCharacterId(mascotMatchPreview.primaryId);
    setSecondaryCharacterId(mascotMatchPreview.secondaryId);
    setTwoWayDialogueEnabled(true);
    const matchedTeacher = DEFAULT_CHARACTERS.find((c) => c.id === mascotMatchPreview.primaryId);
    if (matchedTeacher) {
      setVoiceStyle(matchedTeacher.voiceStyle);
    }
  }, [autoMatchMascots, mascotMatchPreview]);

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

  const syncHomeworkToServer = (homeworkPack: HomeworkPack) => {
    void fetch('/api/homework', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ homeworkPack }),
    }).catch(() => {});
  };

  const handleAdminLogin = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const attemptLogin = async (): Promise<Response> =>
      fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

    try {
      let res = await attemptLogin();
      let contentType = res.headers.get('content-type') || '';

      // Retry briefly if dev/preview backend is restarting or cold-starting
      for (let retry = 0; retry < 2; retry++) {
        const isTransient =
          !contentType.includes('application/json') &&
          (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504);
        if (!isTransient) break;
        await new Promise((resolve) => setTimeout(resolve, 750 * (retry + 1)));
        res = await attemptLogin();
        contentType = res.headers.get('content-type') || '';
      }

      if (!contentType.includes('application/json')) {
        const isStaticSharedHost =
          typeof window !== 'undefined' && window.location.hostname.startsWith('ais-pre-');
        return {
          ok: false,
          error: isStaticSharedHost
            ? `Shared static preview host does not run the server login API (HTTP ${res.status}). Click "Unlock with Verified Google Admin" below or use your Development App URL.`
            : `Admin login service is unavailable on this host (HTTP ${res.status}). Wait a moment if the server is restarting, or use Verified Google Admin below.`,
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        return {
          ok: false,
          error: data.error || `Admin login failed (HTTP ${res.status}).`,
        };
      }
      setAdminToken(data.token);
      setAdminUsername(data.username || username.trim());
      setAdminGoogleUnlocked(false);
      setStudioMessage('Signed in to Admin Panel.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach Admin authentication service.' };
    }
  };

  const handleAdminGoogleUnlock = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      let current = user;
      if (!current) {
        try {
          sessionStorage.setItem('natton_admin_redirect_unlock', '1');
        } catch {
          // Ignore storage restrictions
        }
        current = await signInWithGoogle();
      }
      if (!current) {
        return { ok: false, error: 'Redirecting to Google Sign-In...' };
      }
      try {
        sessionStorage.removeItem('natton_admin_redirect_unlock');
      } catch {
        // Ignore storage restrictions
      }
      const matchesAdmin = Boolean(
        current.emailVerified &&
          current.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
      );
      if (!matchesAdmin) {
        return {
          ok: false,
          error: `Signed in as ${current.email || 'unknown user'}. Please sign in with ${BOOTSTRAP_ADMIN_EMAIL} to unlock Admin Panel.`,
        };
      }
      setAdminGoogleUnlocked(true);
      setStudioMessage('Unlocked Admin Panel via verified Google Admin account.');
      return { ok: true };
    } catch (err) {
      try {
        sessionStorage.removeItem('natton_admin_redirect_unlock');
      } catch {
        // Ignore storage restrictions
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to verify Google Admin account.',
      };
    }
  };

  const handleAdminLogout = async (): Promise<void> => {
    const currentToken = adminToken;
    setAdminToken('');
    setAdminUsername(null);
    setAdminGoogleUnlocked(false);
    if (currentToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}` },
      }).catch(() => {});
    }
    setStudioMessage('Signed out of Admin Panel.');
  };

  const updateHomeworkOnServer = (homeworkId: string, patch: { completedForNextDay?: boolean }) => {
    if (!adminToken) return;
    void fetch(`/api/homework/${encodeURIComponent(homeworkId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(patch),
    })
      .then((res) => {
        if (res.status === 401) {
          setAdminToken('');
          setAdminUsername(null);
          setStudioMessage('Admin session expired. Please sign in to Admin Panel.');
        }
      })
      .catch(() => {});
  };

  const deleteHomeworkOnServer = (homeworkId: string) => {
    if (!adminToken) return;
    void fetch(`/api/homework/${encodeURIComponent(homeworkId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    })
      .then((res) => {
        if (res.status === 401) {
          setAdminToken('');
          setAdminUsername(null);
          setStudioMessage('Admin session expired. Please sign in to Admin Panel.');
        }
      })
      .catch(() => {});
  };

  const ensureHomeworkForCompletedProject = (proj: VideoProject): HomeworkPack => {
    const existing = homeworkPacksRef.current.find(
      (h) => h.id === proj.homeworkId || h.projectId === proj.id
    );
    if (existing) {
      const hydrated = ensureStudyDeckFields(existing);
      if (hydrated !== existing) {
        homeworkPacksRef.current = homeworkPacksRef.current.map((h) =>
          h.id === hydrated.id ? hydrated : h
        );
        setHomeworkPacks((prev) => prev.map((h) => (h.id === hydrated.id ? hydrated : h)));
        saveHomeworkPackLocal(hydrated);
        syncHomeworkToServer(hydrated);
        if (user) {
          void saveHomeworkPackToFirestore(hydrated, user.uid).catch(() => {});
        }
      }
      return hydrated;
    }

    const char = characters.find((c) => c.id === proj.characterId) || characters[0];
    const secChar =
      characters.find((c) => c.id === proj.secondaryCharacterId && c.id !== char.id) ||
      characters.find((c) => c.id !== char.id) ||
      characters[1];

    const generated = generateChapterHomeworkPack({
      projectId: proj.id,
      projectName: proj.name || proj.topic,
      mainTopic: proj.topic,
      subTopics: proj.subTopics || [],
      previousLesson: proj.previousTopic
        ? { id: proj.previousProjectId, topic: proj.previousTopic }
        : undefined,
      teacherName: char.name.split('(')[0].trim(),
      studentName: secChar?.name.split('(')[0].trim() || 'Anaya',
      ageGroup: proj.ageGroup,
      language: proj.language,
    });
    homeworkPacksRef.current = [
      generated,
      ...homeworkPacksRef.current.filter((h) => h.id !== generated.id),
    ];
    setHomeworkPacks((prev) => [generated, ...prev.filter((h) => h.id !== generated.id)]);
    saveHomeworkPackLocal(generated);
    syncHomeworkToServer(generated);
    if (user) {
      void saveHomeworkPackToFirestore(generated, user.uid).catch(() => {});
    }
    return generated;
  };

  const handleDownloadStudyPack = async (
    proj: VideoProject,
    format: 'pptx' | 'pdf'
  ): Promise<void> => {
    const pack = ensureHomeworkForCompletedProject(proj);
    if (format === 'pptx') {
      await downloadStudyDeckPptx(pack, true);
      setStudioMessage(
        `Downloaded PowerPoint (.pptx) for "${proj.name}" with chapter notes, fresh quiz & blanks, Fun Fact, and Classroom Activity!`
      );
    } else {
      downloadStudyDeckPdf(pack, true);
      setStudioMessage(
        `Downloaded Study Companion PDF for "${proj.name}" with chapter notes, fresh quiz & blanks, Fun Fact, and Classroom Activity!`
      );
    }
  };

  const hydrateProjectMp4OnThisDevice = async (proj: VideoProject): Promise<RenderJobState | null> => {
    if (!proj || proj.scenes.length === 0 || hydratingProjectsRef.current.has(proj.id)) {
      return null;
    }
    hydratingProjectsRef.current.add(proj.id);
    const char = characters.find((c) => c.id === proj.characterId) || DEFAULT_CHARACTERS[0];
    const secChar = proj.twoWayDialogueEnabled
      ? characters.find((c) => c.id === proj.secondaryCharacterId) || DEFAULT_CHARACTERS[1]
      : undefined;

    try {
      return await new Promise<RenderJobState | null>((resolve) => {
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
                  if (updatedState.status === 'Completed') {
                    ensureHomeworkForCompletedProject(nextItem);
                  }
                  return nextItem;
                })
              );
              if (!settled) {
                settled = true;
                resolve(updatedState);
              }
            }
          },
        }).catch(() => {
          if (!settled) {
            settled = true;
            resolve(null);
          }
        });
      });
    } finally {
      hydratingProjectsRef.current.delete(proj.id);
    }
  };

  // Load permanent saved projects/videos + server cross-device manifest + starter demo if empty
  useEffect(() => {
    void (async () => {
      try {
        const [savedProjects, savedVideoJobs, capRes, jobsRes, serverProjRes, serverHwRes] = await Promise.all([
          loadPermanentProjects(),
          loadAllPermanentVideoJobs(),
          fetch('/api/system/capabilities').catch(() => null),
          fetch('/api/jobs').catch(() => null),
          fetch('/api/projects').catch(() => null),
          fetch('/api/homework').catch(() => null),
        ]);

        const localHw = loadHomeworkBankLocal();
        let serverHw: HomeworkPack[] = [];
        if (serverHwRes?.ok) {
          const hwData = (await serverHwRes.json()) as { homeworkPacks?: HomeworkPack[] };
          serverHw = Array.isArray(hwData.homeworkPacks) ? hwData.homeworkPacks : [];
        }
        const hwMap = new Map<string, HomeworkPack>();
        for (const lh of localHw) hwMap.set(lh.id, lh);
        for (const sh of serverHw) {
          const prev = hwMap.get(sh.id);
          if (!prev || (sh.updatedAt || '') >= (prev.updatedAt || '')) {
            hwMap.set(sh.id, sh);
            saveHomeworkPackLocal(sh);
          }
        }
        const mergedHw = Array.from(hwMap.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );
        if (mergedHw.length > 0) {
          setHomeworkPacks(mergedHw);
        }

        if (capRes?.ok) {
          setCapabilities((await capRes.json()) as HardwareCapabilities);
        } else {
          setCapabilities(getBrowserHardwareCapabilities());
        }

        let serverJobs: RenderJobState[] = [];
        if (jobsRes?.ok) {
          const data = (await jobsRes.json()) as { jobs: RenderJobState[] };
          const rawJobs = (data.jobs || []).filter((j) => !isProjectDeleted(j.projectId));
          serverJobs = await Promise.all(
            rawJobs.map(async (sj) => {
              if (sj.status === 'Completed' && sj.mp4Url && sj.mp4Url.startsWith('/api/jobs/')) {
                const head = await fetch(sj.mp4Url, { method: 'HEAD' }).catch(() => null);
                if (!head?.ok) {
                  return { ...sj, mp4Url: undefined };
                }
              }
              return sj;
            })
          );
        }

        let serverProjectsList: VideoProject[] = [];
        if (serverProjRes?.ok) {
          const pData = (await serverProjRes.json()) as { projects: VideoProject[] };
          serverProjectsList = (pData.projects || []).filter(
            (p) => p && typeof p.id === 'string' && !isProjectDeleted(p.id)
          );
        }

        // Merge saved permanent IndexedDB video jobs with live server jobs (preferring verified reachable mp4Url)
        const jobMap = new Map<string, RenderJobState>();
        for (const sj of savedVideoJobs) {
          jobMap.set(sj.projectId, sj);
        }
        for (const srv of serverJobs) {
          const existing = jobMap.get(srv.projectId);
          if (!existing || (srv.status === 'Completed' && Boolean(srv.mp4Url)) || !existing.mp4Url) {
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
          combinedProjMap.set(sp.id, normalizeLegacyProjectAssets(sp));
        }
        for (const srvProj of serverProjectsList) {
          const normalizedSrv = normalizeLegacyProjectAssets(srvProj);
          const prev = combinedProjMap.get(normalizedSrv.id);
          if (!prev || (normalizedSrv.updatedAt || '') >= (prev.updatedAt || '')) {
            combinedProjMap.set(normalizedSrv.id, normalizedSrv);
            void savePermanentProject(normalizedSrv);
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
            aspectRatio: '16:9',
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
              aspectRatio: '16:9',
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
          aspectRatio: '16:9',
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
          const pendingRedirectUnlock =
            sessionStorage.getItem('natton_admin_redirect_unlock') === '1';
          if (pendingRedirectUnlock) {
            sessionStorage.removeItem('natton_admin_redirect_unlock');
            if (
              nextUser.emailVerified &&
              nextUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
            ) {
              setAdminGoogleUnlocked(true);
              setActiveTab('admin');
              setStudioMessage('Unlocked Admin Panel via verified Google Admin account.');
            }
          }
        } catch {
          // Ignore storage restrictions
        }
        try {
          const [remoteChars, remoteProjectsRaw, remoteCourses, remoteHomeworkPacks, localProjects, localJobs] = await Promise.all([
            fetchUserCharacters(nextUser.uid),
            fetchUserProjects(nextUser.uid),
            fetchUserCourses(nextUser.uid),
            fetchUserHomeworkPacks(nextUser.uid),
            loadPermanentProjects(),
            loadAllPermanentVideoJobs(),
          ]);
          const remoteProjects = remoteProjectsRaw.filter((rp) => !isProjectDeleted(rp.id));

          // Merge local + remote Firestore homework packs cleanly across all devices
          const localHw = loadHomeworkBankLocal();
          const hwMergeMap = new Map<string, HomeworkPack>();
          for (const lh of localHw) hwMergeMap.set(lh.id, lh);
          for (const rh of remoteHomeworkPacks) {
            const prev = hwMergeMap.get(rh.id);
            if (!prev || (rh.updatedAt || '') >= (prev.updatedAt || '')) {
              hwMergeMap.set(rh.id, rh);
              saveHomeworkPackLocal(rh);
            }
          }
          for (const lh of localHw) {
            if (!remoteHomeworkPacks.some((rh) => rh.id === lh.id)) {
              void saveHomeworkPackToFirestore(lh, nextUser.uid).catch(() => {});
            }
          }
          if (hwMergeMap.size > 0) {
            setHomeworkPacks(
              Array.from(hwMergeMap.values()).sort((a, b) =>
                (b.updatedAt || '').localeCompare(a.updatedAt || '')
              )
            );
          }

          if (remoteChars.length > 0) {
            setCharacters((prev) => {
              const merged = [...DEFAULT_CHARACTERS];
              for (const rawRc of remoteChars) {
                const rc = hydrateCharacterWithLatestMascots(rawRc);
                const idx = merged.findIndex((c) => c.id === rc.id);
                if (idx >= 0) merged[idx] = { ...merged[idx], ...rc };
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
            mergedProjMap.set(lp.id, normalizeLegacyProjectAssets(lp));
          }
          for (const rawRp of remoteProjects) {
            const rp = normalizeLegacyProjectAssets(rawRp);
            const existingLocal = mergedProjMap.get(rp.id);
            const cachedJob = localJobByProj.get(rp.id);
            const hydratedRemote: VideoProject = {
              ...rp,
              ...(cachedJob ? { renderJobId: cachedJob.jobId, status: cachedJob.status } : {}),
              qualityReport: rp.qualityReport || existingLocal?.qualityReport,
              subTopics: rp.subTopics || existingLocal?.subTopics,
              previousProjectId: rp.previousProjectId || existingLocal?.previousProjectId,
              previousTopic: rp.previousTopic || existingLocal?.previousTopic,
              lessonSummary: rp.lessonSummary || existingLocal?.lessonSummary,
              homeworkId: rp.homeworkId || existingLocal?.homeworkId,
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
            // Check server jobs & confirm MP4 reachability before hydrating missing cross-device MP4s locally
            const srvRes = await fetch('/api/jobs').catch(() => null);
            const rawSrvJobs: RenderJobState[] = srvRes?.ok
              ? (((await srvRes.json()) as { jobs?: RenderJobState[] }).jobs || [])
              : [];
            const srvJobs = await Promise.all(
              rawSrvJobs.map(async (sj) => {
                if (sj.status === 'Completed' && sj.mp4Url && sj.mp4Url.startsWith('/api/jobs/')) {
                  const head = await fetch(sj.mp4Url, { method: 'HEAD' }).catch(() => null);
                  if (!head?.ok) {
                    return { ...sj, mp4Url: undefined };
                  }
                }
                return sj;
              })
            );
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

  // Cross-device focus / visibility sync so returning on mobile, tablet, or laptop pulls latest videos & homework
  useEffect(() => {
    let lastSyncMs = 0;
    const syncAcrossDevices = async () => {
      const nowMs = Date.now();
      if (nowMs - lastSyncMs < 15000) return;
      lastSyncMs = nowMs;
      try {
        const [srvProjRes, srvJobsRes, srvHwRes, remoteProjs, remoteHw] = await Promise.all([
          fetch('/api/projects').catch(() => null),
          fetch('/api/jobs').catch(() => null),
          fetch('/api/homework').catch(() => null),
          user ? fetchUserProjects(user.uid).catch(() => []) : Promise.resolve([]),
          user ? fetchUserHomeworkPacks(user.uid).catch(() => []) : Promise.resolve([]),
        ]);

        const incomingProjs: VideoProject[] = [];
        if (srvProjRes?.ok) {
          const pd = (await srvProjRes.json()) as { projects?: VideoProject[] };
          if (Array.isArray(pd.projects)) incomingProjs.push(...pd.projects);
        }
        if (remoteProjs.length > 0) incomingProjs.push(...remoteProjs);
        if (incomingProjs.length > 0) {
          setProjects((prev) => {
            const map = new Map<string, VideoProject>();
            for (const p of prev) map.set(p.id, p);
            let changed = false;
            for (const rawInc of incomingProjs) {
              if (!rawInc?.id || isProjectDeleted(rawInc.id)) continue;
              const inc = normalizeLegacyProjectAssets(rawInc);
              const existing = map.get(inc.id);
              if (!existing || (inc.updatedAt || '') > (existing.updatedAt || '')) {
                map.set(inc.id, inc);
                void savePermanentProject(inc);
                changed = true;
              }
            }
            if (!changed) return prev;
            return Array.from(map.values()).sort((a, b) =>
              (b.updatedAt || '').localeCompare(a.updatedAt || '')
            );
          });
        }

        if (srvJobsRes?.ok) {
          const jd = (await srvJobsRes.json()) as { jobs?: RenderJobState[] };
          const rawList = (jd.jobs || []).filter((j) => !isProjectDeleted(j.projectId));
          const list = await Promise.all(
            rawList.map(async (sj) => {
              if (sj.status === 'Completed' && sj.mp4Url && sj.mp4Url.startsWith('/api/jobs/')) {
                const head = await fetch(sj.mp4Url, { method: 'HEAD' }).catch(() => null);
                if (!head?.ok) {
                  return { ...sj, mp4Url: undefined };
                }
              }
              return sj;
            })
          );
          if (list.length > 0) {
            setJobs((prev) => {
              const map = new Map<string, RenderJobState>();
              for (const p of prev) map.set(p.projectId, p);
              let changed = false;
              for (const sj of list) {
                const ex = map.get(sj.projectId);
                if (
                  !ex ||
                  (sj.mp4Url && (sj.updatedAt || '') > (ex.updatedAt || '')) ||
                  (!ex.mp4Url && sj.mp4Url)
                ) {
                  map.set(sj.projectId, sj);
                  changed = true;
                }
              }
              return changed
                ? Array.from(map.values()).sort((a, b) =>
                    (b.updatedAt || '').localeCompare(a.updatedAt || '')
                  )
                : prev;
            });
          }
        }

        const incomingHw: HomeworkPack[] = [...remoteHw];
        if (srvHwRes?.ok) {
          const hd = (await srvHwRes.json()) as { homeworkPacks?: HomeworkPack[] };
          if (Array.isArray(hd.homeworkPacks)) incomingHw.push(...hd.homeworkPacks);
        }
        if (incomingHw.length > 0) {
          setHomeworkPacks((prev) => {
            const map = new Map<string, HomeworkPack>();
            for (const h of prev) map.set(h.id, h);
            let changed = false;
            for (const ih of incomingHw) {
              const ex = map.get(ih.id);
              if (!ex || (ih.updatedAt || '') > (ex.updatedAt || '')) {
                map.set(ih.id, ih);
                saveHomeworkPackLocal(ih);
                changed = true;
              }
            }
            return changed
              ? Array.from(map.values()).sort((a, b) =>
                  (b.updatedAt || '').localeCompare(a.updatedAt || '')
                )
              : prev;
          });
        }
      } catch {
        // Ignore transient offline errors
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncAcrossDevices();
      }
    };
    const onFocus = () => {
      void syncAcrossDevices();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user]);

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
              if (match.status === 'Completed') {
                ensureHomeworkForCompletedProject(updatedProj);
              }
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

  const activeLinkedHomework = useMemo(() => {
    if (!activeProject) return null;
    return (
      homeworkPacks.find(
        (h) => h.id === activeProject.homeworkId || h.projectId === activeProject.id
      ) || null
    );
  }, [homeworkPacks, activeProject]);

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
                if (updatedState.status === 'Completed') {
                  ensureHomeworkForCompletedProject(updatedProj);
                }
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
    pSubTopics?: string[];
    pReferenceUrls?: string[];
    pPreviousProjectId?: string;
    pPreviousLesson?: PreviousLessonContext;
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
    const effectiveSubs =
      params.pSubTopics && params.pSubTopics.length > 0
        ? params.pSubTopics
        : params.sourceSections?.map((s) => s.heading.trim()).filter(Boolean) || [];

    const parsedReferenceUrls = (
      params.pReferenceUrls ||
      referenceUrlsText
        .split(/[\n,\s]+/)
        .map((u) => u.trim())
        .filter((u) => /^https?:\/\//i.test(u))
    ).slice(0, 6);

    const linkedPrevProj = params.pPreviousProjectId
      ? projects.find((p) => p.id === params.pPreviousProjectId)
      : undefined;
    const previousLesson: PreviousLessonContext | undefined =
      params.pPreviousLesson ||
      (linkedPrevProj
        ? {
            id: linkedPrevProj.id,
            topic: linkedPrevProj.topic,
            subTopics: linkedPrevProj.subTopics,
            lessonSummary: linkedPrevProj.lessonSummary,
          }
        : undefined);

    setIsGenerating(true);
    setStudioMessage('Researching Google, YouTube & Web sources and writing your Classroom Script + Home Assignment...');

    try {
      let scriptData: { scenes: SceneItem[]; outputFileName: string } | null = null;
      let researchedData: GroundedResearchPayload | undefined;

      const researchPayload = {
        topic: params.pTopic,
        subTopics: effectiveSubs,
        previousLesson,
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
        referenceUrls: parsedReferenceUrls,
      };

      const researchRes = await fetch('/api/curriculum/research-and-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(researchPayload),
      }).catch(() => null);

      let researchNotice = '';
      if (researchRes) {
        const isJson = researchRes.headers.get('content-type')?.includes('application/json');
        if (researchRes.ok && isJson) {
          const payload = (await researchRes.json()) as {
            researched: GroundedResearchPayload;
            scenes: SceneItem[];
            outputFileName: string;
          };
          researchedData = payload.researched;
          scriptData = {
            scenes: payload.scenes,
            outputFileName: payload.outputFileName,
          };
        } else if (isJson && researchRes.status !== 404) {
          const errBody = (await researchRes.json().catch(() => ({}))) as { error?: string };
          researchNotice = errBody.error
            ? `Live Google Search quota/API notice (${errBody.error.slice(0, 90)}) — switched to live Wikipedia & Web curriculum fetch.`
            : 'Switched to live Wikipedia & Web curriculum fetch.';
          setStudioMessage(researchNotice);
        }
      }

      if (!scriptData) {
        const webRes = await fetch('/api/curriculum/web-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(researchPayload),
        }).catch(() => null);

        if (webRes?.ok && webRes.headers.get('content-type')?.includes('application/json')) {
          const payload = (await webRes.json()) as {
            researched: GroundedResearchPayload;
            scenes: SceneItem[];
            outputFileName: string;
          };
          researchedData = payload.researched;
          scriptData = {
            scenes: payload.scenes,
            outputFileName: payload.outputFileName,
          };
        }
      }

      if (!scriptData) {
        const scriptRes = await fetch('/api/scripts/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(researchPayload),
        }).catch(() => null);

        if (scriptRes?.ok && scriptRes.headers.get('content-type')?.includes('application/json')) {
          scriptData = (await scriptRes.json()) as {
            scenes: SceneItem[];
            outputFileName: string;
          };
        } else {
          scriptData = {
            scenes: generateScenePlan({
              topic: params.pTopic,
              subTopics: effectiveSubs,
              previousLesson,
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
      }

      const now = new Date().toISOString();
      const projId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const hwPack = generateChapterHomeworkPack({
        projectId: projId,
        projectName: params.pName || params.pTopic.slice(0, 60),
        mainTopic: params.pTopic,
        subTopics: effectiveSubs,
        previousLesson,
        teacherName: char.name.split('(')[0].trim(),
        studentName: secChar?.name.split('(')[0].trim() || 'Anaya',
        ageGroup: params.pAge,
        language: params.pLang,
        researchedData,
        scenes: scriptData.scenes,
      });

      setHomeworkPacks((prev) => [hwPack, ...prev.filter((h) => h.id !== hwPack.id)]);
      saveHomeworkPackLocal(hwPack);
      syncHomeworkToServer(hwPack);
      if (user) {
        void saveHomeworkPackToFirestore(hwPack, user.uid).catch(() => {});
      }

      const newProject: VideoProject = {
        id: projId,
        name: params.pName || params.pTopic.slice(0, 60),
        topic: params.pTopic,
        subTopics: hwPack.subTopics,
        ...(previousLesson?.id ? { previousProjectId: previousLesson.id } : {}),
        ...(previousLesson?.topic ? { previousTopic: previousLesson.topic } : {}),
        lessonSummary: hwPack.lessonSummary,
        homeworkId: hwPack.id,
        ...(researchedData?.sources?.length ? { researchSources: researchedData.sources } : {}),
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
        `Video "${newProject.name}" created with ${newProject.scenes.length} classroom scenes + ${hwPack.items.length} unique Home Assignment Q&As saved in Admin Panel!`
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
      const extractedSubs = result.sections
        .map((s) => s.heading.trim())
        .filter(Boolean)
        .slice(0, 8);
      if (extractedSubs.length > 0) {
        setSubTopicsText(extractedSubs.join(', '));
      }
      setManualOutlineText(
        result.sections.map((s) => `## ${s.heading}\n${s.content}`).join('\n\n')
      );
      setStudioMessage(
        `Loaded ${result.fileType} "${result.fileName}" (${result.sections.length} sub-topics extracted). Teacher & Student mascots matched automatically!`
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
    const subs = parseSubTopicsInput(subTopicsText);
    const refUrls = referenceUrlsText
      .split(/[\n,\s]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));
    const customSections = parseOutlineTextToSections(manualOutlineText, cleanTopic) || parsedDoc?.sections;
    await buildAndRenderProject({
      pName: projectName.trim() || cleanTopic,
      pTopic: cleanTopic,
      pSubTopics: subs,
      pReferenceUrls: refUrls,
      pPreviousProjectId: previousProjectId || undefined,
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
    const cleanTopic = (activeDoc?.title || autoTopic.trim() || topic.trim() || 'What is Artificial Intelligence?').trim();
    const subs =
      activeDoc?.sections.map((s) => s.heading.trim()).filter(Boolean) ||
      parseSubTopicsInput(subTopicsText);
    const refUrls = referenceUrlsText
      .split(/[\n,\s]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));
    const matched = selectTeacherStudentMascotPair(cleanTopic, subs, ageGroup);
    const chosenChar = characters.find((c) => c.id === matched.primaryId) || characters[0];
    const coChar = characters.find((c) => c.id === matched.secondaryId) || characters[1];
    const autoSections =
      activeDoc?.sections || parseOutlineTextToSections(manualOutlineText, cleanTopic);
    const autoDur = Math.max(85, Math.min(300, subs.length * 24 + 45));
    await buildAndRenderProject({
      pName: cleanTopic,
      pTopic: cleanTopic,
      pSubTopics: subs,
      pReferenceUrls: refUrls,
      pPreviousProjectId: previousProjectId || undefined,
      pAge: ageGroup || '7-9',
      pLang: language || 'English',
      pDur: autoDur,
      pRatio: '16:9',
      pRes: '720p',
      pFps: 24,
      pCharId: chosenChar.id,
      pSecondaryCharId: coChar.id,
      pTwoWay: true,
      pVoice: chosenChar.voiceStyle,
      pTemplateId: matched.primaryId === 'char-chiku-mascot' ? 'tpl-what-is-ai' : 'tpl-coding-basics',
      sourceTitle: activeDoc?.title || cleanTopic,
      sourceSections: autoSections,
      startRender: true,
    });
  };

  const handleAutoCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAutoCreate();
  };

  const handleBuildPptPack = async (params: {
    mainTopic: string;
    subTopics: string[];
    ageGroup: AgeGroup;
    language: VideoLanguage;
    referenceUrls: string[];
  }): Promise<HomeworkPack | null> => {
    setIsGeneratingPpt(true);
    setStudioMessage(
      `Researching "${params.mainTopic}" and generating AI PPT slides (definitions, multiple examples, quizzes & blanks) + separate Assignment Bank...`
    );
    try {
      const matched = selectTeacherStudentMascotPair(
        params.mainTopic,
        params.subTopics,
        params.ageGroup
      );
      const teacher = characters.find((c) => c.id === matched.primaryId) || characters[0];
      const student = characters.find((c) => c.id === matched.secondaryId) || characters[1];

      let researchedData: GroundedResearchPayload | undefined;
      const bodyPayload = {
        topic: params.mainTopic,
        subTopics: params.subTopics,
        ageGroup: params.ageGroup,
        language: params.language,
        durationSec: 180,
        aspectRatio: '16:9' as AspectRatio,
        character: teacher,
        secondaryCharacter: student,
        twoWayDialogueEnabled: true,
        referenceUrls: params.referenceUrls,
      };

      const researchRes = await fetch('/api/curriculum/research-and-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      }).catch(() => null);

      if (researchRes?.ok && researchRes.headers.get('content-type')?.includes('application/json')) {
        const payload = (await researchRes.json()) as { researched?: GroundedResearchPayload };
        researchedData = payload.researched;
      } else {
        const webRes = await fetch('/api/curriculum/web-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        }).catch(() => null);
        if (webRes?.ok && webRes.headers.get('content-type')?.includes('application/json')) {
          const payload = (await webRes.json()) as { researched?: GroundedResearchPayload };
          researchedData = payload.researched;
        }
      }

      const packIdSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const pack = generateChapterHomeworkPack({
        projectId: `ppt_${packIdSuffix}`,
        projectName: params.mainTopic,
        mainTopic: params.mainTopic,
        subTopics: params.subTopics,
        teacherName: teacher.name.split('(')[0].trim(),
        studentName: student?.name.split('(')[0].trim() || 'Anaya',
        ageGroup: params.ageGroup,
        language: params.language,
        researchedData,
      });

      setHomeworkPacks((prev) => [pack, ...prev.filter((h) => h.id !== pack.id)]);
      setActivePptPackId(pack.id);
      saveHomeworkPackLocal(pack);
      syncHomeworkToServer(pack);
      if (user) {
        void saveHomeworkPackToFirestore(pack, user.uid).catch(() => {});
      }

      setStudioMessage(
        `AI PPT & Assignment Pack ready for "${pack.mainTopic}" — download PPTX, Questions-Only, or Questions+Answers, or click Generate Continuous Video!`
      );
      return pack;
    } catch (err) {
      setStudioMessage(
        err instanceof Error ? err.message : 'Unable to build PPT and Assignment pack right now.'
      );
      return null;
    } finally {
      setIsGeneratingPpt(false);
    }
  };

  const handleGenerateContinuousVideoFromPpt = async (params: {
    pack: HomeworkPack;
    durationSec: number;
    aspectRatio: AspectRatio;
    teacherId: string;
    studentId: string;
    autoMatchMascots: boolean;
    startRender: boolean;
  }) => {
    unlockStudioAudioContext();
    setIsGenerating(true);
    setStudioMessage(
      `Converting exact PPT "${params.pack.mainTopic}" into a continuous classroom video with extra examples, quizzes & fill-in-the-blanks...`
    );
    try {
      const matched = selectTeacherStudentMascotPair(
        params.pack.mainTopic,
        params.pack.subTopics,
        params.pack.ageGroup
      );
      const char =
        characters.find((c) => c.id === (params.autoMatchMascots ? matched.primaryId : params.teacherId)) ||
        characters[0];
      const secChar =
        characters.find(
          (c) =>
            c.id === (params.autoMatchMascots ? matched.secondaryId : params.studentId) &&
            c.id !== char.id
        ) ||
        characters.find((c) => c.id !== char.id) ||
        characters[1];

      const continuousScenes = generateContinuousVideoFromPpt({
        pack: params.pack,
        durationSec: params.durationSec,
        aspectRatio: params.aspectRatio,
        character: char,
        secondaryCharacter: secChar,
        twoWayDialogueEnabled: true,
        templateId: matched.primaryId === 'char-chiku-mascot' ? 'tpl-what-is-ai' : 'tpl-coding-basics',
      });

      const now = new Date().toISOString();
      const projId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const totalDuration = continuousScenes.reduce((sum, s) => sum + s.durationSec, 0);

      const newProject: VideoProject = {
        id: projId,
        name: `${params.pack.mainTopic} — Continuous Lesson`,
        topic: params.pack.mainTopic,
        subTopics: params.pack.subTopics,
        lessonSummary: params.pack.lessonSummary,
        homeworkId: params.pack.id,
        ...(params.pack.researchSources?.length ? { researchSources: params.pack.researchSources } : {}),
        ageGroup: params.pack.ageGroup,
        language: params.pack.language,
        durationSec: totalDuration,
        aspectRatio: params.aspectRatio,
        resolution: '720p',
        fps: 24,
        characterId: char.id,
        secondaryCharacterId: secChar?.id,
        twoWayDialogueEnabled: true,
        voiceStyle: char.voiceStyle,
        templateId: matched.primaryId === 'char-chiku-mascot' ? 'tpl-what-is-ai' : 'tpl-coding-basics',
        status: params.startRender ? 'Queued' : 'Preparing',
        watermarkEnabled: brandSettings.defaultWatermark,
        watermarkPosition: brandSettings.defaultWatermarkPosition,
        introEnabled: true,
        outroEnabled: true,
        musicTrackId: MUSIC_LIBRARY[0].id,
        selectedThumbnailIndex: 0,
        outputFileName: buildOutputFileName(`${params.pack.mainTopic}_Continuous`),
        scenes: continuousScenes,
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
        await saveProjectToFirestore(newProject, user.uid).catch(() => {});
      }

      if (params.startRender) {
        const startedJob = await enqueueProjectRender(newProject, char, secChar);
        if (startedJob) {
          newProject.renderJobId = startedJob.jobId;
          await savePermanentProject(newProject);
        }
      }

      setActiveTab('timeline');
      setStudioMessage(
        `Continuous video created from PPT "${params.pack.mainTopic}" with ${continuousScenes.length} flowing scenes (topic intro examples, multiple sub-topic examples, plus quizzes & fill-in-the-blanks)!`
      );
    } catch (err) {
      setStudioMessage(
        err instanceof Error ? err.message : 'Unable to convert PPT into continuous video.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleHomeworkCompleted = (homeworkId: string) => {
    let nextStatus = false;
    setHomeworkPacks((prev) =>
      prev.map((hw) => {
        if (hw.id !== homeworkId) return hw;
        nextStatus = !hw.completedForNextDay;
        const updated: HomeworkPack = {
          ...hw,
          completedForNextDay: nextStatus,
          updatedAt: new Date().toISOString(),
        };
        saveHomeworkPackLocal(updated);
        return updated;
      })
    );
    updateHomeworkOnServer(homeworkId, { completedForNextDay: nextStatus });
    if (user) {
      void updateHomeworkStatusInFirestore(homeworkId, nextStatus).catch(() => {});
    }
  };

  const handleDeleteHomework = (homeworkId: string) => {
    setHomeworkPacks((prev) => prev.filter((hw) => hw.id !== homeworkId));
    deleteHomeworkPackLocal(homeworkId);
    deleteHomeworkOnServer(homeworkId);
    if (user) {
      void deleteHomeworkPackFromFirestore(homeworkId).catch(() => {});
    }
  };

  const handleRenderActiveProject = async (): Promise<RenderJobState | null> => {
    if (!activeProject) return null;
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
      return job;
    } catch (err) {
      setStudioMessage(err instanceof Error ? err.message : 'Render error.');
      return null;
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
    { id: 'ppt_builder', label: 'AI PPT & Assignment', icon: Presentation },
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
            <div className="bg-white border border-[#25B9E6] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#071B4D]">
              <span>{authError || studioMessage}</span>
              <div className="flex items-center gap-3">
                {homeworkPacks.length > 0 && studioMessage.toLowerCase().includes('homework') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('admin')}
                    className="inline-flex items-center gap-1 font-bold text-[#071B4D] underline hover:text-[#25B9E6]"
                  >
                    <BookCheck className="w-3.5 h-3.5 text-[#25B9E6]" />
                    Open Homework Bank
                  </button>
                )}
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
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 aspect-video bg-[#071B4D]">
                    <img
                      src="/assets/aistudio/Colorful_Sunlit_Classroom_Scene_e6f5400a.png"
                      alt="NATTON Junior Sunlit Green-Board Classroom"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-[32%] top-[31%] bottom-[44%] flex flex-col items-center justify-center text-center px-2 pointer-events-none">
                      <p className="text-[10px] font-bold tracking-wide text-[#FFE082] uppercase">
                        Visual Concept Studio
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-white leading-tight mt-0.5">
                        Learn with Chiku, Anaya &amp; Ajji
                      </p>
                    </div>
                    <img
                      src="/assets/mascot/chiku_point.png"
                      alt="Chiku"
                      referrerPolicy="no-referrer"
                      className="absolute left-3 bottom-1 h-[54%] w-auto object-contain pointer-events-none drop-shadow-md"
                    />
                    <img
                      src="/assets/mascot/anaya_wave.png"
                      alt="Anaya"
                      referrerPolicy="no-referrer"
                      className="absolute right-16 bottom-1 h-[56%] w-auto object-contain pointer-events-none drop-shadow-md"
                    />
                    <img
                      src="/assets/mascot/ajji_stand.png"
                      alt="Ajji"
                      referrerPolicy="no-referrer"
                      className="absolute right-2 bottom-1 h-[58%] w-auto object-contain pointer-events-none drop-shadow-md"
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

              {/* Cross-Device Cloud Sync Banner */}
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#071B4D] text-[#25B9E6] flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#071B4D]">
                      {user
                        ? `All-Device Cloud Sync Active (${user.displayName || user.email})`
                        : 'Cross-Device Video & Homework Storage'}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {user
                        ? 'Your recorded classes, scenes, and homework packs stay synced across phone, tablet, and laptop.'
                        : 'Saved on this device & workspace server. Sign in with Google to sync automatically across every phone, tablet, and computer.'}
                    </p>
                  </div>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      void signInWithGoogle().catch((err) => {
                        setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
                      });
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] whitespace-nowrap shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#25B9E6]" />
                    Sync Across All Devices
                  </button>
                )}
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
                  return hydrateProjectMp4OnThisDevice(proj);
                }}
                onDownloadStudyPack={(proj, format) => {
                  void handleDownloadStudyPack(proj, format);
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
                        Main Chapter Topic
                      </label>
                      <input
                        required
                        value={topic}
                        onChange={(e) => {
                          setTopic(e.target.value);
                          setAutoTopic(e.target.value);
                        }}
                        placeholder="e.g. Photosynthesis & Plant Food, Fractions, or What is Artificial Intelligence?"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Sub-Topics of This Chapter (Comma or New-Line Separated — Each Gets Clear Definition, Deep Explanation &amp; Multiple Examples in Video + 20–40 Home Assignment Q&amp;A)
                      </label>
                      <textarea
                        rows={2}
                        value={subTopicsText}
                        onChange={(e) => setSubTopicsText(e.target.value)}
                        placeholder="e.g. Chlorophyll & Sunlight, Water & Carbon Dioxide, Sugar & Oxygen Output"
                        className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Google / YouTube / Web Reference URLs (Optional — Studio auto-searches Google + reads your links for script facts)
                      </label>
                      <input
                        type="text"
                        value={referenceUrlsText}
                        onChange={(e) => setReferenceUrlsText(e.target.value)}
                        placeholder="e.g. https://www.youtube.com/watch?v=..., https://en.wikipedia.org/wiki/..."
                        className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                      />
                    </div>

                    <div className="sm:col-span-2 rounded-xl border border-[#25B9E6]/40 bg-[#F5FAFD] p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#071B4D]">
                          <Link2 className="w-4 h-4 text-[#25B9E6]" />
                          Next-Chapter Revision Bridge (Revise Previous Video First &amp; Interlink)
                        </div>
                        {projects.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviousProjectId((prev) => (prev ? '' : projects[0].id))
                            }
                            className="text-[11px] font-semibold text-[#071B4D] underline hover:text-[#25B9E6]"
                          >
                            {previousProjectId ? 'Clear Link' : `Link Last Chapter ("${projects[0].topic.slice(0, 28)}")`}
                          </button>
                        )}
                      </div>
                      <select
                        value={previousProjectId}
                        onChange={(e) => setPreviousProjectId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-[#071B4D]"
                      >
                        <option value="">None — Fresh Chapter Start (No Prior Revision Scene)</option>
                        {projects.map((p) => {
                          const linkedHw = homeworkPacks.find((h) => h.projectId === p.id || h.id === p.homeworkId);
                          const hwTag = linkedHw
                            ? linkedHw.completedForNextDay
                              ? ' [HW Completed]'
                              : ' [HW Pending]'
                            : '';
                          return (
                            <option key={p.id} value={p.id}>
                              Revise "{p.topic}" first{p.subTopics && p.subTopics.length > 0 ? ` (${p.subTopics.slice(0, 2).join(', ')})` : ''}{hwTag}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Manual Lesson Points / Script Outline (Optional — auto-filled when uploading PDF/PPT/Word)
                      </label>
                      <textarea
                        rows={3}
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

                  <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F5FAFD] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#071B4D]">
                        <GraduationCap className="w-4 h-4 text-[#F47B32]" />
                        Teacher &amp; Student Classroom Mascot Pair
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#071B4D] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoMatchMascots}
                          onChange={(e) => setAutoMatchMascots(e.target.checked)}
                          className="accent-[#071B4D]"
                        />
                        Auto-match Teacher from Topic
                      </label>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {autoMatchMascots
                        ? mascotMatchPreview.matchReason
                        : 'Manual Teacher & Student mascot selection active.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      Teacher Mascot (Primary Host)
                    </label>
                    <select
                      value={selectedCharacterId}
                      onChange={(e) => {
                        setAutoMatchMascots(false);
                        setSelectedCharacterId(e.target.value);
                      }}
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
                      Teacher–Student Communication (Co-Host)
                    </label>
                    <select
                      value={secondaryCharacterId}
                      disabled={!twoWayDialogueEnabled}
                      onChange={(e) => {
                        setAutoMatchMascots(false);
                        setSecondaryCharacterId(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                    >
                      {characters
                        .filter((c) => c.id !== selectedCharacterId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Student / Co-Host: {c.name}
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
                        Includes Teacher–Student communication with clear Definitions, Step-by-Step Explanations, Multiple Examples, Key Terms &amp; Fun Facts, Summary, and Admin Homework Word/PDF export.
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
                        : 'Enter Chapter Topic — Studio Builds Full Classroom Lesson'}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Automatically matches Teacher &amp; Student mascots, teaches full Definitions, How It Works, Multiple Worked Examples, Key Terms, Fun Facts &amp; Applications inside the video, and saves 20–40 Homework Quiz/Blanks + Answers in Admin Panel.
                    </p>
                    <input
                      required={!parsedDoc}
                      value={autoTopic}
                      onChange={(e) => {
                        setAutoTopic(e.target.value);
                        setTopic(e.target.value);
                      }}
                      placeholder="e.g. Photosynthesis in Plants"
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

                  {/* Active Teacher + Student Cast Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#071B4D]">
                      Matched Classroom Pair
                    </h4>
                    {[
                      {
                        role: 'Teacher',
                        char: characters.find((c) => c.id === selectedCharacterId) || characters[0],
                      },
                      ...(twoWayDialogueEnabled
                        ? [
                            {
                              role: 'Student',
                              char:
                                characters.find(
                                  (c) => c.id === secondaryCharacterId && c.id !== selectedCharacterId
                                ) || characters[1],
                            },
                          ]
                        : []),
                    ].map(({ role, char: c }) => (
                      <div key={role} className="flex items-center gap-3">
                        <img
                          src={c.referenceImage}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover border border-[#25B9E6]"
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#25B9E6]">
                            {role}
                          </p>
                          <p className="text-xs font-bold text-[#071B4D] truncate">
                            {c.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {c.characterCode}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ppt_builder' && (
            <PptAssignmentBuilderView
              homeworkPacks={homeworkPacks}
              activePackId={activePptPackId}
              onSelectPackId={setActivePptPackId}
              characters={characters}
              isGeneratingPpt={isGeneratingPpt}
              isGeneratingVideo={isGenerating}
              onBuildPptPack={handleBuildPptPack}
              onGenerateContinuousVideo={handleGenerateContinuousVideoFromPpt}
            />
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
              linkedHomework={activeLinkedHomework}
              activeSceneIndex={activeSceneIndex}
              onSelectScene={setActiveSceneIndex}
              onUpdateProject={handleUpdateProject}
              onUpdateScene={handleUpdateScene}
              onReorderScenes={handleReorderScenes}
              onRegenerateSingleScene={(idx) => void handleRegenerateSingleScene(idx)}
              onRenderFullVideo={() => handleRenderActiveProject()}
              onOpenHomeworkBank={() => setActiveTab('admin')}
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
              homeworkPacks={homeworkPacks}
              adminAuthenticated={Boolean(adminToken) || (adminGoogleUnlocked && isAdminUser)}
              adminUsername={adminUsername}
              onAdminLogin={handleAdminLogin}
              onAdminGoogleUnlock={handleAdminGoogleUnlock}
              onAdminLogout={handleAdminLogout}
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
              onToggleHomeworkCompleted={handleToggleHomeworkCompleted}
              onDeleteHomework={handleDeleteHomework}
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
              return hydrateProjectMp4OnThisDevice(watchProject);
            }}
            onDownloadStudyPack={(format) => {
              void handleDownloadStudyPack(watchProject, format);
            }}
          />
        );
      })()}
    </div>
  );
}
