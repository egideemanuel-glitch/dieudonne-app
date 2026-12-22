import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  getStudioStorageUsageBytes,
  listStudioMediaAssets,
} from '../../services/studioMediaEngine';
import {
  listStudioProjects,
  saveStudioProject,
  writeAutosaveRecoverySnapshot,
} from '../../services/studioService';
import type {
  AppSection,
  StudioExportRecord,
  StudioMediaAsset,
  StudioProject,
} from '../../types/models';
import { AudioEditorWorkspace } from './AudioEditorWorkspace';
import { ExportPublishModal } from './ExportPublishModal';
import { StudioHome } from './StudioHome';
import { VideoEditorWorkspace } from './VideoEditorWorkspace';

interface StudioSectionProps {
  onOpenSection: (section: AppSection) => void;
}

export function StudioSection({ onOpenSection }: StudioSectionProps) {
  const { user, isVerified } = useAuth();
  const ownerUid = user?.uid || 'local';

  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [assets, setAssets] = useState<StudioMediaAsset[]>([]);
  const [storageBytes, setStorageBytes] = useState(0);
  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const refreshAll = useCallback(async () => {
    const [pList, aList, bytes] = await Promise.all([
      listStudioProjects(user?.uid),
      listStudioMediaAssets(),
      getStudioStorageUsageBytes(),
    ]);
    setProjects(pList);
    setAssets(aList);
    setStorageBytes(bytes);
  }, [user?.uid]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Autosave active project snapshot + persistent store every 4 seconds when idle
  useEffect(() => {
    if (!activeProject) return;
    writeAutosaveRecoverySnapshot(activeProject);
    const timer = window.setTimeout(() => {
      void saveStudioProject(activeProject, Boolean(user?.uid && isVerified)).then((saved) => {
        setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [activeProject, user?.uid, isVerified]);

  const handleBackHome = async () => {
    if (activeProject) {
      await saveStudioProject(activeProject, Boolean(user?.uid && isVerified));
    }
    setActiveProject(null);
    await refreshAll();
  };

  const handleExportComplete = async (record: StudioExportRecord) => {
    if (!activeProject) return;
    const updated: StudioProject = {
      ...activeProject,
      status: 'exported',
      exportHistory: [record, ...(activeProject.exportHistory || [])],
    };
    setActiveProject(updated);
    await saveStudioProject(updated, Boolean(user?.uid && isVerified));
    await refreshAll();
  };

  if (!activeProject) {
    return (
      <StudioHome
        ownerUid={ownerUid}
        projects={projects}
        assets={assets}
        storageBytes={storageBytes}
        onRefreshData={refreshAll}
        onOpenProject={(proj) => setActiveProject(proj)}
      />
    );
  }

  return (
    <>
      {activeProject.type === 'video' ? (
        <VideoEditorWorkspace
          project={activeProject}
          assets={assets}
          onChangeProject={setActiveProject}
          onRefreshAssets={refreshAll}
          onBackHome={() => void handleBackHome()}
          onOpenExport={() => setExportOpen(true)}
        />
      ) : (
        <AudioEditorWorkspace
          project={activeProject}
          assets={assets}
          onChangeProject={setActiveProject}
          onRefreshAssets={refreshAll}
          onBackHome={() => void handleBackHome()}
          onOpenExport={() => setExportOpen(true)}
        />
      )}

      <ExportPublishModal
        open={exportOpen}
        project={activeProject}
        onClose={() => setExportOpen(false)}
        onExportComplete={(rec) => void handleExportComplete(rec)}
        onOpenSection={(sec) => {
          setExportOpen(false);
          onOpenSection(sec);
        }}
      />
    </>
  );
}
