import type {
  StudioAspectRatio,
  StudioAudioDSP,
  StudioAudioFormat,
  StudioClip,
  StudioMediaAsset,
  StudioProject,
  StudioResolution,
  StudioSoundItem,
  StudioSubtitleCue,
  StudioVideoFormat,
} from '../types/models';

const DB_NAME = 'dieudonne_studio_media_v1';
const DB_VERSION = 1;
const STORE_BLOBS = 'media_blobs';
const STORE_META = 'media_meta';

export const DEFAULT_AUDIO_DSP: StudioAudioDSP = {
  eqLowDb: 0,
  eqMidDb: 0,
  eqHighDb: 0,
  noiseReduce: false,
  voiceEnhance: false,
  compressor: false,
  limiter: true,
  normalize: false,
  reverbMix: 0,
  echoMix: 0,
  channelMode: 'stereo',
  pan: 0,
  pitchSemitones: 0,
};

export interface MediaCapabilitiesReport {
  webCodecsSupported: boolean;
  mediaRecorderSupported: boolean;
  webmSupported: boolean;
  mp4RecorderSupported: boolean;
  fourKSupported: boolean;
  maxRecommendedResolution: StudioResolution;
  deviceMemoryGb: number;
  notes: string[];
}

export function detectMediaCapabilities(): MediaCapabilitiesReport {
  const hasWindow = typeof window !== 'undefined';
  const webCodecsSupported = hasWindow && typeof (window as unknown as Record<string, unknown>).VideoEncoder === 'function';
  const mediaRecorderSupported = hasWindow && typeof MediaRecorder !== 'undefined';
  const webmSupported =
    mediaRecorderSupported &&
    (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ||
      MediaRecorder.isTypeSupported('video/webm'));
  const mp4RecorderSupported =
    mediaRecorderSupported && MediaRecorder.isTypeSupported('video/mp4;codecs=avc1');
  const deviceMemoryGb =
    hasWindow && 'deviceMemory' in navigator ? Number((navigator as { deviceMemory?: number }).deviceMemory || 4) : 4;
  const maxDim = hasWindow ? Math.max(window.screen?.width || 1920, window.screen?.height || 1080) : 1920;
  const fourKSupported = deviceMemoryGb >= 4 && (webCodecsSupported || maxDim >= 1280);

  const notes: string[] = [];
  if (webCodecsSupported) notes.push('WebCodecs hardware acceleration detected.');
  if (!fourKSupported) notes.push('4K export gated on lower-memory devices; 1080p Full HD recommended.');

  return {
    webCodecsSupported,
    mediaRecorderSupported,
    webmSupported,
    mp4RecorderSupported,
    fourKSupported,
    maxRecommendedResolution: fourKSupported ? '4k' : '1080p',
    deviceMemoryGb,
    notes,
  };
}

export function getExportDimensions(
  aspectRatio: StudioAspectRatio,
  resolution: StudioResolution,
  customW = 1280,
  customH = 720,
): { width: number; height: number } {
  const longSideMap: Record<StudioResolution, number> = {
    '360p': 640,
    '480p': 854,
    '720p': 1280,
    '1080p': 1920,
    '4k': 3840,
  };
  const shortSideMap: Record<StudioResolution, number> = {
    '360p': 360,
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '4k': 2160,
  };
  const even = (n: number) => Math.max(240, Math.round(n / 2) * 2);

  if (aspectRatio === '16:9') {
    return { width: even(longSideMap[resolution]), height: even(shortSideMap[resolution]) };
  }
  if (aspectRatio === '9:16') {
    return { width: even(shortSideMap[resolution]), height: even(longSideMap[resolution]) };
  }
  if (aspectRatio === '1:1') {
    const s = even(shortSideMap[resolution]);
    return { width: s, height: s };
  }
  if (aspectRatio === '4:5') {
    const h = even(Math.min(2160, Math.round(shortSideMap[resolution] * 1.25)));
    const w = even(Math.round((h * 4) / 5));
    return { width: w, height: h };
  }
  const safeW = Math.max(320, Math.min(3840, customW || 1280));
  const safeH = Math.max(240, Math.min(2160, customH || 720));
  const scale = shortSideMap[resolution] / Math.min(safeW, safeH);
  return {
    width: even(Math.min(3840, safeW * Math.min(1.5, scale))),
    height: even(Math.min(2160, safeH * Math.min(1.5, scale))),
  };
}

export function estimateExportSizeBytes(
  durationSec: number,
  width: number,
  height: number,
  mediaType: 'video' | 'audio',
  bitrateKbps = 192,
): number {
  if (mediaType === 'audio') {
    return Math.max(48_000, Math.round((durationSec * bitrateKbps * 1000) / 8));
  }
  const pixels = width * height;
  const videoBitrateKbps = Math.max(650, Math.min(18_000, Math.round((pixels / (1280 * 720)) * 2800)));
  return Math.max(120_000, Math.round((durationSec * (videoBitrateKbps + 160) * 1000) / 8));
}

// ---------- IndexedDB Local Asset Store ----------
function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open studio media store.'));
  });
}

export async function saveStudioMediaBlob(asset: StudioMediaAsset, blob: Blob): Promise<void> {
  const db = await openStudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS, STORE_META], 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, asset.id);
    tx.objectStore(STORE_META).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store media blob.'));
  });
}

export async function getStudioMediaBlob(assetId: string): Promise<Blob | null> {
  try {
    const db = await openStudioDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(assetId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function listStudioMediaAssets(): Promise<StudioMediaAsset[]> {
  try {
    const db = await openStudioDb();
    return await new Promise<StudioMediaAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => {
        const items = (req.result as StudioMediaAsset[]) || [];
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteStudioMediaAsset(assetId: string): Promise<void> {
  const db = await openStudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS, STORE_META], 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(assetId);
    tx.objectStore(STORE_META).delete(assetId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Could not delete media asset.'));
  });
}

export async function getStudioStorageUsageBytes(): Promise<number> {
  const assets = await listStudioMediaAssets();
  return assets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);
}

// ---------- Media Metadata & Waveform Inspection ----------
export async function extractAudioPeaks(blob: Blob, bars = 72): Promise<{ peaks: number[]; durationSec: number }> {
  try {
    const arr = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const audioBuf = await ctx.decodeAudioData(arr.slice(0));
      const ch = audioBuf.getChannelData(0);
      const step = Math.max(1, Math.floor(ch.length / bars));
      const peaks: number[] = [];
      for (let i = 0; i < bars; i++) {
        let max = 0;
        const start = i * step;
        const end = Math.min(ch.length, start + step);
        for (let j = start; j < end; j += Math.max(1, Math.floor(step / 12))) {
          const val = Math.abs(ch[j]);
          if (val > max) max = val;
        }
        peaks.push(Number(Math.min(1, max).toFixed(3)));
      }
      return { peaks, durationSec: Math.max(0.5, Number(audioBuf.duration.toFixed(2))) };
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return {
      peaks: Array.from({ length: bars }, (_, idx) => Number((0.25 + 0.5 * Math.abs(Math.sin(idx * 0.45))).toFixed(2))),
      durationSec: 10,
    };
  }
}

export async function probeImportedMediaFile(
  file: File,
  folder = 'General',
): Promise<{ asset: StudioMediaAsset; blob: Blob }> {
  const id = `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const mime = file.type || '';
  const isVideo = mime.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(file.name);
  const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name);
  const kind: StudioMediaAsset['kind'] = isVideo ? 'video' : isAudio ? 'audio' : 'image';

  let durationSec = 5;
  let width: number | undefined;
  let height: number | undefined;
  let waveformPeaks: number[] | undefined;

  const url = URL.createObjectURL(file);
  try {
    if (kind === 'video') {
      const meta = await new Promise<{ duration: number; width: number; height: number }>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.onloadedmetadata = () => {
          resolve({
            duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10,
            width: video.videoWidth || 1280,
            height: video.videoHeight || 720,
          });
        };
        video.onerror = () => resolve({ duration: 10, width: 1280, height: 720 });
        video.src = url;
      });
      durationSec = Number(meta.duration.toFixed(2));
      width = meta.width;
      height = meta.height;
    } else if (kind === 'image') {
      const dims = await new Promise<{ width: number; height: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
        img.onerror = () => resolve({ width: 1280, height: 720 });
        img.src = url;
      });
      width = dims.width;
      height = dims.height;
      durationSec = 5;
    } else {
      const parsed = await extractAudioPeaks(file, 72);
      durationSec = parsed.durationSec;
      waveformPeaks = parsed.peaks;
    }
  } finally {
    URL.revokeObjectURL(url);
  }

  const asset: StudioMediaAsset = {
    id,
    name: file.name.slice(0, 80),
    kind,
    mimeType: mime || (kind === 'video' ? 'video/mp4' : kind === 'audio' ? 'audio/mpeg' : 'image/png'),
    sizeBytes: file.size,
    durationSec,
    width,
    height,
    createdAt: new Date().toISOString(),
    folder,
    protectedOriginal: true,
    sourceOrigin: 'import',
    waveformPeaks,
  };

  await saveStudioMediaBlob(asset, file);
  return { asset, blob: file };
}

// ---------- WAV Encoding & Procedural Licensed Audio Generator ----------
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numChannels }, (_, i) => buffer.getChannelData(i));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuf], { type: 'audio/wav' });
}

export async function synthesizeLicensedAudioBlob(
  preset: NonNullable<StudioSoundItem['synthPreset']>,
  durationSec: number,
): Promise<Blob> {
  const sampleRate = 44100;
  const length = Math.floor(sampleRate * durationSec);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.72;
  master.connect(offline.destination);

  if (preset === 'whoosh_sfx') {
    const noiseBuf = offline.createBuffer(2, length, sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = noiseBuf.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(180, 0);
    filter.frequency.exponentialRampToValueAtTime(2600, durationSec * 0.48);
    filter.frequency.exponentialRampToValueAtTime(140, durationSec);
    const env = offline.createGain();
    env.gain.setValueAtTime(0.01, 0);
    env.gain.linearRampToValueAtTime(0.95, durationSec * 0.45);
    env.gain.exponentialRampToValueAtTime(0.001, durationSec);
    src.connect(filter).connect(env).connect(master);
    src.start(0);
  } else if (preset === 'stadium_horn') {
    const freqs = [220, 277.18, 329.63, 440];
    freqs.forEach((freq, idx) => {
      const osc = offline.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, 0);
      const filter = offline.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(0.22, 0.12);
      g.gain.setValueAtTime(0.2, durationSec - 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, durationSec);
      osc.connect(filter).connect(g).connect(master);
      osc.start(0);
      osc.stop(durationSec);
    });
  } else if (preset === 'success_chime' || preset === 'news_intro') {
    const notes = preset === 'news_intro' ? [392, 523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99, 1046.5];
    const step = durationSec / (notes.length + 0.5);
    notes.forEach((freq, i) => {
      const t = i * step * 0.72;
      const osc = offline.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec, t + 0.9));
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(Math.min(durationSec, t + 0.95));
    });
  } else {
    // Rhythmic musical bed (afrobeat_groove / lofi_chill / cinematic_pad / podcast_bed)
    const bpm = preset === 'afrobeat_groove' ? 108 : preset === 'lofi_chill' ? 84 : 92;
    const beatSec = 60 / bpm;
    const chords =
      preset === 'cinematic_pad'
        ? [
            [130.81, 196, 246.94],
            [110, 164.81, 220],
          ]
        : [
            [174.61, 220, 261.63, 329.63],
            [146.83, 174.61, 220, 261.63],
            [130.81, 164.81, 196, 246.94],
            [164.81, 196, 246.94, 293.66],
          ];

    for (let t = 0, step = 0; t < durationSec - 0.1; t += beatSec / 2, step++) {
      const chord = chords[Math.floor(step / 4) % chords.length];
      if (step % 2 === 0 && preset !== 'cinematic_pad') {
        // Warm kick pulse
        const kick = offline.createOscillator();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(128, t);
        kick.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        const kg = offline.createGain();
        kg.gain.setValueAtTime(0.42, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        kick.connect(kg).connect(master);
        kick.start(t);
        kick.stop(t + 0.24);
      }
      if (step % 4 === 0 || (preset === 'afrobeat_groove' && step % 3 === 0)) {
        const noteFreq = chord[step % chord.length];
        const osc = offline.createOscillator();
        osc.type = preset === 'cinematic_pad' ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(noteFreq, t);
        const lp = offline.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = preset === 'lofi_chill' ? 1100 : 2100;
        const g = offline.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec, t + beatSec * 1.4));
        osc.connect(lp).connect(g).connect(master);
        osc.start(t);
        osc.stop(Math.min(durationSec, t + beatSec * 1.5));
      }
    }
  }

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

// ---------- Multi-Track Audio DSP Mixing & Mastering ----------
function createReverbImpulse(ctx: BaseAudioContext, seconds = 1.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
  }
  return impulse;
}

export function attachClipDspChain(
  ctx: BaseAudioContext,
  sourceNode: AudioNode,
  destination: AudioNode,
  dsp: StudioAudioDSP,
): void {
  let tail: AudioNode = sourceNode;

  if (dsp.noiseReduce) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 10500;
    tail.connect(hp).connect(lp);
    tail = lp;
  }

  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 120;
  eqLow.gain.value = dsp.eqLowDb;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1800;
  eqMid.Q.value = 1.1;
  eqMid.gain.value = dsp.eqMidDb + (dsp.voiceEnhance ? 4 : 0);

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';
  eqHigh.frequency.value = 7500;
  eqHigh.gain.value = dsp.eqHighDb + (dsp.voiceEnhance ? 2 : 0);

  tail.connect(eqLow).connect(eqMid).connect(eqHigh);
  tail = eqHigh;

  if (dsp.compressor || dsp.voiceEnhance) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    tail.connect(comp);
    tail = comp;
  }

  if (dsp.limiter) {
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -1.5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.08;
    tail.connect(lim);
    tail = lim;
  }

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = dsp.channelMode === 'mono' ? 0 : Math.max(-1, Math.min(1, dsp.pan || 0));
    tail.connect(panner);
    tail = panner;
  }

  tail.connect(destination);

  if (dsp.reverbMix > 0.02) {
    const conv = ctx.createConvolver();
    conv.buffer = createReverbImpulse(ctx, 1.5);
    const wet = ctx.createGain();
    wet.gain.value = Math.min(0.85, dsp.reverbMix * 0.65);
    tail.connect(conv).connect(wet).connect(destination);
  }

  if (dsp.echoMix > 0.02) {
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = Math.min(0.75, dsp.echoMix * 0.55);
    tail.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(destination);
  }
}

export async function renderMixedAudioWav(
  project: StudioProject,
  onProgress?: (pct: number) => void,
): Promise<{ wavBlob: Blob; durationSec: number }> {
  const activeClips = project.clips.filter(
    (c) => (c.kind === 'audio' || c.kind === 'video') && !c.muted && Boolean(c.assetId),
  );
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  const totalSec = Math.max(
    1,
    Math.ceil(
      activeClips.reduce((m, c) => Math.max(m, c.timelineStart + c.duration), project.durationSec || 5),
    ),
  );

  onProgress?.(10);
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, totalSec * sampleRate, sampleRate);
  const masterBus = offline.createGain();
  masterBus.gain.value = 1;
  attachClipDspChain(offline, masterBus, offline.destination, project.masterAudio);

  // Determine voiceover intervals for ducking
  const duckWindows = activeClips
    .filter((c) => c.ducking)
    .map((c) => ({ start: c.timelineStart, end: c.timelineStart + c.duration }));

  let decodedCount = 0;
  for (const clip of activeClips) {
    const track = trackMap.get(clip.trackId);
    if (track?.muted || !clip.assetId) continue;
    const blob = await getStudioMediaBlob(clip.assetId);
    if (!blob) continue;

    try {
      const arr = await blob.arrayBuffer();
      const audioBuf = await offline.decodeAudioData(arr.slice(0));
      const src = offline.createBufferSource();
      src.buffer = audioBuf;
      const rate = Math.max(0.25, Math.min(4, (clip.speed || 1) * Math.pow(2, (clip.dsp?.pitchSemitones || 0) / 12)));
      src.playbackRate.value = rate;

      const clipGain = offline.createGain();
      const baseVol = Math.max(0, Math.min(2, clip.volume ?? 1));
      const tStart = Math.max(0, clip.timelineStart + (clip.audioSyncOffsetSec || 0));
      const tEnd = Math.min(totalSec, tStart + clip.duration);

      clipGain.gain.setValueAtTime(clip.fadeInSec > 0 ? 0.001 : baseVol, tStart);
      if (clip.fadeInSec > 0) {
        clipGain.gain.linearRampToValueAtTime(baseVol, Math.min(tEnd, tStart + clip.fadeInSec));
      }
      if (!clip.ducking && duckWindows.length > 0) {
        for (const win of duckWindows) {
          if (win.end > tStart && win.start < tEnd) {
            const dStart = Math.max(tStart, win.start);
            const dEnd = Math.min(tEnd, win.end);
            clipGain.gain.setTargetAtTime(baseVol * 0.28, dStart, 0.08);
            clipGain.gain.setTargetAtTime(baseVol, dEnd, 0.14);
          }
        }
      }
      if (clip.fadeOutSec > 0 && tEnd - clip.fadeOutSec > tStart) {
        clipGain.gain.setValueAtTime(baseVol, tEnd - clip.fadeOutSec);
        clipGain.gain.linearRampToValueAtTime(0.001, tEnd);
      }

      attachClipDspChain(offline, src, clipGain, clip.dsp || DEFAULT_AUDIO_DSP);
      clipGain.connect(masterBus);

      const sourceOffset = Math.max(0, clip.trimStart || 0);
      const sourceSpan = Math.max(0.1, (clip.trimEnd || clip.sourceDuration || audioBuf.duration) - sourceOffset);
      src.start(tStart, sourceOffset, sourceSpan);
    } catch {
      // Skip video assets that contain no audio stream cleanly
    }

    decodedCount++;
    onProgress?.(10 + Math.round((decodedCount / Math.max(1, activeClips.length)) * 55));
  }

  let rendered = await offline.startRendering();
  onProgress?.(75);

  if (project.masterAudio.normalize) {
    let peak = 0;
    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const data = rendered.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
    }
    if (peak > 0.01 && peak < 0.94) {
      const scale = 0.94 / peak;
      for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
        const data = rendered.getChannelData(ch);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.max(-1, Math.min(1, data[i] * scale));
        }
      }
    }
  }

  const wavBlob = encodeAudioBufferToWav(rendered);
  onProgress?.(92);
  return { wavBlob, durationSec: totalSec };
}

export async function transcodeViaServerFFmpeg(
  inputBlob: Blob,
  params: {
    targetFormat: StudioVideoFormat | StudioAudioFormat;
    width?: number;
    height?: number;
    bitrate?: '128k' | '192k' | '256k' | '320k';
    deshake?: boolean;
    noiseReduce?: boolean;
  },
  signal?: AbortSignal,
): Promise<Blob> {
  const qs = new URLSearchParams({
    targetFormat: params.targetFormat,
    ...(params.width ? { width: String(params.width) } : {}),
    ...(params.height ? { height: String(params.height) } : {}),
    ...(params.bitrate ? { bitrate: params.bitrate } : {}),
    ...(params.deshake ? { deshake: '1' } : {}),
    ...(params.noiseReduce ? { noiseReduce: '1' } : {}),
  });

  const resp = await fetch(`/api/studio/transcode?${qs.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: inputBlob,
    signal,
  });

  if (!resp.ok) {
    let errMsg = `Transcode failed (HTTP ${resp.status}).`;
    try {
      const j = (await resp.json()) as { error?: string };
      if (j.error) errMsg = j.error;
    } catch {}
    throw new Error(errMsg);
  }
  return await resp.blob();
}

export async function extractAudioTrackFromAsset(
  videoAsset: StudioMediaAsset,
): Promise<{ asset: StudioMediaAsset; blob: Blob }> {
  const blob = await getStudioMediaBlob(videoAsset.id);
  if (!blob) throw new Error('Source media file could not be found.');
  const arr = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuf = await ctx.decodeAudioData(arr.slice(0));
    const wavBlob = encodeAudioBufferToWav(audioBuf);
    const { peaks, durationSec } = await extractAudioPeaks(wavBlob, 72);
    const newAsset: StudioMediaAsset = {
      id: `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${videoAsset.name.replace(/\.[^.]+$/, '')}_audio.wav`,
      kind: 'audio',
      mimeType: 'audio/wav',
      sizeBytes: wavBlob.size,
      durationSec,
      createdAt: new Date().toISOString(),
      folder: videoAsset.folder,
      protectedOriginal: true,
      sourceOrigin: 'extracted',
      waveformPeaks: peaks,
    };
    await saveStudioMediaBlob(newAsset, wavBlob);
    return { asset: newAsset, blob: wavBlob };
  } catch {
    throw new Error('This video clip has no decodable audio track in your browser.');
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function mergeAudioClipsToNewAsset(
  clips: StudioClip[],
  title: string,
): Promise<{ asset: StudioMediaAsset; blob: Blob }> {
  if (clips.length === 0) throw new Error('Select at least one audio clip to merge.');
  const fakeProj: StudioProject = {
    id: 'merge_tmp',
    ownerUid: 'local',
    title,
    type: 'audio',
    folder: 'Merged',
    status: 'draft',
    aspectRatio: '16:9',
    customWidth: 1280,
    customHeight: 720,
    resolution: '720p',
    fps: 30,
    durationSec: Math.max(...clips.map((c) => c.timelineStart + c.duration), 2),
    tracks: [{ id: clips[0].trackId, name: 'Audio', kind: 'audio', muted: false, locked: false, visible: true }],
    clips,
    subtitles: [],
    masterAudio: { ...DEFAULT_AUDIO_DSP, normalize: true },
    exportHistory: [],
    autosavedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const { wavBlob, durationSec } = await renderMixedAudioWav(fakeProj);
  const { peaks } = await extractAudioPeaks(wavBlob, 72);
  const asset: StudioMediaAsset = {
    id: `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: `${title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'merged'}.wav`,
    kind: 'audio',
    mimeType: 'audio/wav',
    sizeBytes: wavBlob.size,
    durationSec,
    createdAt: new Date().toISOString(),
    folder: 'Merged Audio',
    protectedOriginal: true,
    sourceOrigin: 'extracted',
    waveformPeaks: peaks,
  };
  await saveStudioMediaBlob(asset, wavBlob);
  return { asset, blob: wavBlob };
}

// ---------- Canvas Video Rendering & Compositing ----------
export function buildCssFilterString(clip: StudioClip): string {
  const parts: string[] = [
    `brightness(${clip.brightness ?? 100}%)`,
    `contrast(${clip.contrast ?? 100}%)`,
    `saturate(${clip.saturation ?? 100}%)`,
  ];
  if (clip.blur > 0) parts.push(`blur(${clip.blur}px)`);
  if (clip.filterPreset === 'bw') parts.push('grayscale(100%)');
  else if (clip.filterPreset === 'cinematic') parts.push('contrast(114%) saturate(92%) sepia(10%)');
  else if (clip.filterPreset === 'vivid') parts.push('saturate(138%) contrast(108%)');
  else if (clip.filterPreset === 'warm') parts.push('sepia(24%) saturate(118%)');
  else if (clip.filterPreset === 'cool') parts.push('hue-rotate(12deg) saturate(108%)');
  else if (clip.filterPreset === 'vintage') parts.push('sepia(48%) contrast(94%) brightness(96%)');
  return parts.join(' ');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 200, 0];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 200,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function applyChromaKeyToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  keyHex: string,
  tolerance: number,
): void {
  const [kr, kg, kb] = hexToRgb(keyHex);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const maxDist = Math.max(15, tolerance * 2.2);
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - kr, d[i + 1] - kg, d[i + 2] - kb);
    if (dist < maxDist) {
      d[i + 3] = dist < maxDist * 0.6 ? 0 : Math.round(((dist - maxDist * 0.6) / (maxDist * 0.4)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

let chromaTmpCanvas: HTMLCanvasElement | null = null;

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  timeSec: number,
  project: StudioProject,
  mediaCache: Map<string, HTMLVideoElement | HTMLImageElement>,
): void {
  ctx.save();
  ctx.fillStyle = '#070709';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const visibleTrackIds = new Set(
    project.tracks.filter((t) => t.visible && (t.kind === 'video' || t.kind === 'overlay')).map((t) => t.id),
  );

  // Order: video tracks first, then overlay tracks
  const activeVisualClips = project.clips
    .filter(
      (c) =>
        visibleTrackIds.has(c.trackId) &&
        (c.kind === 'video' || c.kind === 'overlay') &&
        timeSec >= c.timelineStart &&
        timeSec <= c.timelineStart + c.duration,
    )
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'video' ? -1 : 1));

  for (const clip of activeVisualClips) {
    const el = clip.assetId ? mediaCache.get(clip.assetId) : undefined;
    if (!el) continue;

    const srcW = el instanceof HTMLVideoElement ? el.videoWidth || 1280 : el.naturalWidth || 1280;
    const srcH = el instanceof HTMLVideoElement ? el.videoHeight || 720 : el.naturalHeight || 720;
    if (!srcW || !srcH) continue;

    const crop = clip.crop || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.max(0, crop.x * srcW);
    const sy = Math.max(0, crop.y * srcH);
    const sw = Math.max(16, crop.w * srcW);
    const sh = Math.max(16, crop.h * srcH);

    // Aspect-preserving bounding box inside target frame or PiP rect
    const isPip = clip.kind === 'overlay' && clip.pipEnabled;
    const targetBoxW = isPip ? canvasW * (clip.pipScale || 0.34) : canvasW;
    const targetBoxH = isPip ? canvasH * (clip.pipScale || 0.34) : canvasH;
    const rotated = clip.rotation === 90 || clip.rotation === 270;
    const effSrcW = rotated ? sh : sw;
    const effSrcH = rotated ? sw : sh;
    const fitScale = Math.min(targetBoxW / effSrcW, targetBoxH / effSrcH);
    const drawW = (rotated ? sh : sw) * fitScale;
    const drawH = (rotated ? sw : sh) * fitScale;

    let centerX = isPip ? canvasW * (clip.pipX ?? 0.78) : canvasW / 2;
    let centerY = isPip ? canvasH * (clip.pipY ?? 0.74) : canvasH / 2;

    // Fade in / out & transitions
    const localTime = timeSec - clip.timelineStart;
    const remainTime = clip.timelineStart + clip.duration - timeSec;
    let alpha = 1;
    if (clip.fadeInSec > 0 && localTime < clip.fadeInSec) {
      alpha = Math.min(alpha, Math.max(0, localTime / clip.fadeInSec));
    }
    if (clip.fadeOutSec > 0 && remainTime < clip.fadeOutSec) {
      alpha = Math.min(alpha, Math.max(0, remainTime / clip.fadeOutSec));
    }

    let extraScale = 1;
    const transDur = clip.transitionDurationSec || 0.5;
    if (clip.transitionIn !== 'none' && localTime < transDur) {
      const p = Math.min(1, localTime / Math.max(0.05, transDur));
      if (clip.transitionIn === 'fade') alpha *= p;
      else if (clip.transitionIn === 'slide_left') centerX += (1 - p) * canvasW * 0.45;
      else if (clip.transitionIn === 'zoom') extraScale = 0.78 + 0.22 * p;
      else if (clip.transitionIn === 'wipe') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, canvasW * p, canvasH);
        ctx.clip();
      }
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.filter = buildCssFilterString(clip);
    ctx.translate(centerX, centerY);
    ctx.rotate((clip.rotation * Math.PI) / 180);
    ctx.scale((clip.flipH ? -1 : 1) * extraScale, (clip.flipV ? -1 : 1) * extraScale);

    const wBeforeRot = sw * fitScale;
    const hBeforeRot = sh * fitScale;

    if (clip.chromaKeyEnabled) {
      if (!chromaTmpCanvas) chromaTmpCanvas = document.createElement('canvas');
      const cw = Math.max(16, Math.round(wBeforeRot));
      const ch = Math.max(16, Math.round(hBeforeRot));
      chromaTmpCanvas.width = cw;
      chromaTmpCanvas.height = ch;
      const tctx = chromaTmpCanvas.getContext('2d', { willReadFrequently: true });
      if (tctx) {
        tctx.clearRect(0, 0, cw, ch);
        tctx.drawImage(el, sx, sy, sw, sh, 0, 0, cw, ch);
        applyChromaKeyToCanvas(tctx, cw, ch, clip.chromaKeyColor || '#00C853', clip.chromaKeyTolerance || 48);
        ctx.drawImage(chromaTmpCanvas, -wBeforeRot / 2, -hBeforeRot / 2, wBeforeRot, hBeforeRot);
      }
    } else {
      ctx.drawImage(el, sx, sy, sw, sh, -wBeforeRot / 2, -hBeforeRot / 2, wBeforeRot, hBeforeRot);
    }

    if (isPip) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = Math.max(2, Math.round(drawW * 0.01));
      ctx.strokeRect(-wBeforeRot / 2, -hBeforeRot / 2, wBeforeRot, hBeforeRot);
    }
    ctx.restore();

    if (clip.transitionIn === 'wipe' && localTime < transDur) {
      ctx.restore();
    }
  }

  // Render Text Clips
  const visibleTextTrackIds = new Set(
    project.tracks.filter((t) => t.visible && t.kind === 'text').map((t) => t.id),
  );
  const textClips = project.clips.filter(
    (c) =>
      c.kind === 'text' &&
      visibleTextTrackIds.has(c.trackId) &&
      timeSec >= c.timelineStart &&
      timeSec <= c.timelineStart + c.duration,
  );

  for (const tc of textClips) {
    const rawText = (tc.text || tc.label || '').trim();
    if (!rawText) continue;
    const localTime = timeSec - tc.timelineStart;
    const remainTime = tc.timelineStart + tc.duration - timeSec;
    let alpha = 1;
    let yOffset = 0;
    let scale = 1;
    let displayText = rawText;

    if (tc.textAnimation === 'fade') {
      alpha = Math.min(1, localTime / 0.4, remainTime / 0.35);
    } else if (tc.textAnimation === 'slide_up') {
      const p = Math.min(1, localTime / 0.45);
      yOffset = (1 - p) * (canvasH * 0.06);
      alpha = p;
    } else if (tc.textAnimation === 'pop') {
      const p = Math.min(1, localTime / 0.3);
      scale = 0.65 + 0.35 * p;
    } else if (tc.textAnimation === 'typewriter') {
      const p = Math.min(1, localTime / Math.min(1.6, tc.duration * 0.65));
      displayText = rawText.slice(0, Math.max(1, Math.floor(rawText.length * p)));
    }

    const baseFont = Math.round(((tc.fontSize || 38) / 720) * canvasH);
    const tx = ((tc.textX ?? 50) / 100) * canvasW;
    const ty = ((tc.textY ?? 50) / 100) * canvasH + yOffset;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
    ctx.font = `700 ${baseFont}px ${tc.fontFamily || 'Plus Jakarta Sans, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const metrics = ctx.measureText(displayText);
    const padX = baseFont * 0.55;
    const padY = baseFont * 0.32;
    if (tc.bgColor && tc.bgColor !== 'transparent') {
      ctx.fillStyle = tc.bgColor;
      const bw = Math.min(canvasW * 0.9, metrics.width + padX * 2);
      const bh = baseFont + padY * 2;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, Math.round(baseFont * 0.25));
      ctx.fill();
    }
    ctx.fillStyle = tc.textColor || '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.fillText(displayText, 0, 0, canvasW * 0.88);
    ctx.restore();
  }

  // Render Timed Subtitles
  const activeCue = project.subtitles.find((s) => timeSec >= s.startSec && timeSec <= s.endSec);
  if (activeCue && activeCue.text.trim()) {
    const subFont = Math.max(16, Math.round((28 / 720) * canvasH));
    const sy =
      activeCue.position === 'top'
        ? canvasH * 0.12
        : activeCue.position === 'center'
          ? canvasH * 0.5
          : canvasH * 0.86;
    ctx.save();
    ctx.font = `600 ${subFont}px DM Sans, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(canvasW * 0.86, ctx.measureText(activeCue.text).width + subFont * 1.1);
    const h = subFont * 1.55;
    ctx.fillStyle = activeCue.bgColor || 'rgba(0,0,0,0.74)';
    ctx.beginPath();
    ctx.roundRect(canvasW / 2 - w / 2, sy - h / 2, w, h, 8);
    ctx.fill();
    ctx.fillStyle = activeCue.textColor || '#FFFFFF';
    ctx.fillText(activeCue.text, canvasW / 2, sy, canvasW * 0.82);
    ctx.restore();
  }

  ctx.restore();
}

// ---------- Real Video Export Pipeline (Canvas + Web Audio -> WebM or FFmpeg MP4) ----------
export async function exportVideoTimeline(
  project: StudioProject,
  options: {
    format: StudioVideoFormat;
    resolution: StudioResolution;
    aspectRatio: StudioAspectRatio;
    customWidth?: number;
    customHeight?: number;
    onProgress?: (pct: number, stage: string) => void;
    signal?: AbortSignal;
  },
): Promise<{ blob: Blob; width: number; height: number; durationSec: number; fileName: string }> {
  const { width, height } = getExportDimensions(
    options.aspectRatio,
    options.resolution,
    options.customWidth,
    options.customHeight,
  );
  const fps = project.fps || 30;
  const totalSec = Math.max(1, project.durationSec || 5);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');

  options.onProgress?.(4, 'Loading project media & mixing audio...');

  // Preload media elements for every asset referenced by visual clips
  const mediaCache = new Map<string, HTMLVideoElement | HTMLImageElement>();
  const objectUrls: string[] = [];

  try {
    for (const clip of project.clips) {
      if (!clip.assetId || mediaCache.has(clip.assetId)) continue;
      if (clip.kind !== 'video' && clip.kind !== 'overlay') continue;
      const blob = await getStudioMediaBlob(clip.assetId);
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      if (blob.type.startsWith('image/')) {
        const img = await new Promise<HTMLImageElement>((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(el);
          el.src = url;
        });
        mediaCache.set(clip.assetId, img);
      } else {
        const vid = await new Promise<HTMLVideoElement>((resolve) => {
          const el = document.createElement('video');
          el.muted = true;
          el.playsInline = true;
          el.preload = 'auto';
          el.onloadeddata = () => resolve(el);
          el.onerror = () => resolve(el);
          el.src = url;
        });
        mediaCache.set(clip.assetId, vid);
      }
    }

    if (options.signal?.aborted) throw new Error('Export cancelled by user.');

    // Render mixed audio WAV and attach live audio track to MediaRecorder stream
    const { wavBlob } = await renderMixedAudioWav(project);
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const liveAudioCtx = new AudioCtx();
    const audioDest = liveAudioCtx.createMediaStreamDestination();
    let audioSrcNode: AudioBufferSourceNode | null = null;
    try {
      const decoded = await liveAudioCtx.decodeAudioData(await wavBlob.arrayBuffer());
      audioSrcNode = liveAudioCtx.createBufferSource();
      audioSrcNode.buffer = decoded;
      audioSrcNode.connect(audioDest);
    } catch {
      // silent audio track fallback
    }

    const canvasStream = canvas.captureStream(fps);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks(),
    ]);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: Math.max(1_200_000, Math.min(12_000_000, width * height * 4)),
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: selectedMime }));
      recorder.onerror = () => reject(new Error('Browser video encoder encountered an error.'));
    });

    options.onProgress?.(12, `Encoding frames (${width}x${height})...`);
    recorder.start(250);
    if (audioSrcNode) audioSrcNode.start(0);

    const frameDt = 1 / fps;
    for (let t = 0; t <= totalSec; t += frameDt) {
      if (options.signal?.aborted) {
        recorder.stop();
        await liveAudioCtx.close().catch(() => {});
        throw new Error('Export cancelled.');
      }
      // Seek active video elements cleanly when within frame step
      for (const clip of project.clips) {
        if ((clip.kind === 'video' || clip.kind === 'overlay') && clip.assetId && t >= clip.timelineStart && t <= clip.timelineStart + clip.duration) {
          const el = mediaCache.get(clip.assetId);
          if (el instanceof HTMLVideoElement) {
            const rawLocal = (t - clip.timelineStart) * (clip.speed || 1);
            const targetSrcTime =
              typeof clip.freezeFrameAt === 'number'
                ? clip.freezeFrameAt
                : clip.reverse
                  ? Math.max(clip.trimStart, (clip.trimEnd || clip.sourceDuration) - rawLocal)
                  : clip.trimStart + rawLocal;
            if (Math.abs(el.currentTime - targetSrcTime) > 0.08) {
              el.currentTime = Math.max(0, Math.min(el.duration || clip.sourceDuration || 10, targetSrcTime));
              await new Promise((r) => setTimeout(r, 12));
            }
          }
        }
      }

      renderFrameToCanvas(ctx, width, height, t, project, mediaCache);
      const pct = 12 + Math.round((t / totalSec) * (options.format === 'mp4' ? 66 : 85));
      options.onProgress?.(pct, `Rendering ${t.toFixed(1)}s / ${totalSec.toFixed(1)}s`);
      await new Promise((r) => setTimeout(r, Math.max(8, Math.round(1000 / fps))));
    }

    recorder.stop();
    if (audioSrcNode) {
      try {
        audioSrcNode.stop();
      } catch {}
    }
    const webmBlob = await stoppedPromise;
    await liveAudioCtx.close().catch(() => {});

    let finalBlob = webmBlob;
    if (options.format === 'mp4') {
      options.onProgress?.(82, 'Transcoding H.264 MP4 via server FFmpeg...');
      const hasDeshake = project.clips.some((c) => c.stabilize);
      const hasNoise = project.masterAudio.noiseReduce || project.clips.some((c) => c.dsp?.noiseReduce);
      finalBlob = await transcodeViaServerFFmpeg(
        webmBlob,
        {
          targetFormat: 'mp4',
          width,
          height,
          bitrate: '192k',
          deshake: hasDeshake,
          noiseReduce: hasNoise,
        },
        options.signal,
      );
    }

    options.onProgress?.(100, 'Export complete!');
    const safeTitle = (project.title || 'dieudonne-studio').replace(/[^a-zA-Z0-9_-]/g, '_');
    return {
      blob: finalBlob,
      width,
      height,
      durationSec: totalSec,
      fileName: `${safeTitle}_${options.resolution}.${options.format}`,
    };
  } finally {
    objectUrls.forEach((u) => URL.revokeObjectURL(u));
  }
}

// ---------- SRT / VTT Subtitle Parser & Exporter ----------
function parseTimecodeToSec(tc: string): number {
  const clean = tc.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(clean) || 0;
}

function formatSecToSrt(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

export function parseSubtitleFile(raw: string): StudioSubtitleCue[] {
  const blocks = raw
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/, '')
    .split(/\n\s*\n/);

  const cues: StudioSubtitleCue[] = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [startRaw, endRaw] = lines[arrowIdx].split('-->');
    const text = lines.slice(arrowIdx + 1).join(' ').slice(0, 200);
    if (!text) continue;
    const startSec = parseTimecodeToSec(startRaw);
    const endSec = Math.max(startSec + 0.5, parseTimecodeToSec(endRaw));
    cues.push({
      id: `cue_${Date.now()}_${cues.length}`,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      text,
      language: 'en',
      position: 'bottom',
      textColor: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.75)',
    });
  }
  return cues;
}

export function formatSubtitlesAsSrt(cues: StudioSubtitleCue[]): string {
  return cues
    .map((c, idx) => `${idx + 1}\n${formatSecToSrt(c.startSec)} --> ${formatSecToSrt(c.endSec)}\n${c.text}`)
    .join('\n\n');
}

// ---------- Client-Side Pixel Luminance Scene Cut Detection ----------
export async function detectVideoSceneCuts(assetId: string): Promise<number[]> {
  const blob = await getStudioMediaBlob(assetId);
  if (!blob || !blob.type.startsWith('video/')) return [];
  const url = URL.createObjectURL(blob);
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 36;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  try {
    const video = await new Promise<HTMLVideoElement>((resolve) => {
      const el = document.createElement('video');
      el.muted = true;
      el.playsInline = true;
      el.onloadedmetadata = () => resolve(el);
      el.onerror = () => resolve(el);
      el.src = url;
    });
    const dur = Math.min(45, video.duration || 0);
    if (!dur) return [];

    const cuts: number[] = [];
    let prevLuma: number[] | null = null;
    const step = Math.max(0.5, dur / 24);
    for (let t = 0; t < dur; t += step) {
      video.currentTime = t;
      await new Promise((r) => setTimeout(r, 45));
      ctx.drawImage(video, 0, 0, 64, 36);
      const data = ctx.getImageData(0, 0, 64, 36).data;
      const curLuma: number[] = [];
      for (let i = 0; i < data.length; i += 16) {
        curLuma.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      }
      if (prevLuma) {
        let diff = 0;
        for (let i = 0; i < curLuma.length; i++) diff += Math.abs(curLuma[i] - prevLuma[i]);
        const avgDiff = diff / curLuma.length;
        if (avgDiff > 28 && (cuts.length === 0 || t - cuts[cuts.length - 1] > 1.2)) {
          cuts.push(Number(t.toFixed(1)));
        }
      }
      prevLuma = curLuma;
    }
    return cuts;
  } finally {
    URL.revokeObjectURL(url);
  }
}
