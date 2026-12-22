import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Captions,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Languages,
  Lock,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Scissors,
  Sliders,
  Snowflake,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import {
  aiSuggestProjectMetadata,
  aiTranscribeAudioBlob,
  aiTranslateSubtitles,
  createBlankClip,
} from '../../services/studioService';
import {
  attachClipDspChain,
  DEFAULT_AUDIO_DSP,
  detectVideoSceneCuts,
  encodeAudioBufferToWav,
  extractAudioPeaks,
  extractAudioTrackFromAsset,
  formatSubtitlesAsSrt,
  getExportDimensions,
  getStudioMediaBlob,
  parseSubtitleFile,
  probeImportedMediaFile,
  renderFrameToCanvas,
  renderMixedAudioWav,
  saveStudioMediaBlob,
} from '../../services/studioMediaEngine';
import {
  LANGUAGE_REGISTRY,
  type AppLanguage,
  type StudioAspectRatio,
  type StudioClip,
  type StudioFilterPreset,
  type StudioMediaAsset,
  type StudioProject,
  type StudioSubtitleCue,
  type StudioTextAnimation,
  type StudioTransitionType,
} from '../../types/models';
import { SoundLibraryPanel } from './SoundLibraryPanel';

interface VideoEditorWorkspaceProps {
  project: StudioProject;
  assets: StudioMediaAsset[];
  onChangeProject: (next: StudioProject) => void;
  onRefreshAssets: () => Promise<void>;
  onBackHome: () => void;
  onOpenExport: () => void;
}

type InspectorTab = 'media' | 'adjust' | 'text' | 'audio' | 'ai';

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function VideoEditorWorkspace({
  project,
  assets,
  onChangeProject,
  onRefreshAssets,
  onBackHome,
  onOpenExport,
}: VideoEditorWorkspaceProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('media');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(project.clips[0]?.id || null);
  const [clipboardClip, setClipboardClip] = useState<StudioClip | null>(null);
  const [past, setPast] = useState<StudioProject[]>([]);
  const [future, setFuture] = useState<StudioProject[]>([]);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(64);
  const [showSoundLibrary, setShowSoundLibrary] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiBusy, setAiBusy] = useState('');
  const [targetLang, setTargetLang] = useState<AppLanguage>('fr');
  const [sceneCuts, setSceneCuts] = useState<number[]>([]);
  const [aiIdeas, setAiIdeas] = useState<{
    suggestedTitle: string;
    suggestedDescription: string;
    highlights: Array<{ label: string; startSec: number; endSec: number }>;
    editingSuggestions: string[];
  } | null>(null);

  // Voiceover recording state
  const [recordingVo, setRecordingVo] = useState(false);
  const [voLevel, setVoLevel] = useState(0);
  const voRecorderRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<BlobPart[]>([]);
  const voStreamRef = useRef<MediaStream | null>(null);
  const voAnimRef = useRef<number>(0);

  // Preview canvas + media cache + live WebAudio playback refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaCacheRef = useRef<Map<string, HTMLVideoElement | HTMLImageElement>>(new Map());
  const objectUrlsRef = useRef<string[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const playStartWallRef = useRef(0);
  const playStartTimelineRef = useRef(0);
  const animFrameRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const dragStateRef = useRef<{ clipId: string; startX: number; origStart: number } | null>(null);
  const dragPreviewRef = useRef<{ clipId: string; timelineStart: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<{ clipId: string; timelineStart: number } | null>(null);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId],
  );

  const previewDims = useMemo(() => {
    const base = getExportDimensions(project.aspectRatio, '480p', project.customWidth, project.customHeight);
    return base;
  }, [project.aspectRatio, project.customWidth, project.customHeight]);

  // History-aware mutation
  const commitProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject, pushHistory = true) => {
      if (pushHistory) {
        setPast((h) => [...h.slice(-24), project]);
        setFuture([]);
      }
      const next = updater(project);
      const maxClipEnd = next.clips.reduce((m, c) => Math.max(m, c.timelineStart + c.duration), 5);
      onChangeProject({
        ...next,
        durationSec: Math.max(next.durationSec, Number(maxClipEnd.toFixed(1))),
      });
    },
    [project, onChangeProject],
  );

  const commitProjectRef = useRef(commitProject);
  useEffect(() => {
    commitProjectRef.current = commitProject;
  }, [commitProject]);

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setFuture((f) => [project, ...f]);
    onChangeProject(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((h) => [...h, project]);
    onChangeProject(next);
  };

  // Preload visual assets for instant canvas preview
  useEffect(() => {
    let cancelled = false;
    const loadMissing = async () => {
      for (const clip of project.clips) {
        if (!clip.assetId || mediaCacheRef.current.has(clip.assetId)) continue;
        if (clip.kind !== 'video' && clip.kind !== 'overlay') continue;
        const blob = await getStudioMediaBlob(clip.assetId);
        if (!blob || cancelled) continue;
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.push(url);
        if (blob.type.startsWith('image/')) {
          const img = new Image();
          img.onload = () => {
            mediaCacheRef.current.set(clip.assetId!, img);
          };
          img.src = url;
        } else {
          const vid = document.createElement('video');
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          vid.onloadeddata = () => {
            mediaCacheRef.current.set(clip.assetId!, vid);
          };
          vid.src = url;
        }
      }
    };
    void loadMissing();
  }, [project.clips]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      activeAudioNodesRef.current.forEach((n) => {
        try {
          n.stop();
        } catch {}
      });
      audioCtxRef.current?.close().catch(() => {});
      voStreamRef.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(animFrameRef.current);
      cancelAnimationFrame(voAnimRef.current);
    };
  }, []);

  // Draw preview frame whenever playhead/project updates
  const drawAtTime = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      for (const clip of project.clips) {
        if ((clip.kind === 'video' || clip.kind === 'overlay') && clip.assetId && t >= clip.timelineStart && t <= clip.timelineStart + clip.duration) {
          const el = mediaCacheRef.current.get(clip.assetId);
          if (el instanceof HTMLVideoElement) {
            const rawLocal = (t - clip.timelineStart) * (clip.speed || 1);
            const targetTime =
              typeof clip.freezeFrameAt === 'number'
                ? clip.freezeFrameAt
                : clip.reverse
                  ? Math.max(clip.trimStart, (clip.trimEnd || clip.sourceDuration) - rawLocal)
                  : clip.trimStart + rawLocal;
            if (Math.abs(el.currentTime - targetTime) > 0.1) {
              try {
                el.currentTime = Math.max(0, Math.min(el.duration || clip.sourceDuration || 10, targetTime));
              } catch {}
            }
          }
        }
      }
      renderFrameToCanvas(ctx, canvas.width, canvas.height, t, project, mediaCacheRef.current);
    },
    [project],
  );

  useEffect(() => {
    drawAtTime(playheadSec);
  }, [playheadSec, drawAtTime, previewDims.width, previewDims.height]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    cancelAnimationFrame(animFrameRef.current);
    activeAudioNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {}
    });
    activeAudioNodesRef.current = [];
  }, []);

  const startPlayback = async () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const startFrom = playheadSec >= project.durationSec - 0.05 ? 0 : playheadSec;
    setPlayheadSec(startFrom);
    setIsPlaying(true);

    // Schedule active audio tracks via WebAudio
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();

      const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
      for (const clip of project.clips) {
        if ((clip.kind !== 'audio' && clip.kind !== 'video') || clip.muted || !clip.assetId) continue;
        if (trackMap.get(clip.trackId)?.muted) continue;
        const clipEnd = clip.timelineStart + clip.duration;
        if (clipEnd <= startFrom) continue;
        const blob = await getStudioMediaBlob(clip.assetId);
        if (!blob) continue;
        try {
          const buf = await ctx.decodeAudioData((await blob.arrayBuffer()).slice(0));
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = Math.max(
            0.25,
            Math.min(4, (clip.speed || 1) * Math.pow(2, (clip.dsp?.pitchSemitones || 0) / 12)),
          );
          const gain = ctx.createGain();
          gain.gain.value = clip.volume ?? 1;
          attachClipDspChain(ctx, src, gain, clip.dsp || DEFAULT_AUDIO_DSP);
          gain.connect(ctx.destination);

          const delay = Math.max(0, clip.timelineStart - startFrom);
          const offsetIntoClip = Math.max(0, startFrom - clip.timelineStart);
          const srcOffset = (clip.trimStart || 0) + offsetIntoClip * (clip.speed || 1);
          const remaining = Math.max(0.05, clipEnd - Math.max(startFrom, clip.timelineStart));
          src.start(ctx.currentTime + delay, srcOffset, remaining);
          activeAudioNodesRef.current.push(src);
        } catch {
          // Video without audio track
        }
      }
    } catch {
      // Visual playback continues cleanly even if audio context is blocked
    }

    playStartWallRef.current = performance.now();
    playStartTimelineRef.current = startFrom;

    const tick = (now: number) => {
      const elapsed = (now - playStartWallRef.current) / 1000;
      const t = playStartTimelineRef.current + elapsed;
      if (t >= project.durationSec) {
        setPlayheadSec(project.durationSec);
        stopPlayback();
        return;
      }
      setPlayheadSec(t);
      drawAtTime(t);
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);
  };

  // Timeline & Clip Manipulation Actions
  const handleAddAssetToTrack = (asset: StudioMediaAsset, trackId: string) => {
    const kind =
      trackId === 'trk_v2'
        ? 'overlay'
        : asset.kind === 'audio'
          ? 'audio'
          : 'video';
    const existingEnd = project.clips
      .filter((c) => c.trackId === trackId)
      .reduce((m, c) => Math.max(m, c.timelineStart + c.duration), 0);

    const clip = createBlankClip({
      trackId,
      kind,
      assetId: asset.id,
      label: asset.name,
      timelineStart: existingEnd,
      duration: asset.durationSec || 5,
      sourceDuration: asset.durationSec || 5,
      trimEnd: asset.durationSec || 5,
      pipEnabled: trackId === 'trk_v2',
    });
    commitProject((prev) => ({
      ...prev,
      clips: [...prev.clips, clip],
    }));
    setSelectedClipId(clip.id);
    setStatusNote(`Added "${asset.name}" to timeline.`);
  };

  const handleAddTextOverlay = () => {
    const clip = createBlankClip({
      trackId: 'trk_t1',
      kind: 'text',
      label: 'Studio Title',
      text: 'YOUR HEADLINE HERE',
      timelineStart: Number(playheadSec.toFixed(2)),
      duration: 4,
      fontFamily: 'Plus Jakarta Sans, sans-serif',
      fontSize: 42,
      textColor: '#FFFFFF',
      bgColor: '#E5484D',
      textX: 50,
      textY: 22,
      textAnimation: 'pop',
    });
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
    setInspectorTab('text');
  };

  const handleSplitAtPlayhead = () => {
    if (!selectedClip) return;
    const rel = playheadSec - selectedClip.timelineStart;
    if (rel <= 0.2 || rel >= selectedClip.duration - 0.2) {
      setStatusNote('Move playhead inside the selected clip to split.');
      return;
    }
    const leftDur = Number(rel.toFixed(2));
    const rightDur = Number((selectedClip.duration - rel).toFixed(2));
    const splitSrc = selectedClip.trimStart + leftDur * (selectedClip.speed || 1);

    const leftClip: StudioClip = {
      ...selectedClip,
      duration: leftDur,
      trimEnd: Number(splitSrc.toFixed(2)),
    };
    const rightClip: StudioClip = {
      ...JSON.parse(JSON.stringify(selectedClip)),
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${selectedClip.label} (Part 2)`,
      timelineStart: Number((selectedClip.timelineStart + leftDur).toFixed(2)),
      duration: rightDur,
      trimStart: Number(splitSrc.toFixed(2)),
    };

    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.flatMap((c) => (c.id === selectedClip.id ? [leftClip, rightClip] : [c])),
    }));
    setSelectedClipId(rightClip.id);
    setStatusNote('Clip split cleanly at playhead.');
  };

  const handleTrimClipSide = (side: 'start' | 'end') => {
    if (!selectedClip) return;
    const rel = playheadSec - selectedClip.timelineStart;
    if (rel <= 0.1 || rel >= selectedClip.duration - 0.1) {
      setStatusNote('Place the playhead inside the selected clip to trim.');
      return;
    }
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => {
        if (c.id !== selectedClip.id) return c;
        if (side === 'start') {
          const trimDelta = rel * (c.speed || 1);
          return {
            ...c,
            timelineStart: Number(playheadSec.toFixed(2)),
            duration: Number((c.duration - rel).toFixed(2)),
            trimStart: Number((c.trimStart + trimDelta).toFixed(2)),
          };
        }
        return {
          ...c,
          duration: Number(rel.toFixed(2)),
          trimEnd: Number((c.trimStart + rel * (c.speed || 1)).toFixed(2)),
        };
      }),
    }));
    setStatusNote(`Trimmed clip ${side} edge.`);
  };

  const handleDuplicateSelected = () => {
    if (!selectedClip) return;
    const copy: StudioClip = {
      ...JSON.parse(JSON.stringify(selectedClip)),
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${selectedClip.label} (Copy)`,
      timelineStart: Number((selectedClip.timelineStart + selectedClip.duration + 0.2).toFixed(2)),
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
    setSelectedClipId(copy.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedClip) return;
    commitProject((prev) => {
      const remaining = prev.clips.filter((c) => c.id !== selectedClip.id);
      const maxEnd = remaining.reduce((m, c) => Math.max(m, c.timelineStart + c.duration), 5);
      return {
        ...prev,
        clips: remaining,
        durationSec: Math.max(5, Number(maxEnd.toFixed(1))),
      };
    });
    setSelectedClipId(null);
  };

  const updateSelectedClip = (patch: Partial<StudioClip>, history = false) => {
    if (!selectedClip) return;
    commitProject(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
      }),
      history,
    );
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      let lastAsset: StudioMediaAsset | null = null;
      for (const f of Array.from(files)) {
        const { asset } = await probeImportedMediaFile(f, project.folder || 'Imported');
        lastAsset = asset;
      }
      await onRefreshAssets();
      if (lastAsset) {
        const targetTrack = lastAsset.kind === 'audio' ? 'trk_a1' : lastAsset.kind === 'image' ? 'trk_v2' : 'trk_v1';
        handleAddAssetToTrack(lastAsset, targetTrack);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to import media.');
    }
  };

  // Extract Audio Track from Selected Video Clip
  const handleExtractAudioFromSelected = async () => {
    if (!selectedClip?.assetId) return;
    const asset = assets.find((a) => a.id === selectedClip.assetId);
    if (!asset) return;
    try {
      setStatusNote('Extracting audio stream...');
      const { asset: extracted } = await extractAudioTrackFromAsset(asset);
      await onRefreshAssets();
      const audioClip = createBlankClip({
        trackId: 'trk_a1',
        kind: 'audio',
        assetId: extracted.id,
        label: extracted.name,
        timelineStart: selectedClip.timelineStart,
        duration: extracted.durationSec,
        sourceDuration: extracted.durationSec,
        trimEnd: extracted.durationSec,
      });
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, audioClip] }));
      setStatusNote('Extracted audio added to Track A1.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not extract audio track.');
    }
  };

  // Voiceover Recording
  const handleToggleVoiceover = async () => {
    if (recordingVo) {
      voRecorderRef.current?.stop();
      voStreamRef.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(voAnimRef.current);
      setRecordingVo(false);
      setVoLevel(0);
      return;
    }
    setAiError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const actx = new AudioCtx();
      const src = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const pump = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
        }
        setVoLevel(Math.round(peak * 100));
        voAnimRef.current = requestAnimationFrame(pump);
      };
      voAnimRef.current = requestAnimationFrame(pump);

      voChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) voChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        await actx.close().catch(() => {});
        const rawBlob = new Blob(voChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const { peaks, durationSec } = await extractAudioPeaks(rawBlob, 72);
        const asset: StudioMediaAsset = {
          id: `vo_${Date.now()}`,
          name: `Voiceover_${new Date().toLocaleTimeString().replace(/:/g, '-')}.webm`,
          kind: 'audio',
          mimeType: rawBlob.type,
          sizeBytes: rawBlob.size,
          durationSec,
          createdAt: new Date().toISOString(),
          folder: 'Voiceovers',
          protectedOriginal: true,
          sourceOrigin: 'recording',
          waveformPeaks: peaks,
        };
        await saveStudioMediaBlob(asset, rawBlob);
        await onRefreshAssets();
        const clip = createBlankClip({
          trackId: 'trk_a1',
          kind: 'audio',
          assetId: asset.id,
          label: 'Voiceover Take',
          timelineStart: Number(playheadSec.toFixed(2)),
          duration: durationSec,
          sourceDuration: durationSec,
          trimEnd: durationSec,
          ducking: true,
        });
        commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
        setSelectedClipId(clip.id);
        setStatusNote('Voiceover recorded onto Track A1 with auto-ducking enabled.');
      };
      voRecorderRef.current = rec;
      rec.start(200);
      setRecordingVo(true);
    } catch {
      setAiError('Microphone permission denied or unavailable.');
    }
  };

  // Subtitle Tools
  const handleAddSubtitleAtPlayhead = () => {
    const cue: StudioSubtitleCue = {
      id: `cue_${Date.now()}`,
      startSec: Number(playheadSec.toFixed(2)),
      endSec: Number((playheadSec + 3).toFixed(2)),
      text: 'New subtitle line...',
      language: 'en',
      position: 'bottom',
      textColor: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.75)',
    };
    commitProject((prev) => ({ ...prev, subtitles: [...prev.subtitles, cue] }));
  };

  const handleExportSrt = () => {
    const srt = formatSubtitlesAsSrt(project.subtitles);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'subtitles'}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // AI Studio Tools
  const handleAiAutoCaptions = async () => {
    setAiError('');
    setAiBusy('captions');
    try {
      let audioBlob: Blob | null = null;
      let dur = project.durationSec;
      if (selectedClip?.assetId) {
        const b = await getStudioMediaBlob(selectedClip.assetId);
        if (b && b.type.startsWith('audio/')) {
          audioBlob = b;
          dur = selectedClip.duration;
        }
      }
      if (!audioBlob) {
        const mixed = await renderMixedAudioWav(project);
        audioBlob = mixed.wavBlob;
        dur = mixed.durationSec;
      }
      const res = await aiTranscribeAudioBlob(audioBlob, dur);
      const newCues: StudioSubtitleCue[] = res.cues.map((c, idx) => ({
        id: `ai_cue_${Date.now()}_${idx}`,
        startSec: c.startSec,
        endSec: c.endSec,
        text: c.text,
        language: 'en',
        position: 'bottom',
        textColor: '#FFFFFF',
        bgColor: 'rgba(0,0,0,0.78)',
      }));
      commitProject((prev) => ({ ...prev, subtitles: newCues }));
      setInspectorTab('text');
      setStatusNote(`Generated ${newCues.length} synchronized captions via ${res.model}.`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Auto-caption service unavailable.');
    } finally {
      setAiBusy('');
    }
  };

  const handleAiTranslateSubtitles = async () => {
    if (project.subtitles.length === 0) {
      setAiError('Add or generate subtitles before translating.');
      return;
    }
    setAiError('');
    setAiBusy('translate');
    try {
      const translated = await aiTranslateSubtitles(project.subtitles, targetLang);
      commitProject((prev) => ({ ...prev, subtitles: translated }));
      setStatusNote(`Translated ${translated.length} subtitle cues to ${targetLang.toUpperCase()}.`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Translation service unavailable.');
    } finally {
      setAiBusy('');
    }
  };

  const handleAiSceneDetect = async () => {
    const vidClip =
      (selectedClip?.kind === 'video' ? selectedClip : null) ||
      project.clips.find((c) => c.kind === 'video' && c.assetId);
    if (!vidClip?.assetId) {
      setAiError('Add a video clip first to analyze visual scene cuts.');
      return;
    }
    setAiError('');
    setAiBusy('scenes');
    try {
      const cuts = await detectVideoSceneCuts(vidClip.assetId);
      setSceneCuts(cuts.map((c) => Number((vidClip.timelineStart + c).toFixed(1))));
      setStatusNote(cuts.length > 0 ? `Detected ${cuts.length} visual scene transitions.` : 'No sharp scene jumps detected in first 45s.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Scene analysis failed.');
    } finally {
      setAiBusy('');
    }
  };

  const handleAiSuggestIdeas = async () => {
    setAiError('');
    setAiBusy('ideas');
    try {
      const res = await aiSuggestProjectMetadata(project);
      setAiIdeas(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI assistant unavailable.');
    } finally {
      setAiBusy('');
    }
  };

  // Pointer Drag Timeline Clips (smooth local preview; commit once on pointerup)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragStateRef.current) return;
      const { clipId, startX, origStart } = dragStateRef.current;
      const dx = e.clientX - startX;
      const nextStart = Math.max(0, Number((origStart + dx / pxPerSec).toFixed(2)));
      const nextPreview = { clipId, timelineStart: nextStart };
      dragPreviewRef.current = nextPreview;
      setDragPreview(nextPreview);
    };
    const onUp = () => {
      const drag = dragStateRef.current;
      const preview = dragPreviewRef.current;
      dragStateRef.current = null;
      dragPreviewRef.current = null;
      setDragPreview(null);
      if (drag && preview && preview.clipId === drag.clipId && preview.timelineStart !== drag.origStart) {
        commitProjectRef.current((prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === drag.clipId && !c.locked ? { ...c, timelineStart: preview.timelineStart } : c,
          ),
        }));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [pxPerSec]);

  const timelineTotalSec = Math.max(15, project.durationSec + 2);

  return (
    <div className="bg-[#0B0B0D] text-zinc-100 min-h-[calc(100vh-64px)] flex flex-col">
      {/* Studio Top Bar */}
      <div className="px-3 sm:px-5 py-2.5 bg-[#141418] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="h-9 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Studio Home</span>
          </button>
          <input
            type="text"
            value={project.title}
            onChange={(e) => onChangeProject({ ...project, title: e.target.value })}
            aria-label="Project title"
            className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm font-bold text-white outline-none focus:border-[#E5484D] w-40 sm:w-64"
          />
          <select
            value={project.aspectRatio}
            onChange={(e) =>
              commitProject((prev) => ({ ...prev, aspectRatio: e.target.value as StudioAspectRatio }))
            }
            aria-label="Canvas aspect ratio"
            className="h-9 px-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 outline-none"
          >
            <option value="16:9">16:9 HD</option>
            <option value="9:16">9:16 Vertical</option>
            <option value="1:1">1:1 Square</option>
            <option value="4:5">4:5 Portrait</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            title="Undo"
            aria-label="Undo"
            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo"
            aria-label="Redo"
            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            className="h-9 px-4 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export & Publish</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Canvas Stage + Right Inspector Drawer */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Video Monitor Preview */}
        <div className="lg:col-span-7 xl:col-span-8 p-3 sm:p-4 flex flex-col items-center justify-between gap-3 bg-[#09090B]">
          <div className="w-full flex-1 flex items-center justify-center min-h-[220px] sm:min-h-[300px]">
            <canvas
              ref={canvasRef}
              width={previewDims.width}
              height={previewDims.height}
              className="max-w-full max-h-[380px] rounded-xl border border-zinc-800 shadow-2xl bg-black object-contain"
            />
          </div>

          {/* Transport Bar */}
          <div className="w-full max-w-2xl px-3 py-2 rounded-2xl bg-[#141418] border border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlayheadSec((p) => Math.max(0, Number((p - 1 / project.fps).toFixed(2))))}
                title="Previous frame"
                aria-label="Step back 1 frame"
                className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void startPlayback()}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="h-9 px-4 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPlayheadSec((p) => Math.min(project.durationSec, Number((p + 1 / project.fps).toFixed(2))))}
                title="Next frame"
                aria-label="Step forward 1 frame"
                className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="font-mono-num text-xs font-bold text-zinc-200">
              {formatTimecode(playheadSec)} <span className="text-zinc-500">/ {formatTimecode(project.durationSec)}</span>
            </div>

            <input
              type="range"
              min={0}
              max={project.durationSec}
              step={0.05}
              value={playheadSec}
              onChange={(e) => {
                if (isPlaying) stopPlayback();
                setPlayheadSec(Number(e.target.value));
              }}
              aria-label="Scrub timeline"
              className="w-full sm:w-44 accent-[#E5484D]"
            />
          </div>
        </div>

        {/* Right Inspector Drawer */}
        <div className="lg:col-span-5 xl:col-span-4 bg-[#141418] border-t lg:border-t-0 lg:border-s border-zinc-800 flex flex-col max-h-[540px] lg:max-h-[470px]">
          <div className="grid grid-cols-5 border-b border-zinc-800">
            {[
              { id: 'media', label: 'Media', icon: Film },
              { id: 'adjust', label: 'FX & Crop', icon: Sliders },
              { id: 'text', label: 'Text/Sub', icon: Type },
              { id: 'audio', label: 'Audio', icon: Music },
              { id: 'ai', label: 'AI Tools', icon: Wand2 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id as InspectorTab)}
                  className={`py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-semibold border-b-2 cursor-pointer ${
                    inspectorTab === t.id
                      ? 'border-[#E5484D] text-white bg-zinc-900/50'
                      : 'border-transparent text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {statusNote && (
              <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-900/60 text-[11px] text-emerald-200">
                {statusNote}
              </div>
            )}
            {aiError && (
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-900 text-[11px] text-red-200">
                {aiError}
              </div>
            )}

            {inspectorTab === 'media' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">Project Media Bin</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-[#E5484D] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*,audio/*,image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleImportFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>

                {assets.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-zinc-700 text-center text-zinc-400">
                    Import video, image overlays, or audio files to build your multi-track timeline.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{asset.name}</div>
                          <div className="text-[10px] text-zinc-400 font-mono-num">
                            {asset.kind.toUpperCase()} · {asset.durationSec.toFixed(1)}s
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {asset.kind !== 'audio' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAddAssetToTrack(asset, 'trk_v1')}
                                className="px-2 py-1 rounded-lg bg-[#E5484D] text-white text-[10px] font-bold cursor-pointer"
                              >
                                + V1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddAssetToTrack(asset, 'trk_v2')}
                                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-semibold cursor-pointer"
                              >
                                + PiP
                              </button>
                            </>
                          )}
                          {asset.kind === 'audio' && (
                            <button
                              type="button"
                              onClick={() => handleAddAssetToTrack(asset, 'trk_a1')}
                              className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              + Audio
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedClip?.kind === 'video' && (
                  <button
                    type="button"
                    onClick={() => void handleExtractAudioFromSelected()}
                    className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Extract Audio from Selected Video Clip → Track A1
                  </button>
                )}
              </div>
            )}

            {inspectorTab === 'adjust' && (
              <div className="space-y-3">
                {!selectedClip || (selectedClip.kind !== 'video' && selectedClip.kind !== 'overlay') ? (
                  <div className="p-6 rounded-xl border border-dashed border-zinc-700 text-center text-zinc-400">
                    Select a video or image overlay clip on V1/V2 to edit crop, speed, color filters, transitions, PiP, or green screen.
                  </div>
                ) : (
                  <>
                    <div className="font-bold text-white truncate">{selectedClip.label}</div>

                    {/* Transform Buttons */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedClip({ rotation: (((selectedClip.rotation + 90) % 360) as 0 | 90 | 180 | 270) }, true)
                        }
                        className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span className="text-[10px]">{selectedClip.rotation}°</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedClip({ flipH: !selectedClip.flipH }, true)}
                        className={`p-2 rounded-xl flex flex-col items-center gap-1 cursor-pointer ${
                          selectedClip.flipH ? 'bg-[#E5484D] text-white' : 'bg-zinc-800'
                        }`}
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                        <span className="text-[10px]">Flip H</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedClip({ flipV: !selectedClip.flipV }, true)}
                        className={`p-2 rounded-xl flex flex-col items-center gap-1 cursor-pointer ${
                          selectedClip.flipV ? 'bg-[#E5484D] text-white' : 'bg-zinc-800'
                        }`}
                      >
                        <FlipVertical2 className="w-3.5 h-3.5" />
                        <span className="text-[10px]">Flip V</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedClip(
                            {
                              freezeFrameAt:
                                typeof selectedClip.freezeFrameAt === 'number'
                                  ? null
                                  : Math.max(0, playheadSec - selectedClip.timelineStart),
                            },
                            true,
                          )
                        }
                        className={`p-2 rounded-xl flex flex-col items-center gap-1 cursor-pointer ${
                          typeof selectedClip.freezeFrameAt === 'number' ? 'bg-cyan-600 text-white' : 'bg-zinc-800'
                        }`}
                      >
                        <Snowflake className="w-3.5 h-3.5" />
                        <span className="text-[10px]">Freeze</span>
                      </button>
                    </div>

                    {/* Speed, Reverse & Stabilize */}
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span>Speed / Slow-Mo ({selectedClip.speed}x)</span>
                        <select
                          value={selectedClip.speed}
                          onChange={(e) => {
                            const spd = Number(e.target.value);
                            const span = Math.max(0.5, (selectedClip.trimEnd - selectedClip.trimStart) / spd);
                            updateSelectedClip({ speed: spd, duration: Number(span.toFixed(2)) }, true);
                          }}
                          className="px-2 py-1 rounded-lg bg-zinc-800 text-[11px] font-mono-num"
                        >
                          {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((s) => (
                            <option key={s} value={s}>{s}x</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedClip.reverse}
                            onChange={(e) => updateSelectedClip({ reverse: e.target.checked }, true)}
                            className="accent-[#E5484D]"
                          />
                          <span>Reverse Playback</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedClip.stabilize}
                            onChange={(e) => updateSelectedClip({ stabilize: e.target.checked }, true)}
                            className="accent-[#E5484D]"
                          />
                          <span>Stabilize (FFmpeg Deshake)</span>
                        </label>
                      </div>
                    </div>

                    {/* Crop Sliders */}
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                      <div className="flex justify-between font-semibold">
                        <span>Crop Frame Width ({Math.round(selectedClip.crop.w * 100)}%)</span>
                        <span>Height ({Math.round(selectedClip.crop.h * 100)}%)</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="range"
                          min={0.3}
                          max={1}
                          step={0.05}
                          value={selectedClip.crop.w}
                          onChange={(e) => {
                            const w = Number(e.target.value);
                            updateSelectedClip({ crop: { ...selectedClip.crop, x: (1 - w) / 2, w } });
                          }}
                          className="accent-[#E5484D]"
                        />
                        <input
                          type="range"
                          min={0.3}
                          max={1}
                          step={0.05}
                          value={selectedClip.crop.h}
                          onChange={(e) => {
                            const h = Number(e.target.value);
                            updateSelectedClip({ crop: { ...selectedClip.crop, y: (1 - h) / 2, h } });
                          }}
                          className="accent-[#E5484D]"
                        />
                      </div>
                    </div>

                    {/* Filter Preset & Color Grading */}
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-zinc-400">Filter Preset</label>
                          <select
                            value={selectedClip.filterPreset}
                            onChange={(e) =>
                              updateSelectedClip({ filterPreset: e.target.value as StudioFilterPreset }, true)
                            }
                            className="w-full h-8 px-2 rounded-lg bg-zinc-800 text-[11px]"
                          >
                            {['none', 'cinematic', 'bw', 'vivid', 'warm', 'cool', 'vintage'].map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-400">Transition In</label>
                          <select
                            value={selectedClip.transitionIn}
                            onChange={(e) =>
                              updateSelectedClip({ transitionIn: e.target.value as StudioTransitionType }, true)
                            }
                            className="w-full h-8 px-2 rounded-lg bg-zinc-800 text-[11px]"
                          >
                            {['none', 'fade', 'slide_left', 'zoom', 'wipe'].map((tr) => (
                              <option key={tr} value={tr}>{tr}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {[
                        { key: 'brightness', label: 'Brightness', min: 50, max: 150, val: selectedClip.brightness },
                        { key: 'contrast', label: 'Contrast', min: 50, max: 150, val: selectedClip.contrast },
                        { key: 'saturation', label: 'Saturation', min: 0, max: 200, val: selectedClip.saturation },
                        { key: 'blur', label: 'Blur FX', min: 0, max: 16, val: selectedClip.blur },
                      ].map((sl) => (
                        <div key={sl.key} className="flex items-center gap-2">
                          <span className="w-20 text-[11px] text-zinc-400">{sl.label}</span>
                          <input
                            type="range"
                            min={sl.min}
                            max={sl.max}
                            value={sl.val}
                            onChange={(e) => updateSelectedClip({ [sl.key]: Number(e.target.value) })}
                            className="flex-1 accent-[#E5484D]"
                          />
                          <span className="w-9 text-end font-mono-num text-[10px]">{sl.val}</span>
                        </div>
                      ))}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <label className="text-[10px] text-zinc-400">Fade In ({selectedClip.fadeInSec}s)</label>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={0.2}
                            value={selectedClip.fadeInSec}
                            onChange={(e) => updateSelectedClip({ fadeInSec: Number(e.target.value) })}
                            className="w-full accent-[#E5484D]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-400">Fade Out ({selectedClip.fadeOutSec}s)</label>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={0.2}
                            value={selectedClip.fadeOutSec}
                            onChange={(e) => updateSelectedClip({ fadeOutSec: Number(e.target.value) })}
                            className="w-full accent-[#E5484D]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* PiP & Chroma Key Green Screen */}
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="font-semibold">Picture-in-Picture (Overlay)</span>
                        <input
                          type="checkbox"
                          checked={selectedClip.pipEnabled}
                          onChange={(e) =>
                            updateSelectedClip({ pipEnabled: e.target.checked, kind: e.target.checked ? 'overlay' : 'video' }, true)
                          }
                          className="accent-[#E5484D]"
                        />
                      </label>
                      {selectedClip.pipEnabled && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <label className="text-[10px] text-zinc-400">
                            X Pos
                            <input
                              type="range"
                              min={0.15}
                              max={0.85}
                              step={0.05}
                              value={selectedClip.pipX}
                              onChange={(e) => updateSelectedClip({ pipX: Number(e.target.value) })}
                              className="w-full accent-[#E5484D]"
                            />
                          </label>
                          <label className="text-[10px] text-zinc-400">
                            Y Pos
                            <input
                              type="range"
                              min={0.15}
                              max={0.85}
                              step={0.05}
                              value={selectedClip.pipY}
                              onChange={(e) => updateSelectedClip({ pipY: Number(e.target.value) })}
                              className="w-full accent-[#E5484D]"
                            />
                          </label>
                          <label className="text-[10px] text-zinc-400">
                            Scale
                            <input
                              type="range"
                              min={0.2}
                              max={0.75}
                              step={0.05}
                              value={selectedClip.pipScale}
                              onChange={(e) => updateSelectedClip({ pipScale: Number(e.target.value) })}
                              className="w-full accent-[#E5484D]"
                            />
                          </label>
                        </div>
                      )}

                      <label className="flex items-center justify-between pt-1 border-t border-zinc-800 cursor-pointer">
                        <span className="font-semibold">Green Screen / Chroma Key</span>
                        <input
                          type="checkbox"
                          checked={selectedClip.chromaKeyEnabled}
                          onChange={(e) => updateSelectedClip({ chromaKeyEnabled: e.target.checked }, true)}
                          className="accent-[#E5484D]"
                        />
                      </label>
                      {selectedClip.chromaKeyEnabled && (
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedClip.chromaKeyColor}
                            onChange={(e) => updateSelectedClip({ chromaKeyColor: e.target.value })}
                            className="w-8 h-7 rounded bg-transparent cursor-pointer"
                          />
                          <input
                            type="range"
                            min={15}
                            max={110}
                            value={selectedClip.chromaKeyTolerance}
                            onChange={(e) => updateSelectedClip({ chromaKeyTolerance: Number(e.target.value) })}
                            className="flex-1 accent-[#E5484D]"
                          />
                          <span className="font-mono-num text-[10px]">{selectedClip.chromaKeyTolerance}</span>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {inspectorTab === 'text' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Titles & Animated Text</span>
                  <button
                    type="button"
                    onClick={handleAddTextOverlay}
                    className="px-3 py-1.5 rounded-xl bg-[#E5484D] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Title</span>
                  </button>
                </div>

                {selectedClip?.kind === 'text' && (
                  <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <input
                      type="text"
                      value={selectedClip.text || ''}
                      onChange={(e) => updateSelectedClip({ text: e.target.value, label: e.target.value || 'Text' })}
                      placeholder="Headline text"
                      className="w-full h-9 px-2.5 rounded-lg bg-zinc-800 text-white text-xs outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedClip.fontFamily || 'Plus Jakarta Sans, sans-serif'}
                        onChange={(e) => updateSelectedClip({ fontFamily: e.target.value })}
                        className="h-8 px-2 rounded-lg bg-zinc-800 text-[11px]"
                      >
                        <option value="Plus Jakarta Sans, sans-serif">Plus Jakarta Sans</option>
                        <option value="DM Sans, sans-serif">DM Sans</option>
                        <option value="Georgia, serif">Editorial Serif</option>
                        <option value="monospace">JetBrains Mono</option>
                      </select>
                      <select
                        value={selectedClip.textAnimation || 'none'}
                        onChange={(e) =>
                          updateSelectedClip({ textAnimation: e.target.value as StudioTextAnimation })
                        }
                        className="h-8 px-2 rounded-lg bg-zinc-800 text-[11px]"
                      >
                        <option value="none">No Animation</option>
                        <option value="fade">Fade</option>
                        <option value="pop">Pop</option>
                        <option value="slide_up">Slide Up</option>
                        <option value="typewriter">Typewriter</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] text-zinc-400">Text</label>
                      <input
                        type="color"
                        value={selectedClip.textColor || '#FFFFFF'}
                        onChange={(e) => updateSelectedClip({ textColor: e.target.value })}
                        className="w-7 h-6 rounded"
                      />
                      <label className="text-[10px] text-zinc-400">Bg</label>
                      <input
                        type="color"
                        value={selectedClip.bgColor?.startsWith('#') ? selectedClip.bgColor : '#E5484D'}
                        onChange={(e) => updateSelectedClip({ bgColor: e.target.value })}
                        className="w-7 h-6 rounded"
                      />
                      <button
                        type="button"
                        onClick={() => updateSelectedClip({ bgColor: 'transparent' })}
                        className="px-2 py-1 rounded bg-zinc-800 text-[10px] cursor-pointer"
                      >
                        No Bg
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] text-zinc-400">
                        X Position ({selectedClip.textX ?? 50}%)
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={selectedClip.textX ?? 50}
                          onChange={(e) => updateSelectedClip({ textX: Number(e.target.value) })}
                          className="w-full accent-[#E5484D]"
                        />
                      </label>
                      <label className="text-[10px] text-zinc-400">
                        Y Position ({selectedClip.textY ?? 50}%)
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={selectedClip.textY ?? 50}
                          onChange={(e) => updateSelectedClip({ textY: Number(e.target.value) })}
                          className="w-full accent-[#E5484D]"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Manual Subtitles & SRT Import/Export */}
                <div className="pt-2 border-t border-zinc-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-white">Subtitles ({project.subtitles.length})</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAddSubtitleAtPlayhead}
                        className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold cursor-pointer"
                      >
                        + Cue
                      </button>
                      <button
                        type="button"
                        onClick={() => srtInputRef.current?.click()}
                        className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold cursor-pointer"
                      >
                        Import .SRT/.VTT
                      </button>
                      <button
                        type="button"
                        disabled={project.subtitles.length === 0}
                        onClick={handleExportSrt}
                        className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[10px] font-semibold cursor-pointer"
                      >
                        Export .SRT
                      </button>
                      <input
                        ref={srtInputRef}
                        type="file"
                        accept=".srt,.vtt,text/plain"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const text = await f.text();
                          const parsed = parseSubtitleFile(text);
                          commitProject((prev) => ({ ...prev, subtitles: parsed }));
                          setStatusNote(`Imported ${parsed.length} subtitle cues.`);
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {project.subtitles.map((cue) => (
                      <div key={cue.id} className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono-num text-[10px]">
                          <input
                            type="number"
                            step="0.1"
                            value={cue.startSec}
                            onChange={(e) =>
                              commitProject((p) => ({
                                ...p,
                                subtitles: p.subtitles.map((s) =>
                                  s.id === cue.id ? { ...s, startSec: Math.max(0, Number(e.target.value)) } : s,
                                ),
                              }), false)
                            }
                            className="w-14 h-6 px-1 rounded bg-zinc-800 text-white"
                          />
                          <span>→</span>
                          <input
                            type="number"
                            step="0.1"
                            value={cue.endSec}
                            onChange={(e) =>
                              commitProject((p) => ({
                                ...p,
                                subtitles: p.subtitles.map((s) =>
                                  s.id === cue.id ? { ...s, endSec: Math.max(cue.startSec + 0.3, Number(e.target.value)) } : s,
                                ),
                              }), false)
                            }
                            className="w-14 h-6 px-1 rounded bg-zinc-800 text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              commitProject((p) => ({ ...p, subtitles: p.subtitles.filter((s) => s.id !== cue.id) }))
                            }
                            className="ms-auto text-red-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cue.text}
                          onChange={(e) =>
                            commitProject((p) => ({
                              ...p,
                              subtitles: p.subtitles.map((s) =>
                                s.id === cue.id ? { ...s, text: e.target.value } : s,
                              ),
                            }), false)
                          }
                          className="w-full h-7 px-2 rounded bg-zinc-800 text-xs text-white outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'audio' && (
              <div className="space-y-3">
                {/* Live Voiceover Recorder */}
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">Voiceover Microphone</span>
                    <button
                      type="button"
                      onClick={() => void handleToggleVoiceover()}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        recordingVo ? 'bg-red-600 text-white' : 'bg-[#E5484D] text-white'
                      }`}
                    >
                      {recordingVo ? <Square className="w-3 h-3" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{recordingVo ? 'Stop Recording' : 'Record Voice'}</span>
                    </button>
                  </div>
                  {recordingVo && (
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${voLevel}%` }} />
                    </div>
                  )}
                </div>

                {/* Selected Clip Audio Controls */}
                {selectedClip && (selectedClip.kind === 'audio' || selectedClip.kind === 'video') && (
                  <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white truncate">{selectedClip.label}</span>
                      <button
                        type="button"
                        onClick={() => updateSelectedClip({ muted: !selectedClip.muted }, true)}
                        className="px-2 py-1 rounded-lg bg-zinc-800 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {selectedClip.muted ? <VolumeX className="w-3 h-3 text-red-400" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
                        <span>{selectedClip.muted ? 'Muted' : 'Active'}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-[11px] text-zinc-400">Volume ({Math.round(selectedClip.volume * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) => updateSelectedClip({ volume: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-[11px] text-zinc-400">Sync ({selectedClip.audioSyncOffsetSec}s)</span>
                      <input
                        type="range"
                        min={-3}
                        max={3}
                        step={0.05}
                        value={selectedClip.audioSyncOffsetSec}
                        onChange={(e) => updateSelectedClip({ audioSyncOffsetSec: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <label className="flex items-center justify-between cursor-pointer pt-1">
                      <span>Voiceover Auto-Duck Music</span>
                      <input
                        type="checkbox"
                        checked={selectedClip.ducking}
                        onChange={(e) => updateSelectedClip({ ducking: e.target.checked }, true)}
                        className="accent-[#E5484D]"
                      />
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowSoundLibrary((v) => !v)}
                  className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold text-white cursor-pointer"
                >
                  {showSoundLibrary ? 'Hide Sound Library' : 'Browse Licensed Music & SFX'}
                </button>

                {showSoundLibrary && (
                  <SoundLibraryPanel
                    compact
                    userAssets={assets}
                    onAssetsUpdated={() => void onRefreshAssets()}
                    onAddSoundToProject={(item, asset) => {
                      handleAddAssetToTrack(asset, 'trk_a2');
                      setStatusNote(`Added "${item.title}" to Music track A2.`);
                    }}
                  />
                )}
              </div>
            )}

            {inspectorTab === 'ai' && (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Captions className="w-4 h-4 text-[#E5484D]" />
                    <span>AI Speech-to-Text Captions</span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Generates timed subtitles from your timeline mix or selected audio clip via Gemini Transcription.
                  </p>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiAutoCaptions()}
                    className="w-full py-2 rounded-xl bg-[#E5484D] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {aiBusy === 'captions' ? 'Transcribing audio...' : 'Generate Auto-Captions'}
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-[#E5484D]" />
                    <span>AI Subtitle Translation</span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={targetLang}
                      onChange={(e) => setTargetLang(e.target.value as AppLanguage)}
                      className="flex-1 h-8 px-2 rounded-lg bg-zinc-800 text-xs"
                    >
                      {LANGUAGE_REGISTRY.map((l) => (
                        <option key={l.code} value={l.code}>{l.nativeName}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiTranslateSubtitles()}
                      className="px-3 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-white cursor-pointer"
                    >
                      {aiBusy === 'translate' ? 'Translating...' : 'Translate'}
                    </button>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#E5484D]" />
                    <span>Smart Scene Detection & Title Ideas</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiSceneDetect()}
                      className="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold cursor-pointer"
                    >
                      {aiBusy === 'scenes' ? 'Scanning...' : 'Detect Scene Cuts'}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiSuggestIdeas()}
                      className="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold cursor-pointer"
                    >
                      {aiBusy === 'ideas' ? 'Thinking...' : 'AI Titles & Notes'}
                    </button>
                  </div>
                  {sceneCuts.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {sceneCuts.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setPlayheadSec(t)}
                          className="px-2 py-1 rounded bg-zinc-800 text-[10px] font-mono-num hover:bg-[#E5484D] cursor-pointer"
                        >
                          Cut @ {t}s
                        </button>
                      ))}
                    </div>
                  )}
                  {aiIdeas && (
                    <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1 text-[11px]">
                      <div className="font-bold text-white">Title: {aiIdeas.suggestedTitle}</div>
                      <div className="text-zinc-400">{aiIdeas.suggestedDescription}</div>
                      <button
                        type="button"
                        onClick={() => onChangeProject({ ...project, title: aiIdeas.suggestedTitle })}
                        className="text-[10px] text-[#E5484D] font-bold hover:underline cursor-pointer"
                      >
                        Apply Suggested Title
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800 text-[11px] text-zinc-400">
                  <strong className="text-zinc-200">Background Removal Scope:</strong> Live Color Chroma-Key (green/blue screen) is active inside the <em>FX & Crop</em> tab. Neural portrait cutout without a backdrop is not installed locally.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Multi-Track Interactive Timeline */}
      <div className="bg-[#111115] border-t border-zinc-800 p-3 space-y-2.5">
        {/* Timeline Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!selectedClip}
              onClick={handleSplitAtPlayhead}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#E5484D]" />
              <span>Split</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => handleTrimClipSide('start')}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
            >
              Trim Start
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => handleTrimClipSide('end')}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
            >
              Trim End
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && setClipboardClip(JSON.parse(JSON.stringify(selectedClip)))}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={!clipboardClip}
              onClick={() => {
                if (!clipboardClip) return;
                const pasted: StudioClip = {
                  ...JSON.parse(JSON.stringify(clipboardClip)),
                  id: `clip_${Date.now()}`,
                  timelineStart: Number(playheadSec.toFixed(2)),
                };
                commitProject((prev) => ({ ...prev, clips: [...prev.clips, pasted] }));
                setSelectedClipId(pasted.id);
              }}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Clipboard className="w-3 h-3" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={handleDuplicateSelected}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
            >
              Duplicate
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={handleDeleteSelected}
              className="h-8 px-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <ZoomIn className="w-3.5 h-3.5 text-zinc-400" />
            <input
              type="range"
              min={24}
              max={150}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              aria-label="Zoom timeline"
              className="w-24 accent-[#E5484D]"
            />
          </div>
        </div>

        {/* Multi-Track Scrollable Lane Canvas */}
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#0B0B0D]">
          <div style={{ minWidth: `${Math.max(760, 170 + timelineTotalSec * pxPerSec)}px` }} className="relative">
            {/* Timecode Ruler */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const offsetX = e.clientX - rect.left - 150;
                if (offsetX >= 0) {
                  setPlayheadSec(Math.min(project.durationSec, Math.max(0, Number((offsetX / pxPerSec).toFixed(2)))));
                }
              }}
              className="h-7 bg-[#16161B] border-b border-zinc-800 flex items-center cursor-pointer select-none"
            >
              <div className="w-[150px] shrink-0 px-2.5 text-[10px] font-mono-num font-bold text-zinc-400 border-e border-zinc-800">
                TIMELINE ({project.fps} FPS)
              </div>
              <div className="relative flex-1 h-full">
                {Array.from({ length: Math.ceil(timelineTotalSec) + 1 }, (_, sec) => (
                  <div
                    key={sec}
                    style={{ left: `${sec * pxPerSec}px` }}
                    className="absolute top-0 bottom-0 border-s border-zinc-800 ps-1 text-[9px] font-mono-num text-zinc-500 flex items-center"
                  >
                    {sec % 2 === 0 ? `${sec}s` : ''}
                  </div>
                ))}
              </div>
            </div>

            {/* Playhead Needle */}
            <div
              style={{ left: `${150 + playheadSec * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-[#E5484D] z-20 pointer-events-none"
            />

            {/* Tracks */}
            {project.tracks.map((track) => {
              const clips = project.clips.filter((c) => c.trackId === track.id);
              return (
                <div key={track.id} className="h-12 border-b border-zinc-800/80 flex items-center">
                  {/* Track Header Controls */}
                  <div className="w-[150px] shrink-0 h-full px-2 bg-[#141418] border-e border-zinc-800 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-zinc-200 truncate">{track.name}</span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          commitProject((p) => ({
                            ...p,
                            tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, muted: !t.muted } : t)),
                          }))
                        }
                        title="Mute track"
                        className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {track.muted ? <VolumeX className="w-3 h-3 text-red-400" /> : <Volume2 className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitProject((p) => ({
                            ...p,
                            tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, locked: !t.locked } : t)),
                          }))
                        }
                        title="Lock track"
                        className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {track.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      {track.kind !== 'audio' && (
                        <button
                          type="button"
                          onClick={() =>
                            commitProject((p) => ({
                              ...p,
                              tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, visible: !t.visible } : t)),
                            }))
                          }
                          title="Toggle visibility"
                          className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-zinc-600" />}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clip Track Lane */}
                  <div className="relative flex-1 h-full bg-[#0E0E12]">
                    {clips.map((clip) => {
                      const isSel = clip.id === selectedClipId;
                      const colorClass =
                        clip.kind === 'video'
                          ? 'bg-sky-900/70 border-sky-500/60'
                          : clip.kind === 'overlay'
                            ? 'bg-purple-900/70 border-purple-500/60'
                            : clip.kind === 'text'
                              ? 'bg-amber-900/70 border-amber-500/60'
                              : 'bg-emerald-900/70 border-emerald-500/60';
                      const displayStart = dragPreview?.clipId === clip.id ? dragPreview.timelineStart : clip.timelineStart;
                      return (
                        <div
                          key={clip.id}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            if (!track.locked && !clip.locked) {
                              dragStateRef.current = {
                                clipId: clip.id,
                                startX: e.clientX,
                                origStart: clip.timelineStart,
                              };
                            }
                          }}
                          style={{
                            left: `${displayStart * pxPerSec}px`,
                            width: `${Math.max(28, clip.duration * pxPerSec)}px`,
                          }}
                          className={`absolute top-1.5 bottom-1.5 rounded-lg border px-2 flex items-center justify-between gap-1 text-[11px] font-semibold select-none cursor-grab active:cursor-grabbing ${colorClass} ${
                            isSel ? 'ring-2 ring-white z-10' : ''
                          }`}
                        >
                          <span className="truncate text-white">{clip.label}</span>
                          <span className="text-[9px] font-mono-num text-zinc-300 shrink-0">
                            {clip.duration.toFixed(1)}s
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
