import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  AppLanguage,
  StudioAspectRatio,
  StudioClip,
  StudioProject,
  StudioProjectType,
  StudioSoundItem,
  StudioSubtitleCue,
  StudioTemplate,
  StudioTrack,
} from '../types/models';
import { DEFAULT_AUDIO_DSP } from './studioMediaEngine';

const LOCAL_PROJECTS_KEY = 'dieudonne_studio_projects_v1';
const AUTOSAVE_RECOVERY_KEY = 'dieudonne_studio_autosave_recovery_v1';
const FAVORITE_SOUNDS_KEY = 'dieudonne_studio_fav_sounds_v1';
const RECENT_SOUNDS_KEY = 'dieudonne_studio_recent_sounds_v1';

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'tpl_youtube_doc',
    title: 'YouTube Creator Documentary (16:9)',
    category: 'YouTube',
    projectType: 'video',
    aspectRatio: '16:9',
    resolution: '1080p',
    recommendedDurationSec: 30,
    accentHex: '#E5484D',
    headlineSample: 'Inside the Innovation Story',
    subtitleSample: 'Filmed & Mastered in DIEUDONNE Studio',
    filterPreset: 'cinematic',
    transitionIn: 'fade',
    description: 'Widescreen 16:9 layout with cinematic color preset, lower-third titles, and timed captions.',
  },
  {
    id: 'tpl_yt_shorts',
    title: 'YouTube Shorts Rapid Hook (9:16)',
    category: 'YouTube Shorts',
    projectType: 'video',
    aspectRatio: '9:16',
    resolution: '1080p',
    recommendedDurationSec: 15,
    accentHex: '#FF2D55',
    headlineSample: 'WAIT FOR THE FINAL CUT!',
    subtitleSample: 'Subscribe for weekly creator drops',
    filterPreset: 'vivid',
    transitionIn: 'zoom',
    description: 'Vertical 9:16 punchy opener with pop-in headline text and high-contrast captions.',
  },
  {
    id: 'tpl_tiktok_viral',
    title: 'TikTok-Style Beat Sync Vertical (9:16)',
    category: 'TikTok Vertical',
    projectType: 'video',
    aspectRatio: '9:16',
    resolution: '1080p',
    recommendedDurationSec: 15,
    accentHex: '#10B981',
    headlineSample: '3 Pro Tricks in 15 Seconds',
    subtitleSample: 'Save this workflow for your next shoot',
    filterPreset: 'vivid',
    transitionIn: 'slide_left',
    description: 'Fast vertical 9:16 edit styled for kinetic text, rhythm cuts, and soundtrack ducking.',
  },
  {
    id: 'tpl_ig_story',
    title: 'Instagram-Style Story Spotlight (9:16)',
    category: 'Instagram Stories',
    projectType: 'video',
    aspectRatio: '9:16',
    resolution: '720p',
    recommendedDurationSec: 12,
    accentHex: '#F59E0B',
    headlineSample: 'NEW DROP LIVE NOW',
    subtitleSample: 'Tap link to explore collection',
    filterPreset: 'warm',
    transitionIn: 'fade',
    description: 'Clean warm-toned vertical story canvas with centered CTA card and smooth transitions.',
  },
  {
    id: 'tpl_fb_video',
    title: 'Facebook-Style Community Story (1:1)',
    category: 'Facebook Video',
    projectType: 'video',
    aspectRatio: '1:1',
    resolution: '1080p',
    recommendedDurationSec: 25,
    accentHex: '#2563EB',
    headlineSample: 'Community Voices & Impact',
    subtitleSample: 'Watch with captions · Share with friends',
    filterPreset: 'none',
    transitionIn: 'fade',
    description: 'Square 1:1 feed-optimized video with persistent top header bar and large subtitles.',
  },
  {
    id: 'tpl_ad_promo',
    title: 'Marketplace Product Advertisement (1:1)',
    category: 'Advertisement',
    projectType: 'video',
    aspectRatio: '1:1',
    resolution: '1080p',
    recommendedDurationSec: 18,
    accentHex: '#E5484D',
    headlineSample: 'LIMITED OFFER · ORDER TODAY',
    subtitleSample: 'Verified DIEUDONNE Marketplace Seller',
    filterPreset: 'vivid',
    transitionIn: 'wipe',
    description: 'High-conversion promo template built for product highlights, pricing callouts, and Ads Center.',
  },
  {
    id: 'tpl_business_pres',
    title: 'Business Executive Presentation (16:9)',
    category: 'Business Presentation',
    projectType: 'video',
    aspectRatio: '16:9',
    resolution: '1080p',
    recommendedDurationSec: 30,
    accentHex: '#0EA5E9',
    headlineSample: 'Q4 Strategic Briefing',
    subtitleSample: 'DIEUDONNE Business Intelligence Report',
    filterPreset: 'cool',
    transitionIn: 'fade',
    description: 'Crisp corporate 16:9 deck template with typewriter headers and clean voiceover track.',
  },
  {
    id: 'tpl_tutorial',
    title: 'Step-by-Step Tutorial Guide (16:9)',
    category: 'Tutorial',
    projectType: 'video',
    aspectRatio: '16:9',
    resolution: '1080p',
    recommendedDurationSec: 30,
    accentHex: '#8B5CF6',
    headlineSample: 'Step 01 · Getting Started',
    subtitleSample: 'Follow along with on-screen callouts',
    filterPreset: 'none',
    transitionIn: 'slide_left',
    description: 'Structured educational layout ready for Picture-in-Picture presenter cam and chapter titles.',
  },
  {
    id: 'tpl_music_video',
    title: 'Music Video & Lyric Visualizer (16:9)',
    category: 'Music Video',
    projectType: 'video',
    aspectRatio: '16:9',
    resolution: '1080p',
    recommendedDurationSec: 30,
    accentHex: '#EC4899',
    headlineSample: 'Official Lyric & Performance Cut',
    subtitleSample: 'Mastered Audio · 24fps Cinema',
    filterPreset: 'cinematic',
    transitionIn: 'fade',
    description: '24fps widescreen cinema canvas with lyric subtitle track and stereo mastering.',
  },
  {
    id: 'tpl_event_promo',
    title: 'Live Event & Concert Promo (9:16)',
    category: 'Event Promo',
    projectType: 'video',
    aspectRatio: '9:16',
    resolution: '1080p',
    recommendedDurationSec: 15,
    accentHex: '#F97316',
    headlineSample: 'LIVE THIS FRIDAY · 20:00',
    subtitleSample: 'Join the broadcast exclusively on DIEUDONNE',
    filterPreset: 'warm',
    transitionIn: 'zoom',
    description: 'Dynamic event flyer animation with riser sound support and bold schedule title.',
  },
  {
    id: 'tpl_sports_highlights',
    title: 'Sports Highlights & Slow-Mo Recap (16:9)',
    category: 'Sports Highlights',
    projectType: 'video',
    aspectRatio: '16:9',
    resolution: '1080p',
    recommendedDurationSec: 20,
    accentHex: '#16A34A',
    headlineSample: 'MATCHDAY GOALS & KEY MOMENTS',
    subtitleSample: 'Slow-motion replay · Stadium audio mix',
    filterPreset: 'vivid',
    transitionIn: 'wipe',
    description: 'Matchday recap format paired with stadium fanfare audio, wipe cuts, and score overlay.',
  },
];

export const STUDIO_SOUND_LIBRARY: StudioSoundItem[] = [
  {
    id: 'snd_afrobeat',
    title: 'Kigali Sunset (Afrobeat Groove)',
    category: 'Music',
    durationSec: 12,
    bpm: 108,
    synthPreset: 'afrobeat_groove',
    licenseTitle: 'DIEUDONNE Royalty-Free Commercial License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Cleared for DIEUDONNE Videos, Shorts, Marketplace Ads, and Social Posts worldwide.',
  },
  {
    id: 'snd_lofi',
    title: 'Midnight Study (Lo-Fi Rhodes)',
    category: 'Music',
    durationSec: 12,
    bpm: 84,
    synthPreset: 'lofi_chill',
    licenseTitle: 'DIEUDONNE Royalty-Free Commercial License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Safe for Tutorials, Business Explainers, Podcasts, and monetized uploads.',
  },
  {
    id: 'snd_cinematic',
    title: 'Horizon Dawn (Cinematic Pad)',
    category: 'Music',
    durationSec: 12,
    bpm: 76,
    synthPreset: 'cinematic_pad',
    licenseTitle: 'DIEUDONNE Royalty-Free Commercial License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Licensed atmospheric underscore cleared for documentaries and travel films.',
  },
  {
    id: 'snd_podcast',
    title: 'Creator Talk Bed (Warm Pulse)',
    category: 'Creator Pack',
    durationSec: 14,
    bpm: 92,
    synthPreset: 'podcast_bed',
    licenseTitle: 'DIEUDONNE Creator Commons License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Designed to sit cleanly under voiceovers with Auto-Ducking enabled.',
  },
  {
    id: 'snd_news_intro',
    title: 'Broadcast Breaking Intro Stinger',
    category: 'Intro & Outro',
    durationSec: 4,
    synthPreset: 'news_intro',
    licenseTitle: 'DIEUDONNE Studio Stinger License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Ideal channel opener or outro branding bumper for creators.',
  },
  {
    id: 'snd_whoosh',
    title: 'Cinema Air Whoosh Transition',
    category: 'SFX',
    durationSec: 1.8,
    synthPreset: 'whoosh_sfx',
    licenseTitle: 'DIEUDONNE SFX Royalty-Free License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Place beneath slide or wipe transitions to punch up visual cuts.',
  },
  {
    id: 'snd_stadium',
    title: 'Matchday Brass Goal Fanfare',
    category: 'SFX',
    durationSec: 3.5,
    synthPreset: 'stadium_horn',
    licenseTitle: 'DIEUDONNE Sports Broadcast License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Cleared for Live Match recaps, highlights, and tournament promos.',
  },
  {
    id: 'snd_chime',
    title: 'Bright Studio Logo Chime',
    category: 'Intro & Outro',
    durationSec: 2.2,
    synthPreset: 'success_chime',
    licenseTitle: 'DIEUDONNE Royalty-Free Commercial License',
    commercialAllowed: true,
    attributionRequired: false,
    usageNotice: 'Clean outro bell signature for tutorials and business presentations.',
  },
];

export function createDefaultTracks(type: StudioProjectType): StudioTrack[] {
  if (type === 'audio') {
    return [
      { id: 'trk_a1', name: 'Voice & Lead (A1)', kind: 'audio', muted: false, locked: false, visible: true },
      { id: 'trk_a2', name: 'Music Bed (A2)', kind: 'audio', muted: false, locked: false, visible: true },
      { id: 'trk_a3', name: 'SFX & Ambience (A3)', kind: 'audio', muted: false, locked: false, visible: true },
    ];
  }
  return [
    { id: 'trk_v1', name: 'Main Video (V1)', kind: 'video', muted: false, locked: false, visible: true },
    { id: 'trk_v2', name: 'Overlay & PiP (V2)', kind: 'overlay', muted: false, locked: false, visible: true },
    { id: 'trk_t1', name: 'Titles & Text (T1)', kind: 'text', muted: false, locked: false, visible: true },
    { id: 'trk_a1', name: 'Audio & Voice (A1)', kind: 'audio', muted: false, locked: false, visible: true },
    { id: 'trk_a2', name: 'Music & SFX (A2)', kind: 'audio', muted: false, locked: false, visible: true },
  ];
}

export function createBlankClip(partial: Partial<StudioClip> & Pick<StudioClip, 'trackId' | 'kind' | 'label'>): StudioClip {
  const duration = partial.duration ?? 5;
  return {
    id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timelineStart: 0,
    duration,
    trimStart: 0,
    trimEnd: partial.sourceDuration ?? duration,
    sourceDuration: partial.sourceDuration ?? duration,
    muted: false,
    locked: false,
    volume: 1,
    fadeInSec: 0,
    fadeOutSec: 0,
    ducking: false,
    audioSyncOffsetSec: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    rotation: 0,
    flipH: false,
    flipV: false,
    speed: 1,
    reverse: false,
    freezeFrameAt: null,
    transitionIn: 'none',
    transitionDurationSec: 0.5,
    filterPreset: 'none',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    blur: 0,
    stabilize: false,
    pipEnabled: false,
    pipX: 0.78,
    pipY: 0.74,
    pipScale: 0.34,
    chromaKeyEnabled: false,
    chromaKeyColor: '#00C853',
    chromaKeyTolerance: 48,
    dsp: { ...DEFAULT_AUDIO_DSP },
    ...partial,
  };
}

export function createProjectFromConfig(params: {
  ownerUid?: string;
  title?: string;
  type: StudioProjectType;
  template?: StudioTemplate;
  aspectRatio?: StudioAspectRatio;
  folder?: string;
}): StudioProject {
  const now = new Date().toISOString();
  const tpl = params.template;
  const type = tpl ? tpl.projectType : params.type;
  const tracks = createDefaultTracks(type);
  const clips: StudioClip[] = [];
  const subtitles: StudioSubtitleCue[] = [];

  if (tpl && type === 'video') {
    clips.push(
      createBlankClip({
        trackId: 'trk_t1',
        kind: 'text',
        label: tpl.headlineSample,
        text: tpl.headlineSample,
        timelineStart: 0.4,
        duration: Math.min(6, tpl.recommendedDurationSec * 0.45),
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: tpl.aspectRatio === '9:16' ? 42 : 46,
        textColor: '#FFFFFF',
        bgColor: tpl.accentHex,
        textX: 50,
        textY: 22,
        textAnimation: 'slide_up',
      }),
    );
    subtitles.push({
      id: `cue_${Date.now()}`,
      startSec: 0.5,
      endSec: 4.5,
      text: tpl.subtitleSample,
      language: 'en',
      position: 'bottom',
      textColor: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.75)',
    });
  }

  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ownerUid: params.ownerUid || 'local',
    title: params.title || (tpl ? tpl.title : type === 'audio' ? 'Untitled Audio Master' : 'Untitled Video Edit'),
    type,
    folder: params.folder || (tpl ? tpl.category : 'Drafts'),
    status: 'draft',
    templateId: tpl?.id,
    aspectRatio: tpl?.aspectRatio || params.aspectRatio || '16:9',
    customWidth: 1280,
    customHeight: 720,
    resolution: tpl?.resolution || '720p',
    fps: tpl?.category === 'Music Video' ? 24 : 30,
    durationSec: tpl?.recommendedDurationSec || (type === 'audio' ? 20 : 15),
    tracks,
    clips,
    subtitles,
    masterAudio: { ...DEFAULT_AUDIO_DSP },
    exportHistory: [],
    autosavedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

// ---------- Persistence, Autosave, Recovery & Firestore Cloud Sync ----------
export function loadLocalStudioProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StudioProject[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalStudioProjects(projects: StudioProject[]): void {
  try {
    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(projects.slice(0, 40)));
  } catch {
    // ignore quota errors gracefully
  }
}

export async function listStudioProjects(uid?: string): Promise<StudioProject[]> {
  const local = loadLocalStudioProjects();
  if (!uid) return local.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  try {
    const q = query(
      collection(db, 'studio_projects'),
      where('ownerUid', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    const remote = snap.docs.map((d) => d.data() as StudioProject);
    const mergedMap = new Map<string, StudioProject>();
    for (const p of local) mergedMap.set(p.id, p);
    for (const p of remote) {
      const existing = mergedMap.get(p.id);
      if (!existing || p.updatedAt > existing.updatedAt) {
        mergedMap.set(p.id, p);
      }
    }
    const list = Array.from(mergedMap.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    saveLocalStudioProjects(list);
    return list;
  } catch {
    return local.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

export async function saveStudioProject(project: StudioProject, syncCloud = true): Promise<StudioProject> {
  const now = new Date().toISOString();
  const updated: StudioProject = {
    ...project,
    autosavedAt: now,
    updatedAt: now,
  };
  const current = loadLocalStudioProjects().filter((p) => p.id !== updated.id);
  saveLocalStudioProjects([updated, ...current]);

  if (syncCloud && updated.ownerUid && updated.ownerUid !== 'local') {
    try {
      // Strip thumbnail data URL if huge so Firestore doc stays lightweight
      const cloudSafe: StudioProject = {
        ...updated,
        thumbnailDataUrl: updated.thumbnailDataUrl?.slice(0, 900) || '',
      };
      await setDoc(
        doc(db, 'studio_projects', updated.id),
        {
          ...cloudSafe,
          cloudSyncedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch {
      // Non-fatal: local project copy already persisted safely
    }
  }
  return updated;
}

export function writeAutosaveRecoverySnapshot(project: StudioProject): void {
  try {
    localStorage.setItem(AUTOSAVE_RECOVERY_KEY, JSON.stringify(project));
  } catch {}
}

export function readAutosaveRecoverySnapshot(): StudioProject | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_RECOVERY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StudioProject;
  } catch {
    return null;
  }
}

export function clearAutosaveRecoverySnapshot(): void {
  try {
    localStorage.removeItem(AUTOSAVE_RECOVERY_KEY);
  } catch {}
}

export async function deleteStudioProjectRecord(projectId: string, uid?: string): Promise<void> {
  const remaining = loadLocalStudioProjects().filter((p) => p.id !== projectId);
  saveLocalStudioProjects(remaining);
  if (uid && uid !== 'local') {
    try {
      await deleteDoc(doc(db, 'studio_projects', projectId));
    } catch {}
  }
}

export function duplicateStudioProjectRecord(project: StudioProject): StudioProject {
  const now = new Date().toISOString();
  const copy: StudioProject = {
    ...JSON.parse(JSON.stringify(project)),
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: `${project.title} (Copy)`.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    autosavedAt: now,
  };
  const current = loadLocalStudioProjects();
  saveLocalStudioProjects([copy, ...current]);
  return copy;
}

// ---------- Favorites & Recently Used Sound Library Helpers ----------
export function getFavoriteSoundIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FAVORITE_SOUNDS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function toggleFavoriteSoundId(soundId: string): string[] {
  const current = new Set(getFavoriteSoundIds());
  if (current.has(soundId)) current.delete(soundId);
  else current.add(soundId);
  const next = Array.from(current);
  try {
    localStorage.setItem(FAVORITE_SOUNDS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function getRecentSoundIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_SOUNDS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function markRecentSoundId(soundId: string): string[] {
  const next = [soundId, ...getRecentSoundIds().filter((id) => id !== soundId)].slice(0, 12);
  try {
    localStorage.setItem(RECENT_SOUNDS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

// ---------- Server-Side Gemini Studio AI Helpers ----------
async function blobToBase64(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Could not read audio data for transcription.'));
    reader.readAsDataURL(blob);
  });
}

export async function aiTranscribeAudioBlob(
  audioBlob: Blob,
  durationSec: number,
): Promise<{
  transcript: string;
  cues: Array<{ startSec: number; endSec: number; text: string }>;
  model: string;
}> {
  if (audioBlob.size > 10 * 1024 * 1024) {
    throw new Error('Audio clip exceeds 10 MB transcription limit. Trim a shorter segment or export voice track.');
  }
  const base64 = await blobToBase64(audioBlob);
  const resp = await fetch('/api/studio/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'transcribe_audio',
      audioBase64: base64,
      mimeType: audioBlob.type || 'audio/wav',
      durationSec,
    }),
  });
  const data = (await resp.json()) as {
    transcript?: string;
    cues?: Array<{ startSec: number; endSec: number; text: string }>;
    model?: string;
    error?: string;
  };
  if (!resp.ok || !data.cues) {
    throw new Error(data.error || 'AI transcription is unavailable.');
  }
  return {
    transcript: data.transcript || '',
    cues: data.cues,
    model: data.model || 'gemini-3.5-transcribe',
  };
}

export async function aiTranslateSubtitles(
  cues: StudioSubtitleCue[],
  targetLanguage: AppLanguage,
): Promise<StudioSubtitleCue[]> {
  const resp = await fetch('/api/studio/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'translate_subtitles',
      cues: cues.map((c) => ({ id: c.id, text: c.text })),
      targetLanguage,
    }),
  });
  const data = (await resp.json()) as {
    translated?: Array<{ id: string; text: string }>;
    error?: string;
  };
  if (!resp.ok || !Array.isArray(data.translated)) {
    throw new Error(data.error || 'AI subtitle translation is unavailable.');
  }
  const map = new Map(data.translated.map((item) => [item.id, item.text]));
  return cues.map((cue) => ({
    ...cue,
    language: targetLanguage,
    text: map.get(cue.id) || cue.text,
  }));
}

export async function aiSuggestProjectMetadata(project: StudioProject): Promise<{
  suggestedTitle: string;
  suggestedDescription: string;
  highlights: Array<{ label: string; startSec: number; endSec: number }>;
  editingSuggestions: string[];
}> {
  const resp = await fetch('/api/studio/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'suggest_metadata',
      projectTitle: project.title,
      durationSec: project.durationSec,
      clipLabels: project.clips.map((c) => c.label),
      transcriptText: project.subtitles.map((s) => s.text).join(' '),
    }),
  });
  const data = (await resp.json()) as {
    suggestedTitle?: string;
    suggestedDescription?: string;
    highlights?: Array<{ label: string; startSec: number; endSec: number }>;
    editingSuggestions?: string[];
    error?: string;
  };
  if (!resp.ok || !data.suggestedTitle) {
    throw new Error(data.error || 'AI editing assistant is currently unavailable.');
  }
  return {
    suggestedTitle: data.suggestedTitle,
    suggestedDescription: data.suggestedDescription || '',
    highlights: Array.isArray(data.highlights) ? data.highlights : [],
    editingSuggestions: Array.isArray(data.editingSuggestions) ? data.editingSuggestions : [],
  };
}
