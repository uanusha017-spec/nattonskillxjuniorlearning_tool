import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  BrandSettings,
  CharacterProfile,
  CourseSeries,
  DialogueTurn,
  HomeworkPack,
  HomeworkQuestionItem,
  SceneItem,
  StudyConceptNote,
  StudyVocabularyItem,
  VideoProject,
  VideoProviderConfig,
} from '../types/studio.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { normalizeCharacterId, resolveEnvironmentUrl } from './mascotHelper.ts';

const VALID_TRANSITIONS = new Set(['Crossfade', 'Slide Cyan', 'Zoom In', 'Clean Cut']);
const VALID_SFX = new Set(['Chime', 'Spark', 'Pop', 'Celebration', 'None']);
const VALID_SECTION_TYPES = new Set([
  'Hook',
  'Introduction',
  'Main Concept',
  'Real-World Example',
  'Interactive Question',
  'Conclusion',
  'Call to Action',
]);

function sanitizeId(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || fallback;
}

function sanitizeDialogueTurns(turns?: DialogueTurn[]): DialogueTurn[] | undefined {
  if (!Array.isArray(turns) || turns.length === 0) return undefined;
  return turns.slice(0, 10).map((t) => ({
    speaker: t.speaker === 'secondary' ? 'secondary' : 'primary',
    textEn: String(t.textEn || '').slice(0, 400),
    textKn: String(t.textKn || '').slice(0, 400),
    keyword: String(t.keyword || 'LEARN').slice(0, 40),
  }));
}

export async function fetchUserProjects(uid: string): Promise<VideoProject[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const projects: VideoProject[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const scenesSnap = await getDocs(
        query(collection(db, `projects/${docSnap.id}/scenes`), where('ownerId', '==', uid), limit(60))
      );
      const scenes: SceneItem[] = scenesSnap.docs
        .map((s) => {
          const sd = s.data();
          const secType = VALID_SECTION_TYPES.has(sd.sectionType) ? sd.sectionType : 'Main Concept';
          const trans = VALID_TRANSITIONS.has(sd.transitionType) ? sd.transitionType : 'Crossfade';
          const sfx = VALID_SFX.has(sd.sfxCue) ? sd.sfxCue : 'Chime';
          return {
            id: s.id,
            order: Number(sd.order || 1),
            sectionType: secType as SceneItem['sectionType'],
            title: sd.title || 'Lesson Scene',
            narrationEn: sd.narrationEn || '',
            narrationKn: sd.narrationKn || '',
            ...(Array.isArray(sd.dialogueTurns) && sd.dialogueTurns.length > 0
              ? { dialogueTurns: sd.dialogueTurns as DialogueTurn[] }
              : {}),
            subtitleKeyword: sd.subtitleKeyword || 'LEARN',
            visualPrompt: sd.visualPrompt || '',
            structuredPrompt: {
              characterIdentity: data.characterId,
              characterReference: sd.characterImage && !sd.characterImage.includes('mascot_junior_robot') ? sd.characterImage : '/assets/mascot/chiku_stand.png',
              characterClothing: '',
              environment: 'Sunlit Green-Board Classroom',
              action: 'Explaining concept on classroom green board',
              emotion: sd.emotion || 'Friendly',
              camera: sd.cameraStyle || 'Medium shot',
              lighting: 'Warm sunlit classroom lighting',
              composition: data.aspectRatio,
              brandPalette: 'NATTON Navy, Cyan, Turquoise, Orange',
              animation: 'BYJU\'S-style two-way cartoon dialogue with lip-sync',
              durationSec: Number(sd.durationSec || 6),
              aspectRatio: data.aspectRatio,
              negativePrompt: '',
            },
            environmentImage: resolveEnvironmentUrl(sd.environmentImage),
            characterImage: sd.characterImage && !sd.characterImage.includes('mascot_junior_robot') && !sd.characterImage.includes('char_') ? sd.characterImage : '/assets/mascot/chiku_stand.png',
            cameraStyle: sd.cameraStyle || 'Medium shot',
            emotion: sd.emotion || 'Friendly',
            transitionType: trans as SceneItem['transitionType'],
            sfxCue: sfx as SceneItem['sfxCue'],
            durationSec: Number(sd.durationSec || 6),
            status: sd.status || 'Queued',
          };
        })
        .sort((a, b) => a.order - b.order);

      projects.push({
        id: docSnap.id,
        name: data.name,
        topic: data.topic,
        ...(Array.isArray(data.subTopics) ? { subTopics: data.subTopics as string[] } : {}),
        ...(data.previousProjectId ? { previousProjectId: String(data.previousProjectId) } : {}),
        ...(data.previousTopic ? { previousTopic: String(data.previousTopic) } : {}),
        ...(data.lessonSummary ? { lessonSummary: String(data.lessonSummary) } : {}),
        ...(data.homeworkId ? { homeworkId: String(data.homeworkId) } : {}),
        ageGroup: data.ageGroup,
        language: data.language,
        durationSec: Number(data.durationSec || 30),
        aspectRatio: data.aspectRatio,
        resolution: data.resolution || '720p',
        fps: Number(data.fps || 24),
        characterId: normalizeCharacterId(data.characterId),
        ...(data.secondaryCharacterId ? { secondaryCharacterId: normalizeCharacterId(data.secondaryCharacterId) } : {}),
        twoWayDialogueEnabled: data.twoWayDialogueEnabled ?? true,
        voiceStyle: data.voiceStyle,
        templateId: data.templateId,
        status: data.status,
        courseId: data.courseId,
        seriesName: data.seriesName,
        episodeNumber: data.episodeNumber,
        watermarkEnabled: data.watermarkEnabled ?? true,
        watermarkPosition: data.watermarkPosition || 'Top-right',
        introEnabled: data.introEnabled ?? true,
        outroEnabled: data.outroEnabled ?? true,
        musicTrackId: 'music-future-wonder',
        selectedThumbnailIndex: Number(data.selectedThumbnailIndex || 0),
        outputFileName: data.outputFileName || 'NATTON_Junior_Video.mp4',
        renderJobId: data.renderJobId,
        scenes,
        ownerId: data.ownerId,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      });
    }
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProjectToFirestore(project: VideoProject, uid: string): Promise<void> {
  const projectId = sanitizeId(project.id, `proj_${Date.now()}`);
  const path = `projects/${projectId}`;
  try {
    const projectRef = doc(db, 'projects', projectId);
    const existingSnap = await getDoc(projectRef);

    const safeName = (project.name || project.topic || 'NATTON Lesson').trim().slice(0, 140) || 'NATTON Lesson';
    const safeTopic = (project.topic || project.name || 'Educational Topic').trim().slice(0, 300) || 'Educational Topic';
    const safeCharId = sanitizeId(project.characterId, 'char-chiku-mascot');
    const safeSecCharId = project.secondaryCharacterId
      ? sanitizeId(project.secondaryCharacterId, '')
      : '';
    const safeThumbIdx = Math.min(2, Math.max(0, Number(project.selectedThumbnailIndex) || 0));
    const safeEpNum =
      typeof project.episodeNumber === 'number' && project.episodeNumber >= 1 && project.episodeNumber <= 500
        ? project.episodeNumber
        : undefined;

    const safeSubTopics = Array.isArray(project.subTopics)
      ? project.subTopics
          .map((s) => String(s || '').trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 20)
      : undefined;
    const safePrevProjId = project.previousProjectId
      ? sanitizeId(project.previousProjectId, '')
      : '';
    const safePrevTopic = project.previousTopic
      ? String(project.previousTopic).trim().slice(0, 300)
      : '';
    const safeLessonSummary = project.lessonSummary
      ? String(project.lessonSummary).trim().slice(0, 1500)
      : '';
    const safeHomeworkId = project.homeworkId
      ? sanitizeId(project.homeworkId, '')
      : '';

    if (existingSnap.exists()) {
      await updateDoc(projectRef, {
        name: safeName,
        topic: safeTopic,
        ...(safeSubTopics ? { subTopics: safeSubTopics } : {}),
        ...(safePrevProjId ? { previousProjectId: safePrevProjId } : {}),
        ...(safePrevTopic ? { previousTopic: safePrevTopic } : {}),
        ...(safeLessonSummary ? { lessonSummary: safeLessonSummary } : {}),
        ...(safeHomeworkId ? { homeworkId: safeHomeworkId } : {}),
        ageGroup: project.ageGroup,
        language: project.language,
        durationSec: Math.min(3600, Math.max(10, Number(project.durationSec) || 30)),
        aspectRatio: project.aspectRatio,
        resolution: project.resolution,
        fps: Math.min(60, Math.max(15, Number(project.fps) || 24)),
        characterId: safeCharId,
        ...(safeSecCharId ? { secondaryCharacterId: safeSecCharId } : {}),
        twoWayDialogueEnabled: Boolean(project.twoWayDialogueEnabled ?? true),
        voiceStyle: (project.voiceStyle || 'Friendly Robot').slice(0, 80),
        templateId: (project.templateId || 'tpl-what-is-ai').slice(0, 80),
        watermarkEnabled: Boolean(project.watermarkEnabled),
        watermarkPosition: project.watermarkPosition,
        introEnabled: Boolean(project.introEnabled),
        outroEnabled: Boolean(project.outroEnabled),
        selectedThumbnailIndex: safeThumbIdx,
        outputFileName: (project.outputFileName || 'NATTON_Junior_Video.mp4').slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const batch = writeBatch(db);
    batch.set(projectRef, {
      name: safeName,
      topic: safeTopic,
      ...(safeSubTopics ? { subTopics: safeSubTopics } : {}),
      ...(safePrevProjId ? { previousProjectId: safePrevProjId } : {}),
      ...(safePrevTopic ? { previousTopic: safePrevTopic } : {}),
      ...(safeLessonSummary ? { lessonSummary: safeLessonSummary } : {}),
      ...(safeHomeworkId ? { homeworkId: safeHomeworkId } : {}),
      ageGroup: project.ageGroup,
      language: project.language,
      durationSec: Math.min(3600, Math.max(10, Number(project.durationSec) || 30)),
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: Math.min(60, Math.max(15, Number(project.fps) || 24)),
      characterId: safeCharId,
      ...(safeSecCharId ? { secondaryCharacterId: safeSecCharId } : {}),
      twoWayDialogueEnabled: Boolean(project.twoWayDialogueEnabled ?? true),
      voiceStyle: (project.voiceStyle || 'Friendly Robot').slice(0, 80),
      templateId: (project.templateId || 'tpl-what-is-ai').slice(0, 80),
      status: project.status,
      ...(project.courseId ? { courseId: project.courseId.slice(0, 128) } : {}),
      ...(project.seriesName ? { seriesName: project.seriesName.slice(0, 140) } : {}),
      ...(safeEpNum !== undefined ? { episodeNumber: safeEpNum } : {}),
      watermarkEnabled: Boolean(project.watermarkEnabled),
      watermarkPosition: project.watermarkPosition,
      introEnabled: Boolean(project.introEnabled),
      outroEnabled: Boolean(project.outroEnabled),
      selectedThumbnailIndex: safeThumbIdx,
      outputFileName: (project.outputFileName || 'NATTON_Junior_Video.mp4').slice(0, 200),
      ...(project.renderJobId ? { renderJobId: project.renderJobId.slice(0, 128) } : {}),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let idx = 0; idx < project.scenes.length; idx++) {
      const s = project.scenes[idx];
      const sceneId = sanitizeId(s.id, `scene_${idx + 1}`);
      const sceneRef = doc(db, 'projects', projectId, 'scenes', sceneId);
      const turns = sanitizeDialogueTurns(s.dialogueTurns);
      const safeOrder = Math.min(200, Math.max(1, Number(s.order) || idx + 1));
      batch.set(sceneRef, {
        projectId,
        order: safeOrder,
        sectionType: VALID_SECTION_TYPES.has(s.sectionType) ? s.sectionType : 'Main Concept',
        title: (s.title || `Scene ${safeOrder}`).trim().slice(0, 140) || `Scene ${safeOrder}`,
        narrationEn: String(s.narrationEn || '').slice(0, 1200),
        narrationKn: String(s.narrationKn || '').slice(0, 1200),
        ...(turns ? { dialogueTurns: turns } : {}),
        subtitleKeyword: String(s.subtitleKeyword || 'LEARN').slice(0, 60),
        visualPrompt: String(s.visualPrompt || '').slice(0, 1000),
        ...(s.environmentImage ? { environmentImage: s.environmentImage.slice(0, 300) } : {}),
        ...(s.characterImage ? { characterImage: s.characterImage.slice(0, 300) } : {}),
        cameraStyle: String(s.cameraStyle || 'Medium shot').slice(0, 100),
        emotion: String(s.emotion || 'Friendly').slice(0, 60),
        transitionType: VALID_TRANSITIONS.has(s.transitionType) ? s.transitionType : 'Crossfade',
        sfxCue: VALID_SFX.has(s.sfxCue) ? s.sfxCue : 'Chime',
        durationSec: Math.min(120, Math.max(1, Number(s.durationSec) || 6)),
        status: s.status || 'Queued',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateProjectStatusInFirestore(
  projectId: string,
  status: VideoProject['status'],
  outputFileName?: string,
  renderJobId?: string
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status,
      ...(outputFileName ? { outputFileName: outputFileName.slice(0, 200) } : {}),
      ...(renderJobId ? { renderJobId: renderJobId.slice(0, 128) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateProjectMetadataInFirestore(
  projectId: string,
  patch: Partial<VideoProject>
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) payload.name = patch.name.trim().slice(0, 140) || 'NATTON Lesson';
    if (patch.topic !== undefined) payload.topic = patch.topic.trim().slice(0, 300) || 'Lesson';
    if (patch.subTopics !== undefined) {
      payload.subTopics = patch.subTopics.map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 20);
    }
    if (patch.previousProjectId !== undefined && patch.previousProjectId) {
      payload.previousProjectId = sanitizeId(patch.previousProjectId, '');
    }
    if (patch.previousTopic !== undefined) payload.previousTopic = patch.previousTopic.slice(0, 300);
    if (patch.lessonSummary !== undefined) payload.lessonSummary = patch.lessonSummary.slice(0, 1500);
    if (patch.homeworkId !== undefined && patch.homeworkId) {
      payload.homeworkId = sanitizeId(patch.homeworkId, '');
    }
    if (patch.ageGroup !== undefined) payload.ageGroup = patch.ageGroup;
    if (patch.language !== undefined) payload.language = patch.language;
    if (patch.durationSec !== undefined) payload.durationSec = Math.min(3600, Math.max(10, patch.durationSec));
    if (patch.aspectRatio !== undefined) payload.aspectRatio = patch.aspectRatio;
    if (patch.resolution !== undefined) payload.resolution = patch.resolution;
    if (patch.fps !== undefined) payload.fps = Math.min(60, Math.max(15, patch.fps));
    if (patch.characterId !== undefined) payload.characterId = sanitizeId(patch.characterId, 'char-chiku-mascot');
    if (patch.secondaryCharacterId !== undefined) {
      payload.secondaryCharacterId = sanitizeId(patch.secondaryCharacterId, 'char-anaya-girl');
    }
    if (patch.twoWayDialogueEnabled !== undefined) payload.twoWayDialogueEnabled = patch.twoWayDialogueEnabled;
    if (patch.voiceStyle !== undefined) payload.voiceStyle = patch.voiceStyle.slice(0, 80);
    if (patch.templateId !== undefined) payload.templateId = patch.templateId.slice(0, 80);
    if (patch.watermarkEnabled !== undefined) payload.watermarkEnabled = patch.watermarkEnabled;
    if (patch.watermarkPosition !== undefined) payload.watermarkPosition = patch.watermarkPosition;
    if (patch.introEnabled !== undefined) payload.introEnabled = patch.introEnabled;
    if (patch.outroEnabled !== undefined) payload.outroEnabled = patch.outroEnabled;
    if (patch.selectedThumbnailIndex !== undefined) {
      payload.selectedThumbnailIndex = Math.min(2, Math.max(0, patch.selectedThumbnailIndex));
    }
    if (patch.outputFileName !== undefined) payload.outputFileName = patch.outputFileName.slice(0, 200);

    await updateDoc(doc(db, 'projects', projectId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncScenesToFirestore(
  projectId: string,
  scenes: SceneItem[],
  uid: string
): Promise<void> {
  const safeProjId = sanitizeId(projectId, '');
  if (!safeProjId || scenes.length === 0) return;
  const path = `projects/${safeProjId}/scenes`;
  try {
    const batch = writeBatch(db);
    for (let idx = 0; idx < scenes.length; idx++) {
      const s = scenes[idx];
      const sceneId = sanitizeId(s.id, `scene_${idx + 1}`);
      const sceneRef = doc(db, 'projects', safeProjId, 'scenes', sceneId);
      const turns = sanitizeDialogueTurns(s.dialogueTurns);
      const safeOrder = Math.min(200, Math.max(1, Number(s.order) || idx + 1));
      batch.update(sceneRef, {
        order: safeOrder,
        sectionType: VALID_SECTION_TYPES.has(s.sectionType) ? s.sectionType : 'Main Concept',
        title: (s.title || `Scene ${safeOrder}`).trim().slice(0, 140) || `Scene ${safeOrder}`,
        narrationEn: String(s.narrationEn || '').slice(0, 1200),
        narrationKn: String(s.narrationKn || '').slice(0, 1200),
        ...(turns ? { dialogueTurns: turns } : {}),
        subtitleKeyword: String(s.subtitleKeyword || 'LEARN').slice(0, 60),
        visualPrompt: String(s.visualPrompt || '').slice(0, 1000),
        ...(s.environmentImage ? { environmentImage: s.environmentImage.slice(0, 300) } : {}),
        ...(s.characterImage ? { characterImage: s.characterImage.slice(0, 300) } : {}),
        cameraStyle: String(s.cameraStyle || 'Medium shot').slice(0, 100),
        emotion: String(s.emotion || 'Friendly').slice(0, 60),
        transitionType: VALID_TRANSITIONS.has(s.transitionType) ? s.transitionType : 'Crossfade',
        sfxCue: VALID_SFX.has(s.sfxCue) ? s.sfxCue : 'Chime',
        durationSec: Math.min(120, Math.max(1, Number(s.durationSec) || 6)),
        status: s.status || 'Queued',
        updatedAt: serverTimestamp(),
      });
    }
    void uid;
    await batch.commit();
  } catch {
    // Non-fatal if individual scene docs were not yet created in Firestore
  }
}

export async function deleteProjectFromFirestore(projectId: string, uid?: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const batch = writeBatch(db);
    if (uid) {
      const scenesSnap = await getDocs(
        query(collection(db, `projects/${projectId}/scenes`), where('ownerId', '==', uid), limit(100))
      );
      for (const s of scenesSnap.docs) {
        batch.delete(s.ref);
      }
    }
    batch.delete(doc(db, 'projects', projectId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserCharacters(uid: string): Promise<CharacterProfile[]> {
  const path = 'characters';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        characterCode: data.characterCode,
        name: data.name,
        roleType: data.roleType,
        ageCategory: data.ageCategory,
        genderPresentation: data.genderPresentation || '',
        faceReference: data.faceReference || '',
        hairStyle: data.hairStyle || '',
        clothing: data.clothing || '',
        clothingColors: data.clothingColors || '',
        accessories: data.accessories || '',
        bodyProportions: data.bodyProportions || '',
        renderingStyle: data.renderingStyle || 'Premium 3D educational cartoon',
        voiceStyle: data.voiceStyle,
        personality: data.personality || '',
        speakingStyle: data.speakingStyle || '',
        description: data.description || '',
        referenceImage: data.referenceImage && !data.referenceImage.includes('mascot_junior_robot') ? data.referenceImage : '/assets/mascot/chiku_stand.png',
        negativePrompt: data.negativePrompt || '',
        seed: data.seed || '',
        isLocked: Boolean(data.isLocked),
        isMascot: Boolean(data.isMascot),
        ownerId: data.ownerId,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCharacterToFirestore(character: CharacterProfile, uid: string): Promise<void> {
  const path = `characters/${character.id}`;
  try {
    await setDoc(doc(db, 'characters', character.id), {
      characterCode: character.characterCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
      name: character.name.slice(0, 100),
      roleType: character.roleType,
      ageCategory: character.ageCategory.slice(0, 40),
      genderPresentation: character.genderPresentation.slice(0, 40),
      faceReference: character.faceReference.slice(0, 300),
      hairStyle: character.hairStyle.slice(0, 120),
      clothing: character.clothing.slice(0, 200),
      clothingColors: character.clothingColors.slice(0, 120),
      accessories: character.accessories.slice(0, 160),
      bodyProportions: character.bodyProportions.slice(0, 120),
      renderingStyle: character.renderingStyle.slice(0, 120),
      voiceStyle: character.voiceStyle.slice(0, 80),
      personality: character.personality.slice(0, 200),
      speakingStyle: character.speakingStyle.slice(0, 160),
      description: character.description.slice(0, 600),
      referenceImage: character.referenceImage.slice(0, 300),
      negativePrompt: character.negativePrompt.slice(0, 600),
      seed: character.seed.slice(0, 64),
      isLocked: character.isLocked,
      isMascot: character.isMascot,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserCourses(uid: string): Promise<CourseSeries[]> {
  const path = 'courses';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: data.title,
        mode: data.mode,
        ageGroup: data.ageGroup,
        language: data.language,
        characterId: data.characterId,
        narratorVoice: data.narratorVoice,
        lessonTitles: Array.isArray(data.lessonTitles) ? data.lessonTitles : [],
        projectIds: [],
        ownerId: data.ownerId,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCourseToFirestore(course: CourseSeries, uid: string): Promise<void> {
  const path = `courses/${course.id}`;
  try {
    await setDoc(doc(db, 'courses', course.id), {
      title: course.title.slice(0, 140),
      mode: course.mode,
      ageGroup: course.ageGroup,
      language: course.language,
      characterId: course.characterId.replace(/[^a-zA-Z0-9_-]/g, ''),
      narratorVoice: course.narratorVoice.slice(0, 80),
      lessonTitles: course.lessonTitles.slice(0, 20).map((t) => t.slice(0, 140)),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveBrandSettingsToFirestore(
  settings: BrandSettings,
  uid: string
): Promise<void> {
  const path = 'brandSettings/default';
  try {
    await setDoc(doc(db, 'brandSettings', 'default'), {
      organizationName: settings.organizationName.slice(0, 120),
      tagline: settings.tagline.slice(0, 160),
      website: settings.website.slice(0, 160),
      socialHandle: settings.socialHandle.slice(0, 120),
      contactInfo: settings.contactInfo.slice(0, 160),
      defaultWatermark: settings.defaultWatermark,
      defaultWatermarkPosition: settings.defaultWatermarkPosition,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProviderToFirestore(
  provider: VideoProviderConfig,
  uid: string
): Promise<void> {
  const path = `providers/${provider.providerKey}`;
  try {
    await setDoc(doc(db, 'providers', provider.providerKey), {
      providerKey: provider.providerKey,
      name: provider.name.slice(0, 100),
      kind: provider.kind,
      enabled: provider.enabled,
      endpointUrl: provider.endpointUrl.slice(0, 240),
      hardwareTarget: provider.hardwareTarget.slice(0, 100),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function sanitizeHomeworkItems(items?: HomeworkQuestionItem[]): HomeworkQuestionItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 40).map((it, idx) => ({
    id: sanitizeId(it.id, `hw_q_${idx + 1}`),
    type: it.type === 'fill_blank' || it.type === 'short_qa' ? it.type : 'mcq',
    subTopic: String(it.subTopic || 'Concept').slice(0, 120),
    question: String(it.question || '').slice(0, 400),
    ...(Array.isArray(it.options) && it.options.length > 0
      ? { options: it.options.slice(0, 6).map((o) => String(o || '').slice(0, 160)) }
      : {}),
    answer: String(it.answer || '').slice(0, 400),
    explanation: String(it.explanation || '').slice(0, 400),
  }));
}

function sanitizeConceptNotes(notes?: StudyConceptNote[]): StudyConceptNote[] | undefined {
  if (!Array.isArray(notes) || notes.length === 0) return undefined;
  return notes.slice(0, 20).map((n) => ({
    subTopic: String(n.subTopic || '').slice(0, 120),
    keyPoint: String(n.keyPoint || '').slice(0, 120),
    teacherExplanation: String(n.teacherExplanation || '').slice(0, 500),
    realWorldExample: String(n.realWorldExample || '').slice(0, 400),
  }));
}

function sanitizeVocabulary(vocab?: StudyVocabularyItem[]): StudyVocabularyItem[] | undefined {
  if (!Array.isArray(vocab) || vocab.length === 0) return undefined;
  return vocab.slice(0, 30).map((v) => ({
    term: String(v.term || '').slice(0, 80),
    meaning: String(v.meaning || '').slice(0, 240),
  }));
}

export async function fetchUserHomeworkPacks(uid: string): Promise<HomeworkPack[]> {
  const path = 'homeworkPacks';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          projectId: String(data.projectId || ''),
          projectName: String(data.projectName || data.mainTopic || 'NATTON Lesson'),
          mainTopic: String(data.mainTopic || 'Educational Chapter'),
          subTopics: Array.isArray(data.subTopics) ? (data.subTopics as string[]) : [],
          ...(data.previousProjectId ? { previousProjectId: String(data.previousProjectId) } : {}),
          ...(data.previousTopic ? { previousTopic: String(data.previousTopic) } : {}),
          teacherName: String(data.teacherName || 'Teacher'),
          studentName: String(data.studentName || 'Student'),
          ageGroup: data.ageGroup || '7-9',
          language: data.language || 'English',
          lessonSummary: String(data.lessonSummary || ''),
          items: Array.isArray(data.items) ? (data.items as HomeworkQuestionItem[]) : [],
          ...(Array.isArray(data.studyConceptNotes)
            ? { studyConceptNotes: data.studyConceptNotes as StudyConceptNote[] }
            : {}),
          ...(Array.isArray(data.studyVocabulary)
            ? { studyVocabulary: data.studyVocabulary as StudyVocabularyItem[] }
            : {}),
          ...(data.studyFunFact ? { studyFunFact: String(data.studyFunFact) } : {}),
          ...(data.studyActivity ? { studyActivity: String(data.studyActivity) } : {}),
          ...(Array.isArray(data.studyPracticeItems)
            ? { studyPracticeItems: data.studyPracticeItems as HomeworkQuestionItem[] }
            : {}),
          completedForNextDay: Boolean(data.completedForNextDay),
          createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        } as HomeworkPack;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveHomeworkPackToFirestore(pack: HomeworkPack, uid: string): Promise<void> {
  const hwId = sanitizeId(pack.id, `hw_${Date.now()}`);
  const projId = sanitizeId(pack.projectId, `proj_${Date.now()}`);
  const path = `homeworkPacks/${hwId}`;
  try {
    const ref = doc(db, 'homeworkPacks', hwId);
    const existingSnap = await getDoc(ref);
    const safeSubTopics = (pack.subTopics || [])
      .map((s) => String(s || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 20);
    const safeConceptNotes = sanitizeConceptNotes(pack.studyConceptNotes);
    const safeVocab = sanitizeVocabulary(pack.studyVocabulary);
    const safePractice = pack.studyPracticeItems
      ? sanitizeHomeworkItems(pack.studyPracticeItems)
      : undefined;

    const basePayload = {
      projectName: (pack.projectName || pack.mainTopic || 'NATTON Lesson').trim().slice(0, 140),
      mainTopic: (pack.mainTopic || pack.projectName || 'Lesson').trim().slice(0, 300),
      subTopics: safeSubTopics,
      ...(pack.previousProjectId
        ? { previousProjectId: sanitizeId(pack.previousProjectId, 'prev') }
        : {}),
      ...(pack.previousTopic ? { previousTopic: String(pack.previousTopic).slice(0, 300) } : {}),
      teacherName: (pack.teacherName || 'Teacher').trim().slice(0, 100),
      studentName: (pack.studentName || 'Student').trim().slice(0, 100),
      ageGroup: pack.ageGroup,
      language: pack.language,
      lessonSummary: String(pack.lessonSummary || '').slice(0, 1500),
      items: sanitizeHomeworkItems(pack.items),
      ...(safeConceptNotes ? { studyConceptNotes: safeConceptNotes } : {}),
      ...(safeVocab ? { studyVocabulary: safeVocab } : {}),
      ...(pack.studyFunFact ? { studyFunFact: String(pack.studyFunFact).slice(0, 800) } : {}),
      ...(pack.studyActivity ? { studyActivity: String(pack.studyActivity).slice(0, 800) } : {}),
      ...(safePractice ? { studyPracticeItems: safePractice } : {}),
      completedForNextDay: Boolean(pack.completedForNextDay),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, basePayload);
      return;
    }

    await setDoc(ref, {
      projectId: projId,
      ...basePayload,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateHomeworkStatusInFirestore(
  homeworkId: string,
  completedForNextDay: boolean
): Promise<void> {
  const hwId = sanitizeId(homeworkId, '');
  if (!hwId) return;
  const path = `homeworkPacks/${hwId}`;
  try {
    await updateDoc(doc(db, 'homeworkPacks', hwId), {
      completedForNextDay: Boolean(completedForNextDay),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if doc hasn't synced yet
  }
}

export async function deleteHomeworkPackFromFirestore(homeworkId: string): Promise<void> {
  const hwId = sanitizeId(homeworkId, '');
  if (!hwId) return;
  const path = `homeworkPacks/${hwId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'homeworkPacks', hwId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
