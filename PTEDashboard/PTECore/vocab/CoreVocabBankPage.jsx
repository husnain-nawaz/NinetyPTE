import { useEffect } from 'react';
import { usePortal } from '../../shared/portalContext';
import VocabBankShell from '../../shared/vocab/VocabBankShell';

/**
 * PTE Core Vocab Bank view (/v1/vocab-bank in Core mode, or /v1/core/vocab-bank).
 */
export default function CoreVocabBankPage({ syncPortalMode = false }) {
  const { setPortalMode } = usePortal();

  useEffect(() => {
    if (syncPortalMode) {
      setPortalMode('core');
    }
  }, [setPortalMode, syncPortalMode]);

  return (
    <VocabBankShell
      track="core"
      videoGuidePath="/v1/core/youtube-videos"
    />
  );
}
