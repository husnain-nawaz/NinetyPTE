import VocabBankShell from '../../shared/vocab/VocabBankShell';

/**
 * PTE Academic Vocab Bank page (/v1/vocab-bank, /vocab-bank).
 */
export default function AcademicVocabBankPage() {
  return (
    <VocabBankShell
      track="academic"
      videoGuidePath="/v1/youtube-videos/1"
    />
  );
}
