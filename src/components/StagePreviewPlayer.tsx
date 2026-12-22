import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Share2,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import { downloadVideoMp4, shareVideoMp4 } from '../lib/downloadVideo.ts';
import {
  deriveChalkboardSlide,
  getChikuEmotionAssetUrl,
  getChikuEmotionForSection,
  getPoseAssetUrl,
  getPoseForSection,
  getPoseMouthAnchor,
  getSecondaryPoseForSection,
  resolveEnvironmentUrl,
} from '../lib/mascotHelper.ts';
import { generateInteractiveCharacterReply } from '../lib/promptEngine.ts';
import type {
  BrandSettings,
  CharacterProfile,
  MouthAnchor,
  RenderJobState,
  SceneItem,
  VideoProject,
  VisemeEvent,
  VisemeState,
  VoiceStyle,
} from '../types/studio.ts';

interface Props {
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  brandSettings: BrandSettings;
  renderJob?: RenderJobState | null;
  selectedThumbnailUrl?: string;
  initialViewMode?: 'interactive' | 'mp4';
  activeSceneIndex: number;
  onSelectScene: (idx: number) => void;
  onPrepareMp4?: () => Promise<RenderJobState | null | void> | void;
  onNotice?: (msg: string) => void;
}

interface TurnAudioSegment {
  speaker: 'primary' | 'secondary';
  startSec: number;
  endSec: number;
  textEn: string;
  textKn: string;
  keyword: string;
  visemes: VisemeEvent[];
}

interface CachedSceneAudio {
  key: string;
  mode: 'server' | 'browser_tts';
  audioUrl: string;
  durationSec: number;
  primaryVisemes: VisemeEvent[];
  secondaryVisemes: VisemeEvent[];
  turns: TurnAudioSegment[];
}

interface LiveReplyState {
  question: string;
  replyEn: string;
  replyKn: string;
  keyword: string;
  speakerName: string;
}

function getDefaultAnchor(char: CharacterProfile): MouthAnchor {
  return getPoseMouthAnchor(char, 'stand');
}

const MouthOverlaySvg: React.FC<{
  viseme: VisemeState;
  anchor: MouthAnchor;
  maskSuffix: string;
}> = ({ viseme, anchor, maskSuffix }) => {
  if (viseme === 'smile') return null;

  const maskId = `liveSkinMask-${maskSuffix}`;
  return (
    <svg
      viewBox="0 0 160 96"
      style={{
        left: `${(anchor.xRatio - anchor.wRatio / 2) * 100}%`,
        top: `${(anchor.yRatio - anchor.hRatio / 2) * 100}%`,
        width: `${anchor.wRatio * 100}%`,
        height: `${anchor.hRatio * 100}%`,
      }}
      className="absolute pointer-events-none"
    >
      <defs>
        <radialGradient id={maskId} cx="50%" cy="50%" r="50%">
          <stop offset="50%" stopColor={anchor.skinColor} stopOpacity="0.98" />
          <stop offset="82%" stopColor={anchor.skinColor} stopOpacity="0.7" />
          <stop offset="100%" stopColor={anchor.skinColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="48" rx="76" ry="44" fill={`url(#${maskId})`} />

      {anchor.style === 'robot' ? (
        viseme === 'closed' ? (
          <line
            x1="42"
            y1="48"
            x2="118"
            y2="48"
            stroke={anchor.lipColor}
            strokeWidth="8"
            strokeLinecap="round"
          />
        ) : viseme === 'round_o' ? (
          <ellipse
            cx="80"
            cy="48"
            rx="20"
            ry="20"
            fill="#031130"
            stroke={anchor.lipColor}
            strokeWidth="8"
          />
        ) : viseme === 'mid_e' ? (
          <path
            d="M 38 40 Q 80 44 122 40 Q 112 64 80 64 Q 48 64 38 40 Z"
            fill={anchor.lipColor}
          />
        ) : (
          <path
            d="M 34 36 Q 80 42 126 36 Q 118 76 80 76 Q 42 76 34 36 Z"
            fill={anchor.lipColor}
          />
        )
      ) : viseme === 'closed' ? (
        <>
          <path
            d="M 44 48 Q 80 51 116 48"
            fill="none"
            stroke="#6A241E"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M 52 51 Q 80 55 108 51"
            fill="none"
            stroke={anchor.lipColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.8"
          />
        </>
      ) : viseme === 'round_o' ? (
        <>
          <ellipse
            cx="80"
            cy="50"
            rx="18"
            ry="18"
            fill="#4B1514"
            stroke={anchor.lipColor}
            strokeWidth="5"
          />
          <ellipse cx="80" cy="58" rx="9" ry="5" fill="#D16B6A" opacity="0.75" />
        </>
      ) : viseme === 'mid_e' ? (
        <>
          <path
            d="M 38 43 Q 80 49 122 43 Q 114 64 80 64 Q 46 64 38 43 Z"
            fill="#521816"
            stroke={anchor.lipColor}
            strokeWidth="4"
          />
          <path d="M 46 45 Q 80 50 114 45 L 110 51 Q 80 54 50 51 Z" fill="#FFFFFF" />
        </>
      ) : (
        <>
          <path
            d="M 36 39 Q 80 46 124 39 Q 116 74 80 74 Q 44 74 36 39 Z"
            fill="#491312"
            stroke={anchor.lipColor}
            strokeWidth="4.5"
          />
          <path d="M 44 41 Q 80 47 116 41 L 112 49 Q 80 52 48 49 Z" fill="#FFFFFF" />
          <ellipse cx="80" cy="66" rx="22" ry="7" fill="#D9726F" />
        </>
      )}
    </svg>
  );
};

export const StagePreviewPlayer: React.FC<Props> = ({
  project,
  character,
  secondaryCharacter,
  brandSettings,
  renderJob,
  selectedThumbnailUrl,
  initialViewMode,
  activeSceneIndex,
  onSelectScene,
  onPrepareMp4,
  onNotice,
}) => {
  const [viewMode, setViewMode] = useState<'interactive' | 'mp4'>(
    initialViewMode === 'mp4' && renderJob?.mp4Url ? 'mp4' : 'interactive'
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [audioReadyCount, setAudioReadyCount] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isPreparingMp4, setIsPreparingMp4] = useState(false);
  const [pendingAutoDownload, setPendingAutoDownload] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  // Sequential Teacher -> Student entrance state
  const [teacherEntered, setTeacherEntered] = useState(false);
  const [studentEntered, setStudentEntered] = useState(false);

  const [primaryViseme, setPrimaryViseme] = useState<VisemeState>('smile');
  const [secondaryViseme, setSecondaryViseme] = useState<VisemeState>('smile');
  const [primaryBobPx, setPrimaryBobPx] = useState<number>(0);
  const [secondaryBobPx, setSecondaryBobPx] = useState<number>(0);
  const [activeTurn, setActiveTurn] = useState<TurnAudioSegment | null>(null);
  const [sceneElapsedSec, setSceneElapsedSec] = useState<number>(0);

  // Two-Way Live Interactive Q&A State
  const [chatInput, setChatInput] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveReply, setLiveReply] = useState<LiveReplyState | null>(null);

  const playerViewportRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioSceneKeyRef = useRef<string>('');
  const rafRef = useRef<number | null>(null);
  const browserLipIntervalRef = useRef<number | null>(null);
  const browserPausedRef = useRef<boolean>(false);
  const primaryVisemesRef = useRef<VisemeEvent[]>([]);
  const secondaryVisemesRef = useRef<VisemeEvent[]>([]);
  const turnsRef = useRef<TurnAudioSegment[]>([]);
  const ttsCacheRef = useRef<Map<string, CachedSceneAudio>>(new Map());
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const currentScene = project.scenes[activeSceneIndex] || project.scenes[0];
  const hasSecondary = Boolean(project.twoWayDialogueEnabled && secondaryCharacter);

  // Sequential entrance animation: Teacher enters first (60ms), then Student enters second (780ms), both staying on same screen
  useEffect(() => {
    setTeacherEntered(false);
    setStudentEntered(false);
    const t1 = window.setTimeout(() => setTeacherEntered(true), 60);
    const t2 = window.setTimeout(() => setStudentEntered(true), 780);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [activeSceneIndex, project.id]);

  const sceneCacheKey = useCallback(
    (scene: SceneItem) =>
      JSON.stringify({
        id: scene.id,
        en: scene.narrationEn,
        kn: scene.narrationKn,
        turns: scene.dialogueTurns,
        lang: project.language,
        v1: project.voiceStyle,
        v2: secondaryCharacter?.voiceStyle || '',
        twoWay: hasSecondary,
        age: project.ageGroup,
      }),
    [project.language, project.voiceStyle, secondaryCharacter?.voiceStyle, hasSecondary, project.ageGroup]
  );

  const buildBrowserFallbackAudio = useCallback(
    (scene: SceneItem, key: string): CachedSceneAudio => {
      const turns: TurnAudioSegment[] =
        hasSecondary && scene.dialogueTurns && scene.dialogueTurns.length > 0
          ? scene.dialogueTurns.map((t, i) => ({
              speaker: t.speaker,
              startSec: i * 4,
              endSec: (i + 1) * 4,
              textEn: t.textEn,
              textKn: t.textKn,
              keyword: t.keyword,
              visemes: [],
            }))
          : [
              {
                speaker: 'primary',
                startSec: 0,
                endSec: scene.durationSec,
                textEn: scene.narrationEn,
                textKn: scene.narrationKn,
                keyword: scene.subtitleKeyword,
                visemes: [],
              },
            ];
      return {
        key,
        mode: 'browser_tts',
        audioUrl: '',
        durationSec: scene.durationSec,
        primaryVisemes: [],
        secondaryVisemes: [],
        turns,
      };
    },
    [hasSecondary]
  );

  const fetchSceneAudio = useCallback(
    async (scene: SceneItem): Promise<CachedSceneAudio> => {
      const key = sceneCacheKey(scene);
      const cached = ttsCacheRef.current.get(key);
      if (cached && cached.mode === 'server') return cached;

      try {
        if (hasSecondary && scene.dialogueTurns && scene.dialogueTurns.length > 0 && secondaryCharacter) {
          const res = await fetch('/api/tts/dialogue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              turns: scene.dialogueTurns,
              language: project.language,
              primaryVoiceStyle: project.voiceStyle,
              secondaryVoiceStyle: secondaryCharacter.voiceStyle,
              ageGroup: project.ageGroup,
            }),
          });
          if (!res.ok) throw new Error('Server TTS unavailable');
          const data = (await res.json()) as {
            audioUrl: string;
            durationSec: number;
            turns: TurnAudioSegment[];
            primaryVisemes: VisemeEvent[];
            secondaryVisemes: VisemeEvent[];
          };
          const record: CachedSceneAudio = {
            key,
            mode: 'server',
            audioUrl: data.audioUrl,
            durationSec: data.durationSec,
            primaryVisemes: data.primaryVisemes,
            secondaryVisemes: data.secondaryVisemes,
            turns: data.turns,
          };
          ttsCacheRef.current.set(key, record);
          return record;
        }

        const res = await fetch('/api/tts/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            narrationEn: scene.narrationEn,
            narrationKn: scene.narrationKn,
            language: project.language,
            voiceStyle: project.voiceStyle,
            ageGroup: project.ageGroup,
          }),
        });
        if (!res.ok) throw new Error('Server TTS unavailable');
        const data = (await res.json()) as {
          audioUrl: string;
          durationSec: number;
          visemes: VisemeEvent[];
        };
        const record: CachedSceneAudio = {
          key,
          mode: 'server',
          audioUrl: data.audioUrl,
          durationSec: data.durationSec,
          primaryVisemes: data.visemes,
          secondaryVisemes: [],
          turns: [
            {
              speaker: 'primary',
              startSec: 0,
              endSec: data.durationSec,
              textEn: scene.narrationEn,
              textKn: scene.narrationKn,
              keyword: scene.subtitleKeyword,
              visemes: data.visemes,
            },
          ],
        };
        ttsCacheRef.current.set(key, record);
        return record;
      } catch {
        const fallback = buildBrowserFallbackAudio(scene, key);
        ttsCacheRef.current.set(key, fallback);
        return fallback;
      }
    },
    [
      buildBrowserFallbackAudio,
      hasSecondary,
      project.ageGroup,
      project.language,
      project.voiceStyle,
      sceneCacheKey,
      secondaryCharacter,
    ]
  );

  // Pre-warm all scenes automatically so clicking Play immediately plays voiceover
  useEffect(() => {
    let cancelled = false;
    setAudioReadyCount(0);

    void (async () => {
      let count = 0;
      for (const scene of project.scenes) {
        if (cancelled) return;
        try {
          await fetchSceneAudio(scene);
          count += 1;
          if (!cancelled) setAudioReadyCount(count);
        } catch {
          count += 1;
          if (!cancelled) setAudioReadyCount(count);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project.id, project.scenes, fetchSceneAudio]);

  const stopSyncRaf = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (browserLipIntervalRef.current) {
      window.clearInterval(browserLipIntervalRef.current);
      browserLipIntervalRef.current = null;
    }
  };

  const resetMouths = () => {
    setPrimaryViseme('smile');
    setSecondaryViseme('smile');
    setPrimaryBobPx(0);
    setSecondaryBobPx(0);
  };

  const getPersistentAudio = useCallback((): HTMLAudioElement | null => {
    if (typeof Audio === 'undefined') return null;
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const hardStopAudio = useCallback((clearSource = false) => {
    stopSyncRaf();
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onplay = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      if (clearSource) {
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    browserPausedRef.current = false;
    loadedAudioSceneKeyRef.current = '';
    resetMouths();
    setActiveTurn(null);
  }, []);

  const syncLipFrame = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = audio.currentTime;

    const pMatch = primaryVisemesRef.current.find((v) => t >= v.startSec && t <= v.endSec);
    const sMatch = secondaryVisemesRef.current.find((v) => t >= v.startSec && t <= v.endSec);
    const turnMatch = turnsRef.current.find((turn) => t >= turn.startSec && t <= turn.endSec) || null;

    const pv = pMatch ? pMatch.viseme : 'smile';
    const sv = sMatch ? sMatch.viseme : 'smile';

    setPrimaryViseme(pv);
    setSecondaryViseme(sv);
    setPrimaryBobPx(pv !== 'smile' ? Math.sin(t * 11) * 2.5 : 0);
    setSecondaryBobPx(sv !== 'smile' ? Math.sin(t * 11) * 2.5 : 0);
    setActiveTurn(turnMatch);
    setSceneElapsedSec(t);

    if (!audio.paused && !audio.ended) {
      rafRef.current = window.requestAnimationFrame(syncLipFrame);
    }
  }, []);

  const speakBrowserTurns = useCallback(
    (
      turns: TurnAudioSegment[],
      isCancelled: () => boolean,
      onAllComplete: () => void
    ) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        if (typeof window !== 'undefined') {
          const win: Window = window;
          timerRef.current = win.setTimeout(onAllComplete, 3200);
        }
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();
      const voices = synth.getVoices();
      const visemeCycle: VisemeState[] = ['wide_ah', 'mid_e', 'round_o', 'closed', 'wide_ah', 'mid_e'];

      const pickBrowserVoice = (langCode: string, style: VoiceStyle) => {
        const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langCode));
        if (matching.length === 0) return voices[0] || null;
        if (style === 'Friendly Male Teacher' && matching.length > 1) return matching[1];
        return matching[0];
      };

      const speakIndex = (idx: number) => {
        if (isCancelled()) return;
        if (idx >= turns.length) {
          stopSyncRaf();
          resetMouths();
          timerRef.current = window.setTimeout(onAllComplete, 350);
          return;
        }

        const turn = turns[idx];
        setActiveTurn(turn);

        const textToSpeak =
          project.language === 'Kannada'
            ? turn.textKn || turn.textEn
            : project.language === 'English + Kannada' && turn.textKn
              ? `${turn.textEn}. ${turn.textKn}`
              : turn.textEn;

        const utt = new SpeechSynthesisUtterance(textToSpeak);
        const langCode = project.language === 'Kannada' ? 'kn' : 'en';
        const style =
          turn.speaker === 'secondary' && secondaryCharacter
            ? secondaryCharacter.voiceStyle
            : project.voiceStyle;
        const chosenVoice = pickBrowserVoice(langCode, style);
        if (chosenVoice) utt.voice = chosenVoice;
        utt.lang = project.language === 'Kannada' ? 'kn-IN' : 'en-IN';
        utt.volume = voiceEnabled ? 1 : 0;
        utt.pitch = turn.speaker === 'secondary' ? 1.15 : 1.02;
        utt.rate = (project.ageGroup === '4-6' ? 0.92 : 0.98) * playbackSpeed;

        let tick = 0;
        stopSyncRaf();
        browserLipIntervalRef.current = window.setInterval(() => {
          if (isCancelled() || browserPausedRef.current) return;
          tick += 1;
          setSceneElapsedSec((prev) => prev + 0.125);
          const v = visemeCycle[tick % visemeCycle.length];
          const bob = Math.sin(tick * 1.3) * 2.5;
          if (turn.speaker === 'secondary') {
            setPrimaryViseme('smile');
            setPrimaryBobPx(0);
            setSecondaryViseme(v);
            setSecondaryBobPx(bob);
          } else {
            setSecondaryViseme('smile');
            setSecondaryBobPx(0);
            setPrimaryViseme(v);
            setPrimaryBobPx(bob);
          }
        }, 125);

        utt.onboundary = () => {
          if (isCancelled() || browserPausedRef.current) return;
          tick += 1;
          const v = visemeCycle[tick % visemeCycle.length];
          if (turn.speaker === 'secondary') setSecondaryViseme(v);
          else setPrimaryViseme(v);
        };

        let resumeTimer: number | null = window.setInterval(() => {
          if (isCancelled()) {
            if (resumeTimer) window.clearInterval(resumeTimer);
            return;
          }
          if (!browserPausedRef.current && synth.paused) {
            synth.resume();
          }
        }, 4000);

        const finishTurn = () => {
          if (resumeTimer) {
            window.clearInterval(resumeTimer);
            resumeTimer = null;
          }
          stopSyncRaf();
          resetMouths();
          speakIndex(idx + 1);
        };

        utt.onend = finishTurn;
        utt.onerror = finishTurn;

        synth.speak(utt);
      };

      speakIndex(0);
    },
    [playbackSpeed, project.ageGroup, project.language, project.voiceStyle, secondaryCharacter, voiceEnabled]
  );

  // Playback controller supporting instant Play, true Pause/Resume, and automatic scene advance
  useEffect(() => {
    if (viewMode !== 'interactive') return;

    if (!isPlaying) {
      stopSyncRaf();
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
        browserPausedRef.current = true;
        window.speechSynthesis.pause();
      }
      resetMouths();
      return;
    }

    if (!currentScene) return;
    let cancelled = false;
    setLiveReply(null);
    setSceneElapsedSec(0);

    const advanceToNext = () => {
      if (cancelled) return;
      loadedAudioSceneKeyRef.current = '';
      if (activeSceneIndex + 1 < project.scenes.length) {
        onSelectScene(activeSceneIndex + 1);
      } else {
        setIsPlaying(false);
        setActiveTurn(null);
      }
    };

    const targetKey = sceneCacheKey(currentScene);

    // Resume exact paused timestamp if same scene is already loaded
    if (
      audioRef.current &&
      loadedAudioSceneKeyRef.current === targetKey &&
      !audioRef.current.ended
    ) {
      audioRef.current.muted = !voiceEnabled;
      audioRef.current
        .play()
        .then(() => {
          rafRef.current = window.requestAnimationFrame(syncLipFrame);
        })
        .catch(() => {});
      return;
    }

    if (
      browserPausedRef.current &&
      loadedAudioSceneKeyRef.current === `browser_${targetKey}` &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.paused
    ) {
      browserPausedRef.current = false;
      window.speechSynthesis.resume();
      const visemeCycle: VisemeState[] = ['wide_ah', 'mid_e', 'round_o', 'closed'];
      let t = 0;
      browserLipIntervalRef.current = window.setInterval(() => {
        t += 1;
        setPrimaryViseme(visemeCycle[t % visemeCycle.length]);
        setPrimaryBobPx(Math.sin(t) * 2.5);
      }, 130);
      return;
    }

    hardStopAudio();

    const startSceneSpeech = async () => {
      try {
        const data = await fetchSceneAudio(currentScene);
        if (cancelled) return;

        if (data.mode === 'browser_tts') {
          loadedAudioSceneKeyRef.current = `browser_${targetKey}`;
          speakBrowserTurns(data.turns, () => cancelled, advanceToNext);
          return;
        }

        primaryVisemesRef.current = data.primaryVisemes;
        secondaryVisemesRef.current = data.secondaryVisemes;
        turnsRef.current = data.turns;

        const audio = getPersistentAudio();
        if (!audio) {
          loadedAudioSceneKeyRef.current = `browser_${targetKey}`;
          speakBrowserTurns(data.turns, () => cancelled, advanceToNext);
          return;
        }
        audio.src = data.audioUrl;
        audio.currentTime = 0;
        audio.muted = !voiceEnabled;
        audio.playbackRate = playbackSpeed;
        loadedAudioSceneKeyRef.current = targetKey;

        audio.onplay = () => {
          stopSyncRaf();
          rafRef.current = window.requestAnimationFrame(syncLipFrame);
        };
        audio.onended = () => {
          stopSyncRaf();
          resetMouths();
          timerRef.current = window.setTimeout(advanceToNext, 350);
        };
        audio.onerror = () => {
          loadedAudioSceneKeyRef.current = `browser_${targetKey}`;
          speakBrowserTurns(data.turns, () => cancelled, advanceToNext);
        };

        await audio.play();
      } catch {
        if (cancelled) return;
        const fallback = buildBrowserFallbackAudio(currentScene, targetKey);
        loadedAudioSceneKeyRef.current = `browser_${targetKey}`;
        speakBrowserTurns(fallback.turns, () => cancelled, advanceToNext);
      }
    };

    void startSceneSpeech();

    return () => {
      cancelled = true;
      stopSyncRaf();
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    isPlaying,
    viewMode,
    activeSceneIndex,
    currentScene,
    project.scenes.length,
    fetchSceneAudio,
    buildBrowserFallbackAudio,
    speakBrowserTurns,
    sceneCacheKey,
    hardStopAudio,
    getPersistentAudio,
    syncLipFrame,
    onSelectScene,
  ]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = !voiceEnabled;
      audioRef.current.playbackRate = playbackSpeed;
    }
    if (videoRef.current) {
      videoRef.current.muted = !voiceEnabled;
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [voiceEnabled, playbackSpeed]);

  useEffect(() => {
    return () => {
      hardStopAudio(true);
    };
  }, [hardStopAudio]);

  // Live Two-Way Communication: User sends text or voice -> Character speaks reply with lip-sync
  const sendTwoWayMessage = async (rawMessage: string) => {
    const clean = rawMessage.trim();
    if (!clean || isReplying) return;

    setIsPlaying(false);
    hardStopAudio();
    setViewMode('interactive');
    setIsReplying(true);
    setChatInput('');

    try {
      let data: {
        replyEn: string;
        replyKn: string;
        keyword: string;
        audioUrl?: string;
        durationSec?: number;
        visemes?: VisemeEvent[];
      } | null = null;

      try {
        const res = await fetch('/api/interact/reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            topic: project.topic,
            characterName: character.name,
            ageGroup: project.ageGroup,
            language: project.language,
            voiceStyle: project.voiceStyle,
          }),
        });
        if (res.ok) {
          data = await res.json();
        }
      } catch {
        // Fallback locally below
      }

      if (!data) {
        const localReply = generateInteractiveCharacterReply({
          userMessage: clean,
          topic: project.topic,
          characterName: character.name,
          ageGroup: project.ageGroup,
        });
        data = localReply;
      }

      setLiveReply({
        question: clean,
        replyEn: data.replyEn,
        replyKn: data.replyKn,
        keyword: data.keyword,
        speakerName: character.name,
      });

      const turnObj: TurnAudioSegment = {
        speaker: 'primary',
        startSec: 0,
        endSec: data.durationSec || 5,
        textEn: data.replyEn,
        textKn: data.replyKn,
        keyword: data.keyword,
        visemes: data.visemes || [],
      };
      turnsRef.current = [turnObj];

      if (data.audioUrl && data.visemes) {
        primaryVisemesRef.current = data.visemes;
        secondaryVisemesRef.current = [];
        const audio = getPersistentAudio();
        if (audio) {
          audio.src = data.audioUrl;
          audio.currentTime = 0;
          audio.muted = !voiceEnabled;
          loadedAudioSceneKeyRef.current = `live_${Date.now()}`;

          audio.onplay = () => {
            stopSyncRaf();
            rafRef.current = window.requestAnimationFrame(syncLipFrame);
          };
          audio.onended = () => {
            stopSyncRaf();
            resetMouths();
          };
          await audio.play();
        } else {
          speakBrowserTurns([turnObj], () => false, () => {});
        }
      } else {
        speakBrowserTurns([turnObj], () => false, () => {});
      }
    } catch {
      // Non-blocking error
    } finally {
      setIsReplying(false);
    }
  };

  const handleToggleMic = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setChatInput('Why is this important in real life?');
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = project.language === 'Kannada' ? 'kn-IN' : 'en-IN';
    rec.interimResults = false;
    setIsListening(true);

    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      if (spoken.trim()) {
        void sendTwoWayMessage(spoken);
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    rec.start();
  };

  const handleTogglePlay = () => {
    if (viewMode === 'mp4' && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
      return;
    }
    if (!isPlaying) {
      const audio = getPersistentAudio();
      if (audio && !audio.getAttribute('src')) {
        // Synchronously unlock persistent HTMLAudioElement inside user gesture so Scene 2..N play unblocked
        audio.src =
          'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        void audio.play().catch(() => {});
      }
    }
    setIsPlaying((prev) => !prev);
  };

  const stageAspectClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[420px] sm:max-h-[520px] mx-auto'
      : project.aspectRatio === '1:1'
        ? 'aspect-square max-h-[380px] sm:max-h-[480px] mx-auto'
        : 'aspect-video w-full';

  const watermarkPosClass =
    project.watermarkPosition === 'Top-left'
      ? 'top-3 left-3'
      : project.watermarkPosition === 'Bottom-left'
        ? 'bottom-28 left-3'
        : project.watermarkPosition === 'Bottom-right'
          ? 'bottom-28 right-3'
          : 'top-3 right-3';

  const activePose = currentScene
    ? getPoseForSection(currentScene.sectionType, currentScene.order)
    : 'stand';
  const secondaryPose = currentScene
    ? getSecondaryPoseForSection(currentScene.sectionType, currentScene.order)
    : 'stand';
  const primaryPoseUrl = currentScene ? getPoseAssetUrl(character, activePose) : character.referenceImage;
  const secondaryPoseUrl =
    secondaryCharacter && currentScene
      ? getPoseAssetUrl(secondaryCharacter, secondaryPose)
      : secondaryCharacter?.referenceImage || '';

  const mouthAnchorPrimary = currentScene
    ? getPoseMouthAnchor(character, activePose)
    : getDefaultAnchor(character);
  const mouthAnchorSecondary =
    secondaryCharacter && currentScene
      ? getPoseMouthAnchor(secondaryCharacter, secondaryPose)
      : secondaryCharacter
        ? getDefaultAnchor(secondaryCharacter)
        : null;

  const activeTurnIdx = activeTurn
    ? turnsRef.current.findIndex(
        (t) => t.startSec === activeTurn.startSec && t.keyword === activeTurn.keyword
      )
    : -1;
  const answerTurnStart = turnsRef.current[2]?.startSec;
  const shouldRevealQuizAnswer =
    !isPlaying ||
    activeTurnIdx >= 2 ||
    Boolean(activeTurn?.keyword?.startsWith('ANSWER')) ||
    (typeof answerTurnStart === 'number' && sceneElapsedSec >= answerTurnStart);

  const chalkboardSlide = currentScene
    ? deriveChalkboardSlide(currentScene, project.topic || project.name, {
        revealAnswer: shouldRevealQuizAnswer,
      })
    : null;
  const chikuEmotionUrl = currentScene
    ? getChikuEmotionAssetUrl(
        chalkboardSlide?.answerRevealed
          ? 'check'
          : getChikuEmotionForSection(currentScene.sectionType)
      )
    : '/assets/mascot/chiku_emo_happy.png';
  const boardProgress = currentScene
    ? Math.min(1, sceneElapsedSec / Math.max(4, currentScene.durationSec || 6))
    : 0;
  const activeBoardNodeIdx = chalkboardSlide
    ? chalkboardSlide.answerRevealed
      ? chalkboardSlide.nodes.length - 1
      : Math.min(
          chalkboardSlide.nodes.length - 1,
          Math.floor(boardProgress * chalkboardSlide.nodes.length)
        )
    : 0;

  const activeSpeakerName = liveReply
    ? liveReply.speakerName
    : activeTurn?.speaker === 'secondary' && secondaryCharacter
      ? `${secondaryCharacter.name} · Student`
      : `${character.name} · Teacher`;

  const subtitleEn = liveReply
    ? liveReply.replyEn
    : activeTurn?.textEn || currentScene?.narrationEn || '';

  const subtitleKn = liveReply
    ? liveReply.replyKn
    : activeTurn?.textKn || currentScene?.narrationKn || '';

  const subtitleKeyword = liveReply
    ? liveReply.keyword
    : activeTurn?.keyword || currentScene?.subtitleKeyword || 'LEARN';

  const allVoiceReady = audioReadyCount >= project.scenes.length && project.scenes.length > 0;
  const mp4Ready = renderJob?.status === 'Completed' && Boolean(renderJob.mp4Url);
  const isRenderingMp4 = Boolean(
    renderJob && renderJob.status !== 'Completed' && renderJob.status !== 'Failed'
  );

  useEffect(() => {
    setDownloadError('');
    setPendingAutoDownload(false);
  }, [project.id]);

  useEffect(() => {
    if (!pendingAutoDownload || !mp4Ready || !renderJob?.mp4Url) return;
    setPendingAutoDownload(false);
    setIsDownloading(true);
    setDownloadError('');
    void downloadVideoMp4(renderJob.mp4Url, renderJob.outputFileName)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Unable to download MP4 video.';
        setDownloadError(msg);
        onNotice?.(msg);
      })
      .finally(() => setIsDownloading(false));
  }, [pendingAutoDownload, mp4Ready, renderJob?.mp4Url, renderJob?.outputFileName, onNotice]);

  const handleDownloadOrPrepareMp4 = async () => {
    setDownloadError('');
    if (mp4Ready && renderJob?.mp4Url) {
      setIsDownloading(true);
      try {
        await downloadVideoMp4(renderJob.mp4Url, renderJob.outputFileName);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to download MP4.';
        if (!onPrepareMp4) {
          setDownloadError(msg);
          onNotice?.(msg);
          return;
        }
        // Recover automatically when an old blob or server MP4 expired
      } finally {
        setIsDownloading(false);
      }
    }

    if (!onPrepareMp4) {
      const msg = 'Click Render Complete MP4 first to generate your downloadable MP4 file.';
      setDownloadError(msg);
      onNotice?.(msg);
      return;
    }

    setIsPreparingMp4(true);
    try {
      const result = await onPrepareMp4();
      if (result && typeof result === 'object' && result.status === 'Completed' && result.mp4Url) {
        setIsDownloading(true);
        await downloadVideoMp4(result.mp4Url, result.outputFileName);
      } else {
        setPendingAutoDownload(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to prepare MP4 for download.';
      setDownloadError(msg);
      onNotice?.(msg);
    } finally {
      setIsPreparingMp4(false);
      setIsDownloading(false);
    }
  };

  const chapterTimeline = useMemo(() => {
    let acc = 0;
    const total = project.scenes.reduce((sum, sc) => sum + Math.max(3, sc.durationSec || 6), 0);
    const items = project.scenes.map((sc, idx) => {
      const dur = Math.max(3, sc.durationSec || 6);
      const start = acc;
      acc += dur;
      return { idx, scene: sc, start, dur, end: acc };
    });
    return { items, total: Math.max(1, total) };
  }, [project.scenes]);

  const currentChapterOffset = chapterTimeline.items[activeSceneIndex]?.start || 0;
  const overallElapsedSec = Math.min(
    chapterTimeline.total,
    currentChapterOffset + sceneElapsedSec
  );

  const formatClock = (sec: number) => {
    const whole = Math.max(0, Math.floor(sec));
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleToggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (playerViewportRef.current?.requestFullscreen) {
      void playerViewportRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Stage Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-[#F5FAFD]">
        <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
          <span className="font-semibold text-[#071B4D]">{project.aspectRatio}</span>
          <span aria-hidden="true">·</span>
          <span>{project.resolution}</span>
          <span aria-hidden="true">·</span>
          <span>{hasSecondary ? 'Two-Way Lip-Sync' : 'Voice + Lip-Sync'}</span>
          <span aria-hidden="true">·</span>
          {mp4Ready ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Video & Voice Ready
            </span>
          ) : renderJob && renderJob.status !== 'Failed' ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#20C5D8]">
              <Loader2 className="w-3 h-3 animate-spin" />
              Preparing MP4 ({renderJob.progress}%)
            </span>
          ) : allVoiceReady ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Voiceover Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Loader2 className="w-3 h-3 animate-spin" />
              Pre-loading Voice ({audioReadyCount}/{project.scenes.length})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('interactive')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'interactive'
                ? 'bg-white text-[#071B4D] shadow-xs'
                : 'text-slate-600 hover:text-[#071B4D]'
            }`}
          >
            Interactive Stage
          </button>
          <button
            type="button"
            disabled={!renderJob?.mp4Url}
            onClick={() => {
              setIsPlaying(false);
              hardStopAudio();
              setViewMode('mp4');
            }}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'mp4'
                ? 'bg-white text-[#071B4D] shadow-xs'
                : 'text-slate-600 hover:text-[#071B4D] disabled:opacity-40'
            }`}
          >
            Rendered MP4 {mp4Ready ? '(Ready)' : ''}
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div ref={playerViewportRef} className="p-2 sm:p-3 bg-[#051236]">
        {viewMode === 'mp4' && renderJob?.mp4Url ? (
          <div className={`${stageAspectClass} bg-black rounded-lg overflow-hidden flex items-center justify-center`}>
            <video
              ref={videoRef}
              key={renderJob.mp4Url + renderJob.updatedAt}
              src={renderJob.mp4Url}
              poster={selectedThumbnailUrl || undefined}
              controls
              playsInline
              preload="metadata"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div
            className={`${stageAspectClass} relative rounded-lg overflow-hidden border border-white/15 bg-[#0B245C] select-none`}
          >
            {currentScene && (
              <>
                <img
                  src={resolveEnvironmentUrl(currentScene.environmentImage)}
                  alt={currentScene.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#071B4D]/82 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#071B4D]/95 via-[#071B4D]/45 to-transparent pointer-events-none" />

                {/* Top Online Recorded Class Broadcast Bar */}
                <div className="absolute top-0 inset-x-0 px-3 sm:px-4 py-2 flex items-center justify-between text-white z-20 gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] font-bold text-[#5EEAD4] truncate">
                      {liveReply
                        ? `Live Two-Way Reply · "${liveReply.question.slice(0, 42)}"`
                        : `NATTON SkillX Junior · Online Recorded Class · Lesson ${currentScene.order}/${project.scenes.length}`}
                    </p>
                    <p className="text-xs sm:text-sm font-bold truncate max-w-[240px] sm:max-w-lg drop-shadow">
                      {currentScene.title}
                    </p>
                  </div>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#071B4D]/85 border border-[#25B9E6]/50 text-[10px] font-bold tracking-wide text-white shrink-0">
                    RECORDED CLASS · {currentScene.sectionType.toUpperCase()}
                  </span>
                </div>

                {/* Watermark */}
                {project.watermarkEnabled && (
                  <div
                    className={`hidden sm:block absolute ${watermarkPosClass} bg-white/95 rounded-md px-2 py-1 pointer-events-none z-20 shadow-xs`}
                  >
                    <img
                      src={NATTON_BRAND_LOGO_URL}
                      alt="Watermark"
                      referrerPolicy="no-referrer"
                      className="h-4 sm:h-5 w-auto object-contain"
                    />
                  </div>
                )}

                {/* Enlarged Online Class Presentation Board Flanked by Teacher (Left) & Student (Right) */}
                {chalkboardSlide && (
                  <div
                    className={
                      project.aspectRatio === '16:9'
                        ? 'absolute left-[22%] right-[22%] top-[11%] bottom-[26%] bg-[#164A34]/95 border-[3px] border-[#C97B36] rounded-xl px-2.5 sm:px-3.5 py-2 shadow-xl flex flex-col justify-between overflow-hidden z-10'
                        : 'absolute top-[11.5%] inset-x-3 sm:inset-x-5 bg-[#164A34]/95 border-[3px] border-[#C97B36] rounded-xl px-3 py-2.5 shadow-xl flex flex-col gap-1.5 z-10'
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[8px] sm:text-[10px] font-bold tracking-wider text-[#FDE047] uppercase truncate">
                          {chalkboardSlide.headerTag}
                        </p>
                        <h4 className="text-[11px] sm:text-sm font-extrabold text-white leading-tight truncate">
                          {chalkboardSlide.boardTitle}
                        </h4>
                      </div>
                      <img
                        src={chikuEmotionUrl}
                        alt="Lesson Expression"
                        className="w-6 h-6 sm:w-8 sm:h-8 object-contain shrink-0 rounded-md bg-white/10 p-0.5"
                      />
                    </div>

                    <div
                      className={`grid gap-1 sm:gap-2 ${
                        chalkboardSlide.nodes.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      }`}
                    >
                      {chalkboardSlide.nodes.map((node, nIdx) => {
                        const isHighlighted = !isPlaying || nIdx <= activeBoardNodeIdx;
                        const isCurrentStep = isPlaying && nIdx === activeBoardNodeIdx;
                        return (
                          <div
                            key={`${node.badge}-${nIdx}`}
                            className={`rounded-md border px-1.5 sm:px-2 py-1 sm:py-1.5 transition-all duration-300 ${
                              isCurrentStep
                                ? 'bg-[#0F3725] border-[#FDE047] shadow-sm scale-[1.02]'
                                : isHighlighted
                                  ? 'bg-white/10 border-white/30'
                                  : 'bg-white/5 border-white/15 opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-1 mb-0.5">
                              <span
                                className={`inline-flex items-center justify-center w-3.5 h-3.5 sm:w-4 sm:h-4 rounded text-[8px] sm:text-[9px] font-extrabold shrink-0 ${
                                  isCurrentStep
                                    ? 'bg-[#FDE047] text-[#0F3725]'
                                    : 'bg-[#38BDF8] text-[#071B4D]'
                                }`}
                              >
                                {node.badge}
                              </span>
                              <span className="text-[8px] sm:text-[10.5px] font-bold text-[#FDE047] truncate">
                                {node.heading}
                              </span>
                            </div>
                            <p className="text-[7.5px] sm:text-[10px] text-white/95 leading-tight line-clamp-2 sm:line-clamp-3">
                              {node.detail}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between bg-black/25 rounded px-2 py-1 border border-white/15">
                      <span className="text-[8px] sm:text-[10px] font-bold tracking-wide text-[#5EEAD4] truncate">
                        {chalkboardSlide.takeawayLine}
                      </span>
                    </div>
                  </div>
                )}

                {/* Teacher Mascot — Enters Screen First (0.06s) */}
                {(() => {
                  const isPrimarySpeaking = Boolean(
                    isPlaying && (liveReply || activeTurn?.speaker !== 'secondary')
                  );
                  const shortPrimary = character.name.split('(')[0].trim();
                  return (
                    <div
                      style={{
                        transform: `translateX(${teacherEntered ? '0px' : '-140px'}) translateY(${primaryBobPx}px) scale(${
                          isPrimarySpeaking ? 1.05 : hasSecondary && activeTurn?.speaker === 'secondary' ? 0.96 : 1
                        })`,
                      }}
                      className={`absolute z-10 flex items-end justify-center transition-all duration-700 ease-out ${
                        teacherEntered ? 'opacity-100' : 'opacity-0'
                      } ${
                        hasSecondary
                          ? project.aspectRatio === '9:16'
                            ? 'left-2 bottom-[25%] h-[34%] sm:h-[36%]'
                            : 'left-2 sm:left-4 bottom-[23%] h-[46%] sm:h-[52%]'
                          : project.aspectRatio === '9:16'
                            ? 'left-1/2 -translate-x-1/2 bottom-[25%] h-[38%] sm:h-[42%]'
                            : 'left-3 sm:left-6 bottom-[23%] h-[48%] sm:h-[54%]'
                      }`}
                    >
                      {isPrimarySpeaking && (
                        <div className="absolute -top-7 sm:-top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-white border-2 border-[#25B9E6] shadow-md flex items-center gap-1.5 whitespace-nowrap z-20">
                          <span className="text-[10px] sm:text-[11px] font-bold text-[#071B4D]">
                            {shortPrimary} · Teacher
                          </span>
                          <span className="inline-flex items-end gap-0.5 h-3 shrink-0">
                            <span className="w-0.5 h-2 bg-[#25B9E6]" />
                            <span className="w-0.5 h-3 bg-[#25B9E6]" />
                            <span className="w-0.5 h-1.5 bg-[#25B9E6]" />
                          </span>
                        </div>
                      )}
                      <div className="relative h-full w-auto inline-block drop-shadow-[0_10px_14px_rgba(7,27,77,0.38)]">
                        <img
                          src={primaryPoseUrl}
                          alt={character.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-auto max-w-none object-contain object-bottom block select-none"
                        />
                        <MouthOverlaySvg
                          viseme={primaryViseme}
                          anchor={mouthAnchorPrimary}
                          maskSuffix={`p-${character.id}-${activePose}`}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Student Mascot — Enters Screen Second (0.78s), Stays on Same Screen With Teacher */}
                {hasSecondary && secondaryCharacter && mouthAnchorSecondary && (() => {
                  const isSecondarySpeaking = Boolean(
                    isPlaying && !liveReply && activeTurn?.speaker === 'secondary'
                  );
                  const shortSecondary = secondaryCharacter.name.split('(')[0].trim();
                  const shouldMirrorRight = secondaryPose === 'point' || secondaryPose === 'run';
                  return (
                    <div
                      style={{
                        transform: `translateX(${studentEntered ? '0px' : '140px'}) translateY(${secondaryBobPx}px) scale(${
                          isSecondarySpeaking ? 1.05 : activeTurn?.speaker === 'primary' ? 0.96 : 1
                        })`,
                      }}
                      className={`absolute z-10 flex items-end justify-center transition-all duration-700 ease-out ${
                        studentEntered ? 'opacity-100' : 'opacity-0'
                      } ${
                        project.aspectRatio === '9:16'
                          ? 'right-2 bottom-[25%] h-[34%] sm:h-[36%]'
                          : 'right-2 sm:right-4 bottom-[23%] h-[46%] sm:h-[52%]'
                      }`}
                    >
                      {isSecondarySpeaking && (
                        <div className="absolute -top-7 sm:-top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-white border-2 border-[#F47B32] shadow-md flex items-center gap-1.5 whitespace-nowrap z-20">
                          <span className="text-[10px] sm:text-[11px] font-bold text-[#071B4D]">
                            {shortSecondary} · Student
                          </span>
                          <span className="inline-flex items-end gap-0.5 h-3 shrink-0">
                            <span className="w-0.5 h-2 bg-[#F47B32]" />
                            <span className="w-0.5 h-3 bg-[#F47B32]" />
                            <span className="w-0.5 h-1.5 bg-[#F47B32]" />
                          </span>
                        </div>
                      )}
                      <div
                        className={`relative h-full w-auto inline-block drop-shadow-[0_10px_14px_rgba(7,27,77,0.38)] ${
                          shouldMirrorRight ? '-scale-x-100' : ''
                        }`}
                      >
                        <img
                          src={secondaryPoseUrl}
                          alt={secondaryCharacter.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-auto max-w-none object-contain object-bottom block select-none"
                        />
                        <MouthOverlaySvg
                          viseme={secondaryViseme}
                          anchor={mouthAnchorSecondary}
                          maskSuffix={`s-${secondaryCharacter.id}-${secondaryPose}`}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Lower-Third Subtitles (Toggleable via CC button) */}
                {captionsEnabled && (
                  <div className="absolute bottom-0 inset-x-0 bg-[#071B4D]/95 border-t-2 border-[#25B9E6] px-3 sm:px-4 py-2 sm:py-2.5 z-20">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] sm:text-[11px] font-bold tracking-wide text-[#F47B32]">
                        {subtitleKeyword}
                      </span>
                      <span className="text-[11px] text-[#20C5D8]">·</span>
                      <span className="text-[10px] sm:text-[11px] font-semibold text-white">
                        {activeSpeakerName}
                      </span>
                    </div>
                    {project.language !== 'Kannada' && (
                      <p className="text-xs sm:text-sm font-semibold text-white leading-snug line-clamp-2">
                        {subtitleEn}
                      </p>
                    )}
                    {project.language !== 'English' && subtitleKn && (
                      <p className="text-[11px] sm:text-xs font-medium text-[#25B9E6] mt-0.5 leading-snug line-clamp-2">
                        {subtitleKn}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* YouTube-Style Chapter Timeline Scrubber Bar */}
        {viewMode === 'interactive' && chapterTimeline.items.length > 0 && (
          <div className="mt-2.5 px-1 space-y-1.5">
            <div className="flex items-center gap-1">
              {chapterTimeline.items.map((seg) => {
                const isPast = seg.idx < activeSceneIndex;
                const isCurrent = seg.idx === activeSceneIndex;
                const segPct = isPast
                  ? 100
                  : isCurrent
                    ? Math.min(100, (sceneElapsedSec / seg.dur) * 100)
                    : 0;
                return (
                  <button
                    key={seg.scene.id}
                    type="button"
                    title={`Jump to Chapter ${seg.idx + 1}: ${seg.scene.sectionType} — ${seg.scene.title}`}
                    onClick={() => {
                      setLiveReply(null);
                      onSelectScene(seg.idx);
                    }}
                    style={{ flexGrow: seg.dur }}
                    className="group relative h-2.5 rounded-sm bg-white/20 overflow-hidden hover:h-3 transition-all cursor-pointer"
                  >
                    <span
                      style={{ width: `${segPct}%` }}
                      className="block h-full bg-[#F47B32] transition-all duration-150"
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span className="truncate font-medium">
                Chapter {activeSceneIndex + 1}/{project.scenes.length}:{' '}
                <strong className="text-white">{currentScene?.sectionType}</strong>
              </span>
              <span className="shrink-0 font-semibold text-white">
                {formatClock(overallElapsedSec)} / {formatClock(chapterTimeline.total)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* YouTube-Style Player Transport Controls & Share Bar */}
      <div className="px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 bg-white border-t border-slate-200">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={activeSceneIndex <= 0}
            onClick={() => {
              setLiveReply(null);
              onSelectScene(Math.max(0, activeSceneIndex - 1));
            }}
            aria-label="Previous chapter"
            className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] p-2 text-xs font-medium rounded-lg border border-slate-200 text-[#071B4D] hover:bg-slate-50 disabled:opacity-40"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play Class'}
          </button>

          <button
            type="button"
            disabled={activeSceneIndex + 1 >= project.scenes.length}
            onClick={() => {
              setLiveReply(null);
              onSelectScene(Math.min(project.scenes.length - 1, activeSceneIndex + 1));
            }}
            aria-label="Next chapter"
            className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] p-2 text-xs font-medium rounded-lg border border-slate-200 text-[#071B4D] hover:bg-slate-50 disabled:opacity-40"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              hardStopAudio();
              setLiveReply(null);
              onSelectScene(0);
            }}
            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{voiceEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCaptionsEnabled((v) => !v)}
            title="Toggle classroom captions"
            className={`inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              captionsEnabled
                ? 'border-[#25B9E6] bg-[#F5FAFD] text-[#071B4D]'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Subtitles className="w-3.5 h-3.5" />
            CC
          </button>

          <select
            value={playbackSpeed}
            onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
            aria-label="Playback speed"
            className="min-h-[38px] px-2 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-[#071B4D] tabular-nums"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
          </select>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Fullscreen theater view"
            aria-label="Toggle fullscreen"
            className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] p-2 text-xs font-medium rounded-lg border border-slate-200 text-[#071B4D] hover:bg-slate-50"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mp4Ready && renderJob?.mp4Url && (
            <button
              type="button"
              disabled={isSharing}
              onClick={() => {
                setDownloadError('');
                setIsSharing(true);
                void shareVideoMp4(
                  renderJob.mp4Url!,
                  renderJob.outputFileName,
                  project.name
                )
                  .catch((err) => {
                    const msg = err instanceof Error ? err.message : 'Unable to share MP4 video.';
                    setDownloadError(msg);
                    onNotice?.(msg);
                  })
                  .finally(() => setIsSharing(false));
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {isSharing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-[#25B9E6]" />
              )}
              {isSharing ? 'Preparing Share...' : 'Share Video'}
            </button>
          )}
          <button
            type="button"
            disabled={isDownloading || isPreparingMp4 || (isRenderingMp4 && !mp4Ready)}
            onClick={() => void handleDownloadOrPrepareMp4()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isDownloading || isPreparingMp4 || isRenderingMp4 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {isDownloading
              ? 'Downloading MP4...'
              : isPreparingMp4
                ? 'Preparing MP4...'
                : isRenderingMp4
                  ? `Rendering MP4 (${renderJob?.progress ?? 0}%)...`
                  : mp4Ready && renderJob?.mp4Url
                    ? `Download MP4 (${renderJob.fileSizeBytes ? `${Math.round(renderJob.fileSizeBytes / 1024)} KB` : 'Ready'})`
                    : 'Prepare & Download MP4'}
          </button>
        </div>
      </div>

      {downloadError && (
        <div className="px-4 py-2.5 bg-red-50 border-t border-red-200 flex items-center gap-2 text-xs font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{downloadError}</span>
        </div>
      )}

      {/* YouTube-Style Channel Header + Interactive Chapter Playlist Strip */}
      <div className="px-3 sm:px-4 py-3 bg-white border-t border-slate-100 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={NATTON_BRAND_LOGO_URL}
              alt="NATTON SkillX Junior"
              referrerPolicy="no-referrer"
              className="h-7 w-auto object-contain rounded border border-slate-200 px-1.5 py-0.5 bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#071B4D] truncate">
                {project.topic || project.name}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                NATTON SkillX Junior · Recorded Classroom Series · Teacher: {character.name.split('(')[0].trim()}
                {hasSecondary && secondaryCharacter
                  ? ` & Student: ${secondaryCharacter.name.split('(')[0].trim()}`
                  : ''}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#0E7490] shrink-0">
            {project.scenes.length} Chapters · Age {project.ageGroup}
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {project.scenes.map((sc, idx) => {
            const active = idx === activeSceneIndex;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setLiveReply(null);
                  onSelectScene(idx);
                }}
                className={`min-w-[155px] max-w-[190px] text-left rounded-lg border px-2.5 py-2 shrink-0 transition-colors ${
                  active
                    ? 'border-[#25B9E6] bg-[#F5FAFD]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  <span className={active ? 'text-[#25B9E6]' : 'text-slate-500'}>
                    {idx + 1}. {sc.sectionType}
                  </span>
                  <span className="text-slate-400 tabular-nums">{sc.durationSec}s</span>
                </div>
                <p className="text-xs font-semibold text-[#071B4D] truncate mt-0.5">{sc.title}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Two-Way Communication Bar */}
      <div className="px-4 py-3 bg-[#F5FAFD] border-t border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#071B4D]">
            <MessageCircle className="w-3.5 h-3.5 text-[#25B9E6]" />
            Two-Way Interactive Talk with {character.name.split('(')[0].trim()}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['Why does this work?', 'Give a fun quiz!', 'Show a real example'].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isReplying}
                onClick={() => void sendTwoWayMessage(prompt)}
                className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 bg-white text-[#071B4D] hover:border-[#25B9E6] transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTwoWayMessage(chatInput);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleMic}
            title="Speak a question using microphone"
            className={`p-2 rounded-lg border transition-colors shrink-0 ${
              isListening
                ? 'bg-[#F47B32] border-[#F47B32] text-white animate-pulse'
                : 'bg-white border-slate-200 text-[#071B4D] hover:border-[#25B9E6]'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={`Ask ${character.name.split('(')[0].trim()} a question and hear a lip-synced answer...`}
            className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
          />
          <button
            type="submit"
            disabled={isReplying || !chatInput.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {isReplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Talk
          </button>
        </form>
      </div>
    </div>
  );
};
