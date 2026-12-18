import React, { useState } from 'react';
import { BookOpen, Film, LayoutTemplate, Play } from 'lucide-react';
import { VIDEO_TEMPLATES, VOICE_LIBRARY } from '../data/studioDefaults.ts';
import type {
  AgeGroup,
  CharacterProfile,
  CourseSeries,
  VideoLanguage,
  VideoTemplate,
  VoiceStyle,
} from '../types/studio.ts';

interface Props {
  mode: 'courses' | 'templates';
  characters: CharacterProfile[];
  courses: CourseSeries[];
  onCreateCourseSeries: (params: {
    title: string;
    mode: 'course' | 'series';
    ageGroup: AgeGroup;
    language: VideoLanguage;
    characterId: string;
    narratorVoice: VoiceStyle;
    lessonTitles: string[];
  }) => void;
  onUseTemplate: (tpl: VideoTemplate) => void;
}

export const CoursesAndTemplatesView: React.FC<Props> = ({
  mode,
  characters,
  courses,
  onCreateCourseSeries,
  onUseTemplate,
}) => {
  const [seriesMode, setSeriesMode] = useState<'course' | 'series'>('course');
  const [title, setTitle] = useState('AI for Kids');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('7-9');
  const [language, setLanguage] = useState<VideoLanguage>('English + Kannada');
  const [characterId, setCharacterId] = useState(characters[0]?.id || 'char-junior-mascot');
  const [narratorVoice, setNarratorVoice] = useState<VoiceStyle>('Friendly Robot');
  const [lessonsText, setLessonsText] = useState(
    [
      'What is AI?',
      'How AI Learns',
      'AI Around Us',
      'Chatbots',
      'Computer Vision',
      'AI Safety',
      'Creating with AI',
    ].join('\n')
  );
  const [templateFilter, setTemplateFilter] = useState('All');

  const handleModeSwitch = (m: 'course' | 'series') => {
    setSeriesMode(m);
    if (m === 'course') {
      setTitle('AI for Kids');
      setLessonsText(
        [
          'What is AI?',
          'How AI Learns',
          'AI Around Us',
          'Chatbots',
          'Computer Vision',
          'AI Safety',
          'Creating with AI',
        ].join('\n')
      );
    } else {
      setTitle('My First AI Adventure');
      setLessonsText(
        [
          'Episode 1: Meeting Junior Bot',
          'Episode 2: The Pattern Puzzle',
          'Episode 3: Helper Bots in the City',
          'Episode 4: Safe Smart Decisions',
          'Episode 5: Build Your Own Invention',
        ].join('\n')
      );
    }
  };

  const handleGenerateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const lessons = lessonsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (!title.trim() || lessons.length === 0) return;
    onCreateCourseSeries({
      title: title.trim(),
      mode: seriesMode,
      ageGroup,
      language,
      characterId,
      narratorVoice,
      lessonTitles: lessons,
    });
  };

  if (mode === 'templates') {
    const categories = ['All', ...Array.from(new Set(VIDEO_TEMPLATES.map((t) => t.category)))];
    const filtered =
      templateFilter === 'All'
        ? VIDEO_TEMPLATES
        : VIDEO_TEMPLATES.filter((t) => t.category === templateFilter);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#071B4D]">
              NATTON SkillX Junior Educational Templates
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              15 curriculum, storytelling, quiz, and outreach templates tailored to the NATTON Future Learning World.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {categories.slice(0, 6).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTemplateFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  templateFilter === cat
                    ? 'bg-white text-[#071B4D] shadow-xs'
                    : 'text-slate-600 hover:text-[#071B4D]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tpl, idx) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-[#25B9E6] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2 tabular-nums">
                  <span>{String(idx + 1).padStart(2, '0')}. {tpl.category}</span>
                  <span>{tpl.defaultDurationSec}s · {tpl.defaultAspectRatio}</span>
                </div>
                <h3 className="font-display font-bold text-base text-[#071B4D] mb-1.5">
                  {tpl.title}
                </h3>
                <p className="text-xs text-slate-600 mb-3 leading-relaxed">{tpl.description}</p>
                <p className="text-xs text-[#071B4D] bg-[#F5FAFD] border border-slate-100 rounded-lg p-2.5">
                  Sample: {tpl.sampleTopic}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] transition-colors whitespace-nowrap shrink-0"
                >
                  <LayoutTemplate className="w-3.5 h-3.5" />
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Course Mode & Episode Series Continuity
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Generate multi-lesson courses and episodic series that lock the exact same character, narrator voice, subtitle style, intro, and outro across every episode.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => handleModeSwitch('course')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              seriesMode === 'course' ? 'bg-white text-[#071B4D] shadow-xs' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Course Generator
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('series')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              seriesMode === 'series' ? 'bg-white text-[#071B4D] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            Episode Series
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleGenerateCourse}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-[#071B4D]">
            {seriesMode === 'course' ? 'Configure Course Curriculum' : 'Configure Episodic Series'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                {seriesMode === 'course' ? 'Course Title' : 'Series Name'}
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                Locked Persistent Character
              </label>
              <select
                value={characterId}
                onChange={(e) => setCharacterId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                Consistent Narrator Voice
              </label>
              <select
                value={narratorVoice}
                onChange={(e) => setNarratorVoice(e.target.value as VoiceStyle)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {VOICE_LIBRARY.map((v) => (
                  <option key={v.id} value={v.name}>{v.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Age Group</label>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="4-6">Age 4–6</option>
                <option value="7-9">Age 7–9</option>
                <option value="10-12">Age 10–12</option>
                <option value="13-15">Age 13–15</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as VideoLanguage)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="English">English</option>
                <option value="Kannada">Kannada</option>
                <option value="English + Kannada">English + Kannada</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">
              {seriesMode === 'course' ? 'Lessons (one per line)' : 'Episodes (one per line)'}
            </label>
            <textarea
              rows={7}
              value={lessonsText}
              onChange={(e) => setLessonsText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-sans"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors"
          >
            <Play className="w-4 h-4" />
            Generate All {seriesMode === 'course' ? 'Course Lessons' : 'Series Episodes'}
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#071B4D]">
            Saved Courses & Series ({courses.length})
          </h3>
          {courses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              Create your first course or episodic series to generate consistent multi-lesson projects automatically.
            </p>
          ) : (
            <div className="space-y-3">
              {courses.map((course) => {
                const char = characters.find((c) => c.id === course.characterId);
                return (
                  <div key={course.id} className="border border-slate-200 rounded-lg p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display font-bold text-sm text-[#071B4D]">{course.title}</p>
                      <span className="text-xs font-medium text-[#20C5D8] capitalize">
                        {course.mode}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {course.lessonTitles.length} lessons · Age {course.ageGroup} · {course.language}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Cast: {char?.name || course.characterId} · Voice: {course.narratorVoice}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
