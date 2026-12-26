import { useState } from 'react';
import { ListOrdered, X } from 'lucide-react';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { apiRequest } from '../../services/adminApiRequest';
import { MockOrderControls, useMockReorder } from './MockOrderControls';
import { iconButton, panel, primaryButton, SelectFilter } from './mockTestControls';

const codes = (items) => items.map(({ blueprintCode }) => blueprintCode);

function PublishedOrder({ items, track, mode, skillSection, onSaved }) {
  const [ordered, setOrdered] = useState(items);
  const [confirmation, setConfirmation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const reorder = useMockReorder(ordered, setOrdered);
  const changed = codes(ordered).some((code, index) => code !== items[index]?.blueprintCode);
  async function save() {
    setSaving(true);
    setError('');
    try {
      await apiRequest('/api/mock-tests/drafts/order', {
        method: 'PUT', body: JSON.stringify({ mode, track, skillSection, codes: codes(ordered) }),
      });
      setConfirmation(false);
      onSaved(ordered);
    } catch (issue) {
      setError(issue.message);
    } finally {
      setSaving(false);
    }
  }
  return <>
    <div className="max-h-[30rem] overflow-auto rounded-xl border border-slate-200 dark:border-zinc-700">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-slate-50 dark:bg-zinc-800"><tr><th className="p-3">No.</th><th className="p-3">Mock test</th><th className="p-3 text-right">Move</th></tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {ordered.map((item, index) => <tr key={item.blueprintCode} {...reorder.itemProps(index)}>
            <td className="px-3 py-2 font-semibold tabular-nums">{index + 1}</td>
            <th scope="row" className="px-2 py-2 font-semibold wrap-anywhere">{item.title}
              <span className="mt-0.5 block text-xs font-normal text-slate-600 dark:text-zinc-400">
                {MOCK_DIFFICULTY_LABELS[item.difficulty]} · {item.questionCount} questions
              </span>
            </th>
            <td className="px-2 py-2"><div className="flex justify-end"><MockOrderControls index={index} length={ordered.length} reorder={reorder} label={item.title} disabled={saving} /></div></td>
          </tr>)}
          {!ordered.length && <tr><td colSpan={3} className="p-6 text-center">No published mocks in this list.</td></tr>}
        </tbody>
      </table>
    </div>
    {ordered.length > 0 && <button type="button" className={primaryButton} disabled={!changed || saving}
      onClick={() => { setError(''); setConfirmation(true); }}><ListOrdered aria-hidden="true" className="size-4" />Save student order</button>}
    <ConfirmDeleteModal open={confirmation} native primary title="Update student catalog order?" confirmLabel="Save order"
      message="Students will see these tests in the numbered order shown." confirmIcon={ListOrdered} busy={saving} error={error}
      busyLabel="Saving…" onConfirm={save} onCancel={() => setConfirmation(false)} />
  </>;
}

export default function MockCatalogOrder({ mode, tests, onClose, onSaved }) {
  const first = tests.find((test) => test.isPublished);
  const [track, setTrack] = useState(first?.track ?? 'core');
  const [skillSection, setSkillSection] = useState(mode === 'full' ? 'all' : first?.skillSection ?? 'reading');
  const items = tests.filter((test) => test.isPublished && test.track === track && test.skillSection === skillSection)
    .sort((a, b) => a.displayOrder - b.displayOrder).map((test) => ({
      ...test, title: test.publishedTitle ?? test.title, difficulty: test.publishedDifficulty ?? test.difficulty,
      questionCount: test.publishedQuestionCount ?? test.questionCount,
    }));
  return <section aria-labelledby="mock-order-heading" className={`${panel} space-y-3 p-4 sm:p-5`}>
    <header className="flex items-center justify-between gap-2">
      <h2 id="mock-order-heading" className="text-lg font-bold">Student catalog order</h2>
      <button type="button" className={iconButton} aria-label="Close catalog order" onClick={onClose}><X aria-hidden="true" className="size-4" /></button>
    </header>
    <div className="grid max-w-xl gap-2 sm:grid-cols-2">
      <SelectFilter label="Exam track" options={QUESTION_TRACK_LABELS} value={track} onChange={setTrack} />
      {mode !== 'full' && <SelectFilter label="Skill" options={MOCK_SKILLS} value={skillSection} onChange={setSkillSection} />}
    </div>
    <PublishedOrder key={JSON.stringify([track, skillSection, codes(items)])} items={items} track={track} mode={mode} skillSection={skillSection} onSaved={onSaved} />
  </section>;
}
