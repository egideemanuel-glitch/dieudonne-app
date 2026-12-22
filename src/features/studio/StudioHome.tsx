import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  FileAudio,
  FileVideo,
  Film,
  Folder,
  FolderOpen,
  HardDrive,
  HelpCircle,
  LayoutTemplate,
  Music,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteStudioMediaAsset,
  probeImportedMediaFile,
} from '../../services/studioMediaEngine';
import {
  clearAutosaveRecoverySnapshot,
  createProjectFromConfig,
  deleteStudioProjectRecord,
  duplicateStudioProjectRecord,
  readAutosaveRecoverySnapshot,
  saveStudioProject,
  STUDIO_TEMPLATES,
} from '../../services/studioService';
import type {
  StudioAspectRatio,
  StudioMediaAsset,
  StudioProject,
  StudioProjectType,
  StudioTemplate,
} from '../../types/models';
import { SoundLibraryPanel } from './SoundLibraryPanel';

interface StudioHomeProps {
  ownerUid: string;
  projects: StudioProject[];
  assets: StudioMediaAsset[];
  storageBytes: number;
  onRefreshData: () => Promise<void>;
  onOpenProject: (project: StudioProject) => void;
}

type HomeTab =
  | 'projects'
  | 'recent'
  | 'templates'
  | 'drafts'
  | 'exports'
  | 'media'
  | 'sounds'
  | 'tutorials';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StudioHome({
  ownerUid,
  projects,
  assets,
  storageBytes,
  onRefreshData,
  onOpenProject,
}: StudioHomeProps) {
  const [tab, setTab] = useState<HomeTab>('projects');
  const [folderFilter, setFolderFilter] = useState('All');
  const [aspectChoice, setAspectChoice] = useState<StudioAspectRatio>('16:9');
  const [recoveryProject, setRecoveryProject] = useState<StudioProject | null>(() => readAutosaveRecoverySnapshot());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<StudioProject | null>(null);
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<StudioMediaAsset | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const folders = useMemo(() => {
    const s = new Set<string>(['All', 'Drafts']);
    projects.forEach((p) => {
      if (p.folder) s.add(p.folder);
    });
    return Array.from(s);
  }, [projects]);

  const displayedProjects = useMemo(() => {
    let list = [...projects];
    if (tab === 'drafts') {
      list = list.filter((p) => p.status === 'draft');
    } else if (tab === 'recent') {
      list = list.slice(0, 8);
    }
    if (folderFilter !== 'All') {
      list = list.filter((p) => (p.folder || 'Drafts') === folderFilter);
    }
    return list;
  }, [projects, tab, folderFilter]);

  const allExports = useMemo(
    () =>
      projects.flatMap((p) =>
        (p.exportHistory || []).map((exp) => ({ ...exp, projectTitle: p.title, projectId: p.id })),
      ),
    [projects],
  );

  const handleCreateNew = async (type: StudioProjectType, template?: StudioTemplate) => {
    const proj = createProjectFromConfig({
      ownerUid,
      type,
      template,
      aspectRatio: template?.aspectRatio || aspectChoice,
    });
    const saved = await saveStudioProject(proj, Boolean(ownerUid && ownerUid !== 'local'));
    await onRefreshData();
    onOpenProject(saved);
  };

  const handleImportMedia = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportBusy(true);
    setStatusMessage('');
    try {
      const imported: StudioMediaAsset[] = [];
      for (const file of Array.from(files)) {
        const { asset } = await probeImportedMediaFile(file, 'Imported');
        imported.push(asset);
      }
      await onRefreshData();
      setTab('media');
      setStatusMessage(
        `Imported ${imported.length} original media file${imported.length > 1 ? 's' : ''} cleanly into local Studio Vault.`,
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Media import failed.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleSaveRename = async (proj: StudioProject) => {
    const nextTitle = renameText.trim();
    if (!nextTitle) {
      setRenamingId(null);
      return;
    }
    await saveStudioProject({ ...proj, title: nextTitle }, Boolean(ownerUid && ownerUid !== 'local'));
    setRenamingId(null);
    await onRefreshData();
  };

  const handleDuplicate = async (proj: StudioProject) => {
    duplicateStudioProjectRecord(proj);
    await onRefreshData();
    setStatusMessage(`Duplicated "${proj.title}".`);
  };

  const handleConfirmDeleteProject = async () => {
    if (!confirmDeleteProject) return;
    await deleteStudioProjectRecord(confirmDeleteProject.id, ownerUid);
    setConfirmDeleteProject(null);
    await onRefreshData();
    setStatusMessage('Project removed cleanly. Original imported media files remain safe.');
  };

  const handleConfirmDeleteAsset = async () => {
    if (!confirmDeleteAsset) return;
    await deleteStudioMediaAsset(confirmDeleteAsset.id);
    setConfirmDeleteAsset(null);
    await onRefreshData();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      {/* Studio Hero Launchpad */}
      <div className="rounded-3xl bg-gradient-to-br from-[#141418] via-[#18181F] to-[#1F1215] border border-zinc-800 p-5 sm:p-7 text-white shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E5484D]">
              <Sparkles className="w-4 h-4" />
              <span>DIEUDONNE STUDIO · PRO PRODUCTION SUITE</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Professional Video & Audio Editing Studio
            </h1>
            <p className="text-sm text-zinc-300">
              Multi-track timeline editing, WebAudio mastering DSP, FFmpeg MP4/MP3/AAC/WAV export, AI transcription, and instant publishing across DIEUDONNE.
            </p>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={aspectChoice}
              onChange={(e) => setAspectChoice(e.target.value as StudioAspectRatio)}
              aria-label="New video aspect ratio"
              className="h-11 px-3 rounded-xl bg-zinc-900/90 border border-zinc-700 text-xs font-semibold text-white outline-none"
            >
              <option value="16:9">16:9 Widescreen</option>
              <option value="9:16">9:16 Shorts / Reel</option>
              <option value="1:1">1:1 Square Post</option>
              <option value="4:5">4:5 Portrait</option>
            </select>

            <button
              type="button"
              onClick={() => void handleCreateNew('video')}
              className="min-h-[44px] px-4 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <FileVideo className="w-4 h-4" />
              <span>Create New Video</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCreateNew('audio')}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <FileAudio className="w-4 h-4 text-[#E5484D]" />
              <span>Create New Audio</span>
            </button>

            <button
              type="button"
              disabled={importBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>{importBusy ? 'Importing...' : 'Import Media'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,audio/*,image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleImportMedia(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Storage Usage & Protection Strip */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-mono-num">
              <HardDrive className="w-3.5 h-3.5 text-[#E5484D]" />
              Local Vault Usage: <strong className="text-white">{formatBytes(storageBytes)}</strong> ({assets.length} assets)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Non-destructive editing · Originals preserved until explicitly deleted
            </span>
          </div>
          {projects[0] && (
            <button
              type="button"
              onClick={() => onOpenProject(projects[0])}
              className="text-xs font-bold text-[#E5484D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Resume "{projects[0].title}"</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Autosave Crash Recovery Banner */}
      {recoveryProject && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <strong className="text-amber-900 dark:text-amber-200">Autosaved session available:</strong>{' '}
              <span className="text-amber-800 dark:text-amber-300">
                "{recoveryProject.title}" ({new Date(recoveryProject.autosavedAt).toLocaleTimeString()})
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenProject(recoveryProject);
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
            >
              Restore Project
            </button>
            <button
              type="button"
              onClick={() => {
                clearAutosaveRecoverySnapshot();
                setRecoveryProject(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-800 text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E6E1] dark:border-zinc-800 overflow-x-auto no-scrollbar">
        {[
          { id: 'projects', label: `My Projects (${projects.length})`, icon: FolderOpen },
          { id: 'recent', label: 'Recent Projects', icon: Clock },
          { id: 'templates', label: `Templates (${STUDIO_TEMPLATES.length})`, icon: LayoutTemplate },
          { id: 'drafts', label: 'Drafts', icon: Edit3 },
          { id: 'exports', label: `Exported Files (${allExports.length})`, icon: Download },
          { id: 'media', label: `Imported Media (${assets.length})`, icon: Film },
          { id: 'sounds', label: 'Music & SFX', icon: Music },
          { id: 'tutorials', label: 'Tutorials & Help', icon: HelpCircle },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as HomeTab)}
              className={`px-3.5 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'border-[#E5484D] text-[#E5484D]'
                  : 'border-transparent text-zinc-500 hover:text-[#111110] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Views */}
      {(tab === 'projects' || tab === 'recent' || tab === 'drafts') && (
        <div className="space-y-4">
          {/* Folder Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  folderFilter === f
                    ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                    : 'bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>{f}</span>
              </button>
            ))}
          </div>

          {displayedProjects.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[#E6E6E1] dark:border-zinc-800 text-center space-y-3 bg-white dark:bg-[#141417]">
              <Film className="w-9 h-9 mx-auto text-[#E5484D]" />
              <h3 className="text-base font-bold">No studio projects in this folder yet</h3>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Start with a blank timeline, pick one of 11 production templates, or import raw video and audio clips.
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateNew('video')}
                  className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-bold cursor-pointer"
                >
                  New Video Project
                </button>
                <button
                  type="button"
                  onClick={() => setTab('templates')}
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
                >
                  Browse Templates
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3 hover:border-[#E5484D]/50 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[#E5484D]">
                        {proj.type === 'audio' ? <FileAudio className="w-3.5 h-3.5" /> : <FileVideo className="w-3.5 h-3.5" />}
                        {proj.type} · {proj.aspectRatio}
                      </span>
                      <span className="text-[11px] font-mono-num text-zinc-500">
                        {proj.durationSec.toFixed(1)}s · {proj.resolution}
                      </span>
                    </div>

                    {renamingId === proj.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveRename(proj);
                          }}
                          autoFocus
                          className="flex-1 h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-[#E5484D] text-xs font-semibold outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(proj)}
                          className="px-2.5 h-8 rounded-lg bg-[#E5484D] text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h3 className="font-bold text-sm truncate">{proj.title}</h3>
                    )}

                    <div className="text-[11px] text-zinc-500 flex items-center justify-between">
                      <span>Folder: {proj.folder || 'Drafts'}</span>
                      <span>{new Date(proj.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj)}
                      className="flex-1 min-h-[36px] px-3 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Open Editor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(proj.id);
                        setRenameText(proj.title);
                      }}
                      title="Rename project"
                      aria-label="Rename project"
                      className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(proj)}
                      title="Duplicate project"
                      aria-label="Duplicate project"
                      className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProject(proj)}
                      title="Delete project"
                      aria-label="Delete project"
                      className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-600 hover:bg-red-100 dark:hover:bg-red-950/60 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STUDIO_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div
                  className="h-24 p-4 flex flex-col justify-between text-white"
                  style={{
                    background: `linear-gradient(135deg, ${tpl.accentHex} 0%, #141418 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                    <span>{tpl.category}</span>
                    <span className="font-mono-num">
                      {tpl.aspectRatio} · {tpl.resolution}
                    </span>
                  </div>
                  <div className="font-display font-bold text-sm truncate">{tpl.headlineSample}</div>
                </div>
                <div className="p-4 space-y-1.5">
                  <h3 className="font-bold text-sm">{tpl.title}</h3>
                  <p className="text-xs text-zinc-500">{tpl.description}</p>
                </div>
              </div>
              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => void handleCreateNew('video', tpl)}
                  className="w-full min-h-[38px] rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-bold hover:opacity-90 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Use Editable Template</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'exports' && (
        <div className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 p-4">
          {allExports.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No completed exports yet. Open any project and click Export to render MP4, WebM, MP3, WAV, AAC, or M4A.
            </div>
          ) : (
            <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
              {allExports.map((exp) => (
                <div key={exp.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">{exp.fileName}</div>
                    <div className="text-zinc-500 font-mono-num">
                      Project: {exp.projectTitle} · {exp.format} · {exp.qualityLabel} · {formatBytes(exp.sizeBytes)}
                    </div>
                  </div>
                  <span className="text-zinc-400 font-mono-num">{new Date(exp.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'media' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-500">
              All imported footage, audio stems, and extracted tracks are stored securely inside IndexedDB with delete protection.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Files</span>
            </button>
          </div>
          {assets.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[#E6E6E1] dark:border-zinc-800 text-center text-xs text-zinc-500">
              No imported media files yet. Import MP4, WebM, MOV, MP3, WAV, PNG, or JPG files.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{asset.name}</div>
                    <div className="text-[11px] text-zinc-500 font-mono-num mt-0.5">
                      {asset.kind.toUpperCase()} · {asset.durationSec.toFixed(1)}s · {formatBytes(asset.sizeBytes)}
                      {asset.width ? ` · ${asset.width}×${asset.height}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAsset(asset)}
                    aria-label="Delete media asset"
                    className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'sounds' && (
        <div className="rounded-2xl bg-[#141418] border border-zinc-800 p-4">
          <SoundLibraryPanel
            userAssets={assets}
            onAssetsUpdated={() => void onRefreshData()}
            onAddSoundToProject={async (sound, asset) => {
              const proj = createProjectFromConfig({
                ownerUid,
                title: `${sound.title} Mix`,
                type: 'audio',
              });
              proj.clips.push({
                id: `clip_${Date.now()}`,
                trackId: 'trk_a2',
                kind: 'audio',
                assetId: asset.id,
                label: sound.title,
                timelineStart: 0,
                duration: asset.durationSec,
                trimStart: 0,
                trimEnd: asset.durationSec,
                sourceDuration: asset.durationSec,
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
                dsp: { ...proj.masterAudio },
              });
              const saved = await saveStudioProject(proj, Boolean(ownerUid && ownerUid !== 'local'));
              await onRefreshData();
              onOpenProject(saved);
            }}
          />
        </div>
      )}

      {tab === 'tutorials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: '1. Multi-Track Video Timeline Basics',
              body: 'Import clips into your Media Bin, add them to V1 (Main Video), V2 (Overlay / PiP), T1 (Animated Titles), and A1/A2 (Audio). Move the playhead and click Split Clip to cut any segment precisely.',
            },
            {
              title: '2. AI Auto-Captions, Translation & Scene Cuts',
              body: 'Inside the AI Tools drawer, run Auto-Captions (powered by Gemini transcription), translate subtitles across 8 DIEUDONNE languages, or detect visual scene changes automatically in your browser.',
            },
            {
              title: '3. Audio Mastering Rack & Voiceover Recording',
              body: 'Record live mic voiceovers directly onto Track A1/A2 with real-time VU metering. Shape sound with 3-Band EQ, Noise Reduction, Compressor, Limiter, Reverb, Echo, and Peak Normalization.',
            },
            {
              title: '4. Aspect-Safe Export & Publishing',
              body: 'Export Video in MP4 (FFmpeg H.264) or WebM up to 1080p/4K (device gated), and Audio in MP3, WAV, AAC, or M4A—then publish straight to DIEUDONNE Videos, Shorts, Social, or Stories.',
            },
          ].map((guide) => (
            <div
              key={guide.title}
              className="p-5 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 space-y-2"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#E5484D]">
                <BookOpen className="w-4 h-4" />
                <span>{guide.title}</span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{guide.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* Confirm Project Delete Dialog */}
      {confirmDeleteProject && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141418] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-red-600 font-bold text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>Delete Studio Project?</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Delete <strong>"{confirmDeleteProject.title}"</strong>? Your original imported video and audio files in the Media Vault will stay protected and untouched.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(null)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteProject()}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Media Asset Delete Dialog */}
      {confirmDeleteAsset && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141418] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-red-600 font-bold text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>Permanently Remove Original Asset?</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              This will remove <strong>"{confirmDeleteAsset.name}"</strong> from your local IndexedDB Media Vault. Any projects referencing it will need the file re-imported.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAsset(null)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
              >
                Keep Original
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAsset()}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
