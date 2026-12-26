import { useId, useState } from 'react';
import { BookOpen, ChevronDown, Headphones, Mic, PenLine } from 'lucide-react';
import { MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { fullMockPart } from '../../../backend/shared/mockTestTiming.js';
import { mockCatalogInk, mockCatalogPanel } from '../../../PTEDashboard/mock-tests/MockCatalogUI';

const sectionIcons = { speakingWriting: Mic, speaking: Mic, writing: PenLine, reading: BookOpen, listening: Headphones };

const questionCount = (count) => `${count} ${count === 1 ? 'question' : 'questions'}`;

function PreviewDisclosure({ title, count, details, icon: Icon, children }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const Heading = Icon ? 'h4' : 'h5';

  return <>
    <Heading>
      <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}
        className={`flex w-full cursor-pointer items-center gap-2.5 text-left hover:bg-theme-primary/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary sm:gap-3 ${Icon ? 'min-h-16 px-3 py-2.5 sm:px-4' : 'min-h-12 px-3 py-2 sm:px-4'} ${mockCatalogInk}`}>
        {Icon && <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-theme-primary/10 dark:text-theme-dark-accent">
          <Icon aria-hidden="true" className="size-4" />
        </span>}
        <span className="min-w-0 flex-1">
          <span className={`block wrap-anywhere ${Icon ? 'text-sm font-bold' : 'text-sm font-semibold'}`}>{title}</span>
          {details && <span className="mt-0.5 block text-xs text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)]">{details}</span>}
        </span>
        <span className="shrink-0 rounded-full bg-theme-primary/10 px-2.5 py-1 text-xs font-semibold whitespace-nowrap tabular-nums dark:text-theme-dark-accent">
          {questionCount(count)}
        </span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>
    </Heading>
    <div id={id} inert={!expanded} className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 motion-safe:ease-out ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
      <div className="min-h-0 overflow-hidden">
        {children}
      </div>
    </div>
  </>;
}

export default function MockPreviewSections({ mode, rows, renderQuestion }) {
  const sections = new Map();
  for (const row of rows) {
    const { skill, taskSlug } = row.question;
    const sectionId = mode === 'full' ? fullMockPart(skill) : skill;
    if (!sections.has(sectionId)) sections.set(sectionId, { count: 0, modules: new Map() });
    const section = sections.get(sectionId);
    const moduleId = `${skill}/${taskSlug}`;
    if (!section.modules.has(moduleId)) section.modules.set(moduleId, { title: row.task, questions: [] });
    section.modules.get(moduleId).questions.push(row);
    section.count += 1;
  }

  return <div className="space-y-2.5">
    {[...sections].map(([id, { count, modules }]) => {
      const title = id === 'speakingWriting' ? 'Speaking & Writing' : MOCK_SKILLS[id] ?? 'Questions';
      return <section key={id} className={`overflow-hidden rounded-xl border ${mockCatalogPanel}`}>
        <PreviewDisclosure title={title} count={count} icon={sectionIcons[id] ?? BookOpen}
          details={`${modules.size} question ${modules.size === 1 ? 'type' : 'types'}`}>
          <div className="space-y-1.5 border-t border-theme-primary/15 bg-theme-primary/5 p-2 sm:p-3">
            {[...modules].map(([moduleId, { title: task, questions }]) => (
              <div key={moduleId} className={`overflow-hidden rounded-lg border ${mockCatalogPanel}`}>
                <PreviewDisclosure title={task} count={questions.length}>
                  <ol aria-label={`${task} questions`} className="divide-y divide-theme-primary/10 border-t border-theme-primary/15">
                    {questions.map(renderQuestion)}
                  </ol>
                </PreviewDisclosure>
              </div>
            ))}
          </div>
        </PreviewDisclosure>
      </section>;
    })}
  </div>;
}
