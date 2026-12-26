import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import ManagedPagesPanel from './ManagedPagesPanel';

export default function BlogPanel() {
  const [searchParams] = useSearchParams();
  const creating = searchParams.has('new');

  return (
    <section aria-labelledby="blog-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ApexPanelPageHeading id="blog-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Blog</ApexPanelPageHeading>
        {!creating && (
          <Link to="?view=blog&new=1" className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-cyan-800">
            <Plus aria-hidden="true" className="size-4" />
            New post
          </Link>
        )}
      </div>
      <ManagedPagesPanel kind="blog" creating={creating} />
    </section>
  );
}
