import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { mockCatalogPanel } from '../../../PTEDashboard/mock-tests/MockCatalogUI';

const metadataWidths = ['w-24', 'w-16', 'w-12', 'w-16'];
const moduleWidths = ['w-2/5', 'w-3/5', 'w-1/2'];

export function MockPreviewSkeleton({ mode, plan, preview }) {
  const sectionCount = mode === 'full' ? 3 : plan.sections.length;
  const moduleCount = sectionCount === 1 ? 5 : 2;
  return <LoadingSkeleton label={preview ? 'Loading mock preview' : 'Loading mock draft'} className="apex-mock-skeleton space-y-4">
    {preview ? <div className="flex flex-wrap gap-3">
      {metadataWidths.map((width, index) => <Shimmer key={index} className={`h-4 ${width}`} />)}
    </div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {metadataWidths.map((width, index) => <div key={index} className={index === 0 ? 'space-y-2 sm:col-span-2' : 'space-y-2'}>
        <Shimmer className={`h-3 ${width}`} />
        <Shimmer variant="block" className="h-11 w-full rounded-xl" />
      </div>)}
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      <Shimmer className="h-4 w-24" />
      {metadataWidths.slice(1).map((width, index) => <Shimmer key={index} variant="block" className={`h-6 rounded-full ${width}`} />)}
    </div>
    <div className="space-y-2.5">
      {Array.from({ length: sectionCount }, (_, section) => (
        <div key={section} className={`overflow-hidden rounded-xl border ${mockCatalogPanel}`}>
          <div className="flex min-h-16 items-center gap-3 px-3 py-2.5 sm:px-4">
            <Shimmer variant="block" className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Shimmer className={`h-4 max-w-44 ${moduleWidths[section % moduleWidths.length]}`} />
              <Shimmer className="h-3 w-22 max-w-full" />
            </div>
            <Shimmer variant="block" className="h-6 w-20 shrink-0 rounded-full" />
            <Shimmer variant="block" className="size-4 shrink-0" />
          </div>
          <div className="space-y-1.5 border-t border-theme-primary/15 bg-theme-primary/5 p-2 sm:p-3">
            {Array.from({ length: moduleCount }, (_, row) => (
              <div key={row} className={`flex min-h-12 items-center gap-3 rounded-lg border px-3 sm:px-4 ${mockCatalogPanel}`}>
                <Shimmer className={`h-4 max-w-52 ${moduleWidths[(row + section) % moduleWidths.length]}`} />
                <Shimmer variant="block" className="ml-auto h-6 w-18 shrink-0 rounded-full" />
                <Shimmer variant="block" className="size-4 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </LoadingSkeleton>;
}

export function QuestionPreviewSkeleton({ task }) {
  return <LoadingSkeleton label="Loading question preview" className="apex-mock-skeleton space-y-5">
    <div className="space-y-2">
      <Shimmer className="h-4 w-11/12" />
      <Shimmer className="h-4 w-2/3" />
    </div>
    {task.supportsImage ? <Shimmer variant="media" className="h-44 w-full rounded-xl sm:h-64" />
      : task.supportsAudio ? <div className={`flex min-h-20 items-center gap-3 rounded-xl border p-3 ${mockCatalogPanel}`}>
        <Shimmer variant="block" className="size-11 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="flex justify-between gap-2"><Shimmer className="h-3 w-8" /><Shimmer className="h-3 w-8" /></div>
          <Shimmer variant="block" className="h-2 w-full rounded-full" />
        </div>
        <Shimmer variant="block" className="hidden h-8 w-14 shrink-0 rounded-full sm:block" />
        <Shimmer variant="block" className="hidden h-2 w-20 shrink-0 sm:block" />
      </div> : <div className="space-y-3 border-t border-theme-primary/15 pt-5">
        <Shimmer className="h-4 w-full" />
        <Shimmer className="h-4 w-11/12" />
        <Shimmer className="h-4 w-4/5" />
        <Shimmer className="h-4 w-3/5" />
      </div>}
  </LoadingSkeleton>;
}
