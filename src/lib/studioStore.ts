import {
  collection,
  deleteDoc,
  doc,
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
  VideoProject,
  VideoProviderConfig,
} from '../types/studio.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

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
      const scenes = scenesSnap.docs
        .map((s) => {
          const sd = s.data();
          return {
            id: s.id,
            order: Number(sd.order || 1),
            sectionType: sd.sectionType,
            title: sd.title,
            narrationEn: sd.narrationEn || '',
            narrationKn: sd.narrationKn || '',
            subtitleKeyword: sd.subtitleKeyword || 'LEARN',
            visualPrompt: sd.visualPrompt || '',
            structuredPrompt: sd.structuredPrompt || {
              characterIdentity: data.characterId,
              characterReference: '',
              characterClothing: '',
              environment: 'NATTON Future Learning World',
              action: 'Explaining concept',
              emotion: sd.emotion || 'Friendly',
              camera: sd.cameraStyle || 'Medium shot',
              lighting: 'Soft studio lighting',
              composition: data.aspectRatio,
              brandPalette: 'NATTON Navy, Cyan, Turquoise, Orange',
              animation: 'Smooth 3D motion',
              durationSec: Number(sd.durationSec || 6),
              aspectRatio: data.aspectRatio,
              negativePrompt: '',
            },
            environmentImage: '/src/assets/images/env_future_classroom_1797585183620.jpg',
            characterImage: '/src/assets/images/mascot_junior_robot_1797585176324.jpg',
            cameraStyle: sd.cameraStyle || 'Medium shot',
            emotion: sd.emotion || 'Friendly',
            transitionType: 'Crossfade' as const,
            sfxCue: 'Chime' as const,
            durationSec: Number(sd.durationSec || 6),
            status: sd.status || 'Queued',
          };
        })
        .sort((a, b) => a.order - b.order);

      projects.push({
        id: docSnap.id,
        name: data.name,
        topic: data.topic,
        ageGroup: data.ageGroup,
        language: data.language,
        durationSec: Number(data.durationSec || 30),
        aspectRatio: data.aspectRatio,
        resolution: data.resolution || '720p',
        fps: Number(data.fps || 24),
        characterId: data.characterId,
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
  const path = `projects/${project.id}`;
  try {
    const batch = writeBatch(db);
    const projectRef = doc(db, 'projects', project.id);
    batch.set(projectRef, {
      name: project.name.slice(0, 140),
      topic: project.topic.slice(0, 300),
      ageGroup: project.ageGroup,
      language: project.language,
      durationSec: Math.min(3600, Math.max(10, project.durationSec)),
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: project.fps,
      characterId: project.characterId.replace(/[^a-zA-Z0-9_-]/g, ''),
      voiceStyle: project.voiceStyle.slice(0, 80),
      templateId: project.templateId.slice(0, 80),
      status: project.status,
      ...(project.courseId ? { courseId: project.courseId.slice(0, 128) } : {}),
      ...(project.seriesName ? { seriesName: project.seriesName.slice(0, 140) } : {}),
      ...(project.episodeNumber ? { episodeNumber: project.episodeNumber } : {}),
      watermarkEnabled: project.watermarkEnabled,
      watermarkPosition: project.watermarkPosition,
      introEnabled: project.introEnabled,
      outroEnabled: project.outroEnabled,
      selectedThumbnailIndex: project.selectedThumbnailIndex,
      outputFileName: project.outputFileName.slice(0, 200),
      ...(project.renderJobId ? { renderJobId: project.renderJobId.slice(0, 128) } : {}),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const s of project.scenes) {
      const sceneRef = doc(db, 'projects', project.id, 'scenes', s.id);
      batch.set(sceneRef, {
        projectId: project.id,
        order: s.order,
        sectionType: s.sectionType,
        title: s.title.slice(0, 140),
        narrationEn: s.narrationEn.slice(0, 1200),
        narrationKn: s.narrationKn.slice(0, 1200),
        subtitleKeyword: s.subtitleKeyword.slice(0, 60),
        visualPrompt: s.visualPrompt.slice(0, 1000),
        cameraStyle: s.cameraStyle.slice(0, 100),
        emotion: s.emotion.slice(0, 60),
        durationSec: Math.min(120, Math.max(1, s.durationSec)),
        status: s.status,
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

export async function deleteProjectFromFirestore(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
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
        referenceImage: data.referenceImage || '/src/assets/images/mascot_junior_robot_1797585176324.jpg',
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
