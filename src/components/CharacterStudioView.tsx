import React, { useState } from 'react';
import { Lock, Plus, ShieldCheck, Unlock, UserCheck } from 'lucide-react';
import { DEFAULT_CHARACTERS, GLOBAL_NEGATIVE_PROMPT, VOICE_LIBRARY } from '../data/studioDefaults.ts';
import type { CharacterProfile, CharacterRoleType, VoiceStyle } from '../types/studio.ts';

interface Props {
  characters: CharacterProfile[];
  selectedCharacterId: string;
  onSelectCharacter: (id: string) => void;
  onSaveCharacter: (char: CharacterProfile) => void;
  onToggleLock: (id: string) => void;
}

const ROLE_TYPES: CharacterRoleType[] = [
  'Friendly AI Robot',
  'Child Boy',
  'Child Girl',
  'Teacher',
  'Parent',
  'Scientist',
  'Astronaut',
  'Coding Mentor',
  'Animal Character',
  'Fantasy Educational',
];

const REFERENCE_IMAGE_OPTIONS = [
  { label: 'Chiku (Friendly Teal Robot)', url: '/assets/mascot/chiku_stand.png' },
  { label: 'Chiku 2.0 (Sleek White-Trim Robot)', url: '/assets/mascot/chiku_2_stand.png' },
  { label: 'Anaya (Curious Schoolgirl)', url: '/assets/mascot/anaya_stand.png' },
  { label: 'Ajji (Warm Storyteller Grandmother)', url: '/assets/mascot/ajji_stand.png' },
];

export const CharacterStudioView: React.FC<Props> = ({
  characters,
  selectedCharacterId,
  onSelectCharacter,
  onSaveCharacter,
  onToggleLock,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [roleType, setRoleType] = useState<CharacterRoleType>('Friendly AI Robot');
  const [ageCategory, setAgeCategory] = useState('Age 7-12');
  const [genderPresentation, setGenderPresentation] = useState('Neutral');
  const [faceReference, setFaceReference] = useState('Warm expressive eyes, cheerful friendly smile');
  const [hairStyle, setHairStyle] = useState('Neat modern style');
  const [clothing, setClothing] = useState('Navy educational jacket with cyan collar');
  const [clothingColors, setClothingColors] = useState('Navy #071B4D, Cyan #25B9E6, Orange #F47B32');
  const [accessories, setAccessories] = useState('Turquoise smart learning badge');
  const [bodyProportions, setBodyProportions] = useState('Friendly 4.5-head 3D animated proportions');
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>('Friendly Female Teacher');
  const [personality, setPersonality] = useState('Curious, encouraging, child-safe mentor');
  const [speakingStyle, setSpeakingStyle] = useState('Clear, warm, interactive explanations');
  const [description, setDescription] = useState('');
  const [referenceImage, setReferenceImage] = useState(REFERENCE_IMAGE_OPTIONS[0].url);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = `char-${Date.now()}`;
    const newChar: CharacterProfile = {
      id,
      characterCode: `NATTON-CHAR-${String(characters.length + 1).padStart(2, '0')}`,
      name: name.trim(),
      roleType,
      ageCategory,
      genderPresentation,
      faceReference,
      hairStyle,
      clothing,
      clothingColors,
      accessories,
      bodyProportions,
      renderingStyle: 'Premium 3D educational cartoon',
      voiceStyle,
      personality,
      speakingStyle,
      description: description.trim() || `${name.trim()} — persistent NATTON SkillX Junior character.`,
      referenceImage,
      negativePrompt: GLOBAL_NEGATIVE_PROMPT,
      seed: `NATTON-SEED-${Math.floor(1000 + Math.random() * 8999)}`,
      isLocked: true,
      isMascot: false,
      ownerId: 'local',
    };
    onSaveCharacter(newChar);
    onSelectCharacter(id);
    setName('');
    setDescription('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Character Consistency & Continuity Engine
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Lock a character reference to enforce identical face, hairstyle, outfit, and style across every scene, episode, and course.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showCreateForm ? 'Close Creator' : 'Create Persistent Character'}
        </button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-display text-lg font-bold text-[#071B4D]">
              New Persistent Character Identity
            </h3>
            <span className="text-xs font-medium text-[#20C5D8]">
              Style: Premium 3D Educational Cartoon
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Character Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Professor Spark"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Character Role</label>
              <select
                value={roleType}
                onChange={(e) => setRoleType(e.target.value as CharacterRoleType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {ROLE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>{rt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Age Category</label>
              <input
                value={ageCategory}
                onChange={(e) => setAgeCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Gender Presentation</label>
              <input
                value={genderPresentation}
                onChange={(e) => setGenderPresentation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Voice Style</label>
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
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Visual Reference Asset</label>
              <select
                value={referenceImage}
                onChange={(e) => setReferenceImage(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {REFERENCE_IMAGE_OPTIONS.map((opt) => (
                  <option key={opt.url} value={opt.url}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Face Reference</label>
              <input
                value={faceReference}
                onChange={(e) => setFaceReference(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Hair / Antenna Style</label>
              <input
                value={hairStyle}
                onChange={(e) => setHairStyle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Clothing & Colors</label>
              <input
                value={clothing}
                onChange={(e) => setClothing(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Accessories</label>
              <input
                value={accessories}
                onChange={(e) => setAccessories(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Body Proportions</label>
              <input
                value={bodyProportions}
                onChange={(e) => setBodyProportions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#071B4D] mb-1">Personality & Speaking Style</label>
              <input
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Character Continuity Notes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe key recurring educational behaviors and visual traits..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#071B4D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] transition-colors"
            >
              <Lock className="w-4 h-4" />
              Save & Lock Character
            </button>
          </div>
        </form>
      )}

      {/* Character Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {characters.map((char) => {
          const isSelected = char.id === selectedCharacterId;
          return (
            <div
              key={char.id}
              className={`bg-white rounded-xl border p-5 transition-colors ${
                isSelected ? 'border-[#25B9E6] ring-2 ring-[#25B9E6]/20' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className="w-24 h-24 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-gradient-to-b from-[#F5FAFD] to-sky-50 p-1.5">
                  <img
                    src={char.referenceImage}
                    alt={char.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-[#071B4D] truncate">
                      {char.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onToggleLock(char.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        char.isLocked
                          ? 'bg-[#071B4D] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {char.isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      {char.isLocked ? 'Locked' : 'Lock Character'}
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {char.characterCode} · {char.roleType} · {char.ageCategory}
                    {char.isMascot ? ' · Permanent Mascot' : ''}
                  </p>

                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">{char.description}</p>

                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                    <div>
                      <span className="font-semibold text-[#071B4D]">Outfit: </span>
                      <span className="truncate block">{char.clothing}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#071B4D]">Voice: </span>
                      <span className="truncate block">{char.voiceStyle}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  Seed: {char.seed}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectCharacter(char.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#25B9E6]/15 text-[#071B4D]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isSelected ? <UserCheck className="w-3.5 h-3.5 text-[#25B9E6]" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  {isSelected ? 'Active Cast Reference' : 'Set Active Reference'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
