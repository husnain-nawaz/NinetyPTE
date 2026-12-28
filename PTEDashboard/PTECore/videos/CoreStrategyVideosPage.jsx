import { useEffect } from 'react';
import { usePortal } from '../../shared/portalContext';
import StrategyVideosShell from '../../shared/videos/StrategyVideosShell';

/**
 * PTE Core Tutorials / PTE Video Guide page (/v1/core/youtube-videos, or /v1/youtube-videos/* in Core mode).
 */
export default function CoreStrategyVideosPage({ syncPortalMode = false }) {
  const { setPortalMode } = usePortal();

  useEffect(() => {
    if (syncPortalMode) {
      setPortalMode('core');
    }
  }, [setPortalMode, syncPortalMode]);

  return <StrategyVideosShell track="core" />;
}
