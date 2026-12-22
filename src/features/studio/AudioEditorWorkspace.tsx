import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clipboard,
  Copy,
  Download,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  Redo2,
  Scissors,
  Sliders,
  Square,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  attachClipDspChain,
  DEFAULT_AUDIO_DSP,
  extractAudioPeaks,
  getStudioMediaBlob,
  mergeAudioClipsToNewAsset,
  probeImportedMediaFile,
  saveStudioMediaBlob,
} from '../../services/studioMediaEngine';
import { createBlankClip } from '../../services/studioService';
import type {
  StudioAudioDSP,
  StudioClip,
  StudioMediaAsset,
  StudioProject,
} from '../../types/models';
import { SoundLibraryPanel } from './SoundLibraryPanel';

interface AudioEditorWorkspaceProps {
  project: StudioProject;
  assets: StudioMediaAsset[];
  onChangeProject: (next: StudioProject) => void;
  onRefreshAssets: () => Promise<void>;
  onBackHome: () => void;
  onOpenExport: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export function AudioEditorWorkspace({
  project,
  assets,
  onChangeProject,
  onRefreshAssets,
  onBackHome,
  onOpenExport,
}: AudioEditorWorkspaceProps) {
  const [selectedClipId, setSelectedClipId] = useState<string | null>(project.clips[0]?.id || null);
  const [clipboard, setClipboard] = useState<StudioClip | null>(null);
  const [past, setPast] = useState<StudioProject[]>([]);
  const [future, setFuture] = useState<StudioProject[]>([]);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [drawerTab, setDrawerTab] = useState<'dsp' | 'master' | 'library'>('dsp');
  const [statusNote, setStatusNote] = useState('');
  const [errorNote, setErrorNote] = useState('');

  const vuCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const playWallRef = useRef(0);
  const playStartRef = useRef(0);
  const animRef = useRef<number>(0);

  const recRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<BlobPart[]>([]);
  const recStreamRef = useRef<MediaStream | null>(null);
  const vuAnimRef = useRef<number>(0);
  const recTimerRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);
  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId],
  );

  const commit = useCallback(
    (updater: (prev: StudioProject) => StudioProject, history = true) => {
      if (history) {
        setPast((h) => [...h.slice(-24), project]);
        setFuture([]);
      }
      const next = updater(project);
      const maxEnd = next.clips.reduce((m, c) => Math.max(m, c.timelineStart + c.duration), 8);
      onChangeProject({
        ...next,
        durationSec: Math.max(next.durationSec, Number(maxEnd.toFixed(1))),
      });
    },
    [project, onChangeProject],
  );

  const undo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setFuture((f) => [project, ...f]);
    onChangeProject(prev);
  };

  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((h) => [...h, project]);
    onChangeProject(next);
  };

  useEffect(() => {
    return () => {
      activeNodesRef.current.forEach((n) => {
        try {
          n.stop();
        } catch {}
      });
      audioCtxRef.current?.close().catch(() => {});
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(animRef.current);
      cancelAnimationFrame(vuAnimRef.current);
      window.clearInterval(recTimerRef.current);
    };
  }, []);

  const stopPlay = useCallback(() => {
    setIsPlaying(false);
    cancelAnimationFrame(animRef.current);
    activeNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {}
    });
    activeNodesRef.current = [];
  }, []);

  const togglePlay = async () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    const startFrom = playheadSec >= project.durationSec - 0.05 ? 0 : playheadSec;
    setPlayheadSec(startFrom);
    setIsPlaying(true);

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();

      const masterGain = ctx.createGain();
      masterGain.gain.value = 1;
      attachClipDspChain(ctx, masterGain, ctx.destination, project.masterAudio);

      const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
      let skippedClips = 0;
      for (const clip of project.clips) {
        if (clip.muted || !clip.assetId || trackMap.get(clip.trackId)?.muted) continue;
        const end = clip.timelineStart + clip.duration;
        if (end <= startFrom) continue;
        const blob = await getStudioMediaBlob(clip.assetId);
        if (!blob) continue;

        try {
          const buf = await ctx.decodeAudioData((await blob.arrayBuffer()).slice(0));
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const rate = Math.max(0.25, Math.min(4, (clip.speed || 1) * Math.pow(2, (clip.dsp?.pitchSemitones || 0) / 12)));
          src.playbackRate.value = rate;

          const clipGain = ctx.createGain();
          clipGain.gain.value = clip.volume ?? 1;
          attachClipDspChain(ctx, src, clipGain, clip.dsp || DEFAULT_AUDIO_DSP);
          clipGain.connect(masterGain);

          const delay = Math.max(0, clip.timelineStart - startFrom);
          const offset = Math.max(0, startFrom - clip.timelineStart);
          const srcOffset = (clip.trimStart || 0) + offset * (clip.speed || 1);
          const dur = Math.max(0.05, end - Math.max(startFrom, clip.timelineStart));
          src.start(ctx.currentTime + delay, srcOffset, dur);
          activeNodesRef.current.push(src);
        } catch {
          skippedClips += 1;
        }
      }
      if (skippedClips > 0) {
        setErrorNote(`${skippedClips} clip(s) skipped due to unsupported audio codec.`);
      }

      playWallRef.current = performance.now();
      playStartRef.current = startFrom;
      const tick = (now: number) => {
        const t = playStartRef.current + (now - playWallRef.current) / 1000;
        if (t >= project.durationSec) {
          setPlayheadSec(project.durationSec);
          stopPlay();
          return;
        }
        setPlayheadSec(t);
        animRef.current = requestAnimationFrame(tick);
      };
      animRef.current = requestAnimationFrame(tick);
    } catch {
      setErrorNote('Could not start WebAudio playback.');
      stopPlay();
    }
  };

  // Microphone Recording with Live Waveform Canvas
  const handleToggleRecord = async () => {
    if (recording) {
      recRef.current?.stop();
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(vuAnimRef.current);
      window.clearInterval(recTimerRef.current);
      setRecording(false);
      return;
    }
    setErrorNote('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const actx = new AudioCtx();
      const src = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const drawMeter = () => {
        const c = vuCanvasRef.current;
        if (c) {
          const g = c.getContext('2d');
          if (g) {
            analyser.getByteTimeDomainData(buf);
            g.fillStyle = '#09090B';
            g.fillRect(0, 0, c.width, c.height);
            g.strokeStyle = '#E5484D';
            g.lineWidth = 2;
            g.beginPath();
            for (let i = 0; i < buf.length; i++) {
              const x = (i / (buf.length - 1)) * c.width;
              const y = ((buf[i] - 128) / 128) * (c.height * 0.42) + c.height / 2;
              if (i === 0) g.moveTo(x, y);
              else g.lineTo(x, y);
            }
            g.stroke();
          }
        }
        vuAnimRef.current = requestAnimationFrame(drawMeter);
      };
      vuAnimRef.current = requestAnimationFrame(drawMeter);

      recChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        await actx.close().catch(() => {});
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const { peaks, durationSec } = await extractAudioPeaks(blob, 72);
        const asset: StudioMediaAsset = {
          id: `mic_${Date.now()}`,
          name: `Studio_Mic_${new Date().toLocaleTimeString().replace(/:/g, '-')}.webm`,
          kind: 'audio',
          mimeType: blob.type,
          sizeBytes: blob.size,
          durationSec,
          createdAt: new Date().toISOString(),
          folder: 'Recordings',
          protectedOriginal: true,
          sourceOrigin: 'recording',
          waveformPeaks: peaks,
        };
        await saveStudioMediaBlob(asset, blob);
        await onRefreshAssets();
        const clip = createBlankClip({
          trackId: 'trk_a1',
          kind: 'audio',
          assetId: asset.id,
          label: 'Mic Recording',
          timelineStart: Number(playheadSec.toFixed(2)),
          duration: durationSec,
          sourceDuration: durationSec,
          trimEnd: durationSec,
        });
        commit((p) => ({ ...p, clips: [...p.clips, clip] }));
        setSelectedClipId(clip.id);
        setStatusNote('Microphone take added to Track A1.');
      };
      recRef.current = rec;
      setRecordingSec(0);
      recTimerRef.current = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
      rec.start(200);
      setRecording(true);
    } catch {
      setErrorNote('Microphone access denied or unavailable.');
    }
  };

  const handleImportAudio = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorNote('');
    try {
      for (const f of Array.from(files)) {
        const { asset } = await probeImportedMediaFile(f, project.folder || 'Audio');
        const clip = createBlankClip({
          trackId: 'trk_a1',
          kind: 'audio',
          assetId: asset.id,
          label: asset.name,
          timelineStart: Number(playheadSec.toFixed(2)),
          duration: asset.durationSec,
          sourceDuration: asset.durationSec,
          trimEnd: asset.durationSec,
        });
        commit((p) => ({ ...p, clips: [...p.clips, clip] }));
        setSelectedClipId(clip.id);
      }
      await onRefreshAssets();
      setStatusNote('Audio imported cleanly.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Failed to import audio.');
    }
  };

  const handleSplitSelected = () => {
    if (!selectedClip) return;
    const rel = playheadSec - selectedClip.timelineStart;
    if (rel <= 0.15 || rel >= selectedClip.duration - 0.15) {
      setErrorNote('Place playhead inside the selected clip to split.');
      return;
    }
    const leftDur = Number(rel.toFixed(2));
    const rightDur = Number((selectedClip.duration - rel).toFixed(2));
    const splitSrc = selectedClip.trimStart + leftDur * (selectedClip.speed || 1);
    const left: StudioClip = { ...selectedClip, duration: leftDur, trimEnd: Number(splitSrc.toFixed(2)) };
    const right: StudioClip = {
      ...JSON.parse(JSON.stringify(selectedClip)),
      id: `clip_${Date.now()}`,
      label: `${selectedClip.label} (2)`,
      timelineStart: Number((selectedClip.timelineStart + leftDur).toFixed(2)),
      duration: rightDur,
      trimStart: Number(splitSrc.toFixed(2)),
    };
    commit((p) => ({
      ...p,
      clips: p.clips.flatMap((c) => (c.id === selectedClip.id ? [left, right] : [c])),
    }));
    setSelectedClipId(right.id);
  };

  const handleMergeAllClips = async () => {
    const audioClips = project.clips.filter((c) => c.assetId);
    if (audioClips.length < 2) {
      setErrorNote('Need at least 2 audio clips on the timeline to merge.');
      return;
    }
    setErrorNote('');
    setStatusNote('Merging & normalizing timeline audio tracks...');
    try {
      const { asset } = await mergeAudioClipsToNewAsset(audioClips, `${project.title}_merged`);
      await onRefreshAssets();
      const mergedClip = createBlankClip({
        trackId: 'trk_a1',
        kind: 'audio',
        assetId: asset.id,
        label: `Merged Master (${asset.durationSec.toFixed(1)}s)`,
        timelineStart: 0,
        duration: asset.durationSec,
        sourceDuration: asset.durationSec,
        trimEnd: asset.durationSec,
      });
      commit((p) => ({ ...p, clips: [mergedClip] }));
      setSelectedClipId(mergedClip.id);
      setStatusNote('Merged all audio tracks into a single clean master clip.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Merge failed.');
    }
  };

  const updateClipDsp = (patch: Partial<StudioAudioDSP>) => {
    if (!selectedClip) return;
    commit(
      (p) => ({
        ...p,
        clips: p.clips.map((c) =>
          c.id === selectedClip.id ? { ...c, dsp: { ...c.dsp, ...patch } } : c,
        ),
      }),
      false,
    );
  };

  const updateMasterDsp = (patch: Partial<StudioAudioDSP>) => {
    commit((p) => ({ ...p, masterAudio: { ...p.masterAudio, ...patch } }), false);
  };

  const pxPerSec = 58;

  return (
    <div className="bg-[#0B0B0D] text-zinc-100 min-h-[calc(100vh-64px)] flex flex-col">
      {/* Top Bar */}
      <div className="px-3 sm:px-5 py-2.5 bg-[#141418] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="h-9 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Studio Home</span>
          </button>
          <input
            type="text"
            value={project.title}
            onChange={(e) => onChangeProject({ ...project, title: e.target.value })}
            aria-label="Audio project title"
            className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm font-bold text-white outline-none focus:border-[#E5484D] w-44 sm:w-64"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={undo}
            aria-label="Undo"
            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={redo}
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
            <span>Export MP3 / WAV / AAC</span>
          </button>
        </div>
      </div>

      {/* Center Stage: Live Recorder + DAW Waveform Timeline */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        <div className="lg:col-span-7 xl:col-span-8 p-4 space-y-4">
          {/* Mic Recorder & Transport Card */}
          <div className="p-4 rounded-2xl bg-[#141418] border border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="h-10 px-4 rounded-xl bg-[#E5484D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? 'Pause Mix' : 'Play Mix'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleRecord()}
                  className={`h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    recording ? 'bg-red-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                  }`}
                >
                  {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4 text-[#E5484D]" />}
                  <span>{recording ? `Stop (${recordingSec}s)` : 'Record Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Audio</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleImportAudio(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="font-mono-num text-sm font-bold text-white">
                {formatTime(playheadSec)} <span className="text-zinc-500">/ {formatTime(project.durationSec)}</span>
              </div>
            </div>

            <canvas
              ref={vuCanvasRef}
              width={640}
              height={54}
              className="w-full h-14 rounded-xl bg-[#09090B] border border-zinc-800"
            />
          </div>

          {statusNote && (
            <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-900/60 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}
          {errorNote && (
            <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-900 text-xs text-red-200">
              {errorNote}
            </div>
          )}

          {/* Audio Editing Tools Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!selectedClip}
              onClick={handleSplitSelected}
              className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#E5484D]" />
              <span>Split Clip</span>
            </button>
            <button
              type="button"
              disabled={project.clips.length < 2}
              onClick={() => void handleMergeAllClips()}
              className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>Merge All Tracks</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && setClipboard(JSON.parse(JSON.stringify(selectedClip)))}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={!clipboard}
              onClick={() => {
                if (!clipboard) return;
                const nextClip: StudioClip = {
                  ...JSON.parse(JSON.stringify(clipboard)),
                  id: `clip_${Date.now()}`,
                  timelineStart: Number(playheadSec.toFixed(2)),
                };
                commit((p) => ({ ...p, clips: [...p.clips, nextClip] }));
                setSelectedClipId(nextClip.id);
              }}
              className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Clipboard className="w-3 h-3" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => {
                if (!selectedClip) return;
                commit((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== selectedClip.id) }));
                setSelectedClipId(null);
              }}
              className="h-8 px-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete</span>
            </button>
          </div>

          {/* Multi-Track Waveform Timeline */}
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#141418]">
            <div style={{ minWidth: `${Math.max(700, 150 + project.durationSec * pxPerSec)}px` }} className="relative">
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left - 140;
                  if (x >= 0) setPlayheadSec(Math.min(project.durationSec, Math.max(0, Number((x / pxPerSec).toFixed(2)))));
                }}
                className="h-7 bg-zinc-900 border-b border-zinc-800 flex items-center cursor-pointer"
              >
                <div className="w-[140px] shrink-0 px-3 text-[10px] font-mono-num font-bold text-zinc-400 border-e border-zinc-800">
                  AUDIO LANES
                </div>
                <div className="relative flex-1 h-full">
                  {Array.from({ length: Math.ceil(project.durationSec) + 1 }, (_, sec) => (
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

              <div
                style={{ left: `${140 + playheadSec * pxPerSec}px` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#E5484D] z-20 pointer-events-none"
              />

              {project.tracks.map((track) => {
                const clips = project.clips.filter((c) => c.trackId === track.id);
                return (
                  <div key={track.id} className="h-20 border-b border-zinc-800/80 flex items-center">
                    <div className="w-[140px] shrink-0 h-full px-2.5 bg-[#18181E] border-e border-zinc-800 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-zinc-200 truncate">{track.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          commit((p) => ({
                            ...p,
                            tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, muted: !t.muted } : t)),
                          }))
                        }
                        className="text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {track.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <div className="relative flex-1 h-full bg-[#0E0E12]">
                      {clips.map((clip) => {
                        const peaks = clip.assetId ? assetMap.get(clip.assetId)?.waveformPeaks : undefined;
                        const bars = peaks && peaks.length > 0 ? peaks : Array.from({ length: 36 }, (_, i) => 0.3 + 0.4 * Math.abs(Math.sin(i)));
                        const sel = clip.id === selectedClipId;
                        return (
                          <div
                            key={clip.id}
                            onClick={() => setSelectedClipId(clip.id)}
                            style={{
                              left: `${clip.timelineStart * pxPerSec}px`,
                              width: `${Math.max(48, clip.duration * pxPerSec)}px`,
                            }}
                            className={`absolute top-2 bottom-2 rounded-xl border bg-emerald-950/75 border-emerald-500/60 px-2 py-1 flex flex-col justify-between overflow-hidden cursor-pointer ${
                              sel ? 'ring-2 ring-white' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold text-white">
                              <span className="truncate">{clip.label}</span>
                              <span className="font-mono-num text-emerald-300">{clip.duration.toFixed(1)}s</span>
                            </div>
                            <div className="flex items-end gap-[2px] h-8">
                              {bars.slice(0, 48).map((val, idx) => (
                                <div
                                  key={idx}
                                  style={{ height: `${Math.max(12, Math.round(val * 100))}%` }}
                                  className="flex-1 bg-emerald-400/80 rounded-t-xs"
                                />
                              ))}
                            </div>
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

        {/* Right DSP & Mastering Rack */}
        <div className="lg:col-span-5 xl:col-span-4 bg-[#141418] border-t lg:border-t-0 lg:border-s border-zinc-800 flex flex-col">
          <div className="grid grid-cols-3 border-b border-zinc-800">
            {[
              { id: 'dsp', label: 'Clip DSP', icon: Sliders },
              { id: 'master', label: 'Master Bus', icon: Volume2 },
              { id: 'library', label: 'Sounds', icon: Music },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrawerTab(t.id as 'dsp' | 'master' | 'library')}
                  className={`py-3 text-xs font-bold border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    drawerTab === t.id ? 'border-[#E5484D] text-white' : 'border-transparent text-zinc-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 space-y-3 text-xs overflow-y-auto flex-1">
            {drawerTab === 'dsp' && (
              !selectedClip ? (
                <div className="p-6 rounded-xl border border-dashed border-zinc-700 text-center text-zinc-400">
                  Select an audio clip on the timeline to adjust Volume, EQ, Noise Reduction, Pitch, Reverb, Echo, and Pan.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="font-bold text-white truncate">{selectedClip.label}</div>

                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Volume ({Math.round(selectedClip.volume * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) =>
                          commit((p) => ({
                            ...p,
                            clips: p.clips.map((c) =>
                              c.id === selectedClip.id ? { ...c, volume: Number(e.target.value) } : c,
                            ),
                          }), false)
                        }
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Fade In ({selectedClip.fadeInSec}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={5}
                        step={0.2}
                        value={selectedClip.fadeInSec}
                        onChange={(e) =>
                          commit((p) => ({
                            ...p,
                            clips: p.clips.map((c) =>
                              c.id === selectedClip.id ? { ...c, fadeInSec: Number(e.target.value) } : c,
                            ),
                          }), false)
                        }
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Fade Out ({selectedClip.fadeOutSec}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={5}
                        step={0.2}
                        value={selectedClip.fadeOutSec}
                        onChange={(e) =>
                          commit((p) => ({
                            ...p,
                            clips: p.clips.map((c) =>
                              c.id === selectedClip.id ? { ...c, fadeOutSec: Number(e.target.value) } : c,
                            ),
                          }), false)
                        }
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Pitch ({selectedClip.dsp.pitchSemitones} st)</span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={selectedClip.dsp.pitchSemitones}
                        onChange={(e) => updateClipDsp({ pitchSemitones: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                  </div>

                  {/* 3-Band EQ & Spatial */}
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="font-bold text-white">3-Band Equalizer & Spatial</div>
                    {[
                      { label: 'Bass 120Hz', val: selectedClip.dsp.eqLowDb, key: 'eqLowDb' as const },
                      { label: 'Mid 1.8kHz', val: selectedClip.dsp.eqMidDb, key: 'eqMidDb' as const },
                      { label: 'Treble 7.5kHz', val: selectedClip.dsp.eqHighDb, key: 'eqHighDb' as const },
                    ].map((eq) => (
                      <div key={eq.key} className="flex items-center gap-2">
                        <span className="w-24 text-zinc-400">{eq.label}</span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={eq.val}
                          onChange={(e) => updateClipDsp({ [eq.key]: Number(e.target.value) })}
                          className="flex-1 accent-[#E5484D]"
                        />
                        <span className="w-9 text-end font-mono-num">{eq.val}dB</span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Reverb Mix</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedClip.dsp.reverbMix}
                        onChange={(e) => updateClipDsp({ reverbMix: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Echo Delay</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedClip.dsp.echoMix}
                        onChange={(e) => updateClipDsp({ echoMix: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 text-zinc-400">Stereo Pan</span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.1}
                        value={selectedClip.dsp.pan}
                        onChange={(e) => updateClipDsp({ pan: Number(e.target.value) })}
                        className="flex-1 accent-[#E5484D]"
                      />
                    </div>
                  </div>
                </div>
              )
            )}

            {drawerTab === 'master' && (
              <div className="space-y-2.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="font-bold text-white">Master Bus Processing Chain</div>
                {[
                  { key: 'noiseReduce' as const, label: 'Noise Reduction (High/Low Pass + FFmpeg afftdn)' },
                  { key: 'voiceEnhance' as const, label: 'Vocal Presence & Clarity Boost' },
                  { key: 'compressor' as const, label: 'Broadcast Dynamics Compressor' },
                  { key: 'limiter' as const, label: 'Output Brickwall Limiter (-1.5dB)' },
                  { key: 'normalize' as const, label: 'Peak Loudness Normalization' },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center justify-between py-1 cursor-pointer">
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(project.masterAudio[opt.key])}
                      onChange={(e) => updateMasterDsp({ [opt.key]: e.target.checked })}
                      className="accent-[#E5484D]"
                    />
                  </label>
                ))}
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                  <span>Channel Mode</span>
                  <select
                    value={project.masterAudio.channelMode}
                    onChange={(e) => updateMasterDsp({ channelMode: e.target.value as 'stereo' | 'mono' })}
                    className="h-8 px-2 rounded-lg bg-zinc-800 text-xs"
                  >
                    <option value="stereo">Stereo</option>
                    <option value="mono">Mono Broadcast</option>
                  </select>
                </div>
              </div>
            )}

            {drawerTab === 'library' && (
              <SoundLibraryPanel
                compact
                userAssets={assets}
                onAssetsUpdated={() => void onRefreshAssets()}
                onAddSoundToProject={(item, asset) => {
                  const clip = createBlankClip({
                    trackId: 'trk_a2',
                    kind: 'audio',
                    assetId: asset.id,
                    label: item.title,
                    timelineStart: Number(playheadSec.toFixed(2)),
                    duration: asset.durationSec,
                    sourceDuration: asset.durationSec,
                    trimEnd: asset.durationSec,
                  });
                  commit((p) => ({ ...p, clips: [...p.clips, clip] }));
                  setSelectedClipId(clip.id);
                  setStatusNote(`Added "${item.title}" to Track A2.`);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
