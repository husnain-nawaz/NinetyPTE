import { Info } from 'lucide-react';

export default function TopAnnouncementBar({ promo }) {
  return (
    <div className="flex items-center justify-center gap-2 bg-[#0d5488] px-4 py-2.5 text-center text-xs font-medium text-white sm:text-[13px]">
      <Info aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-200" />
      <span className="min-w-0 break-words">
        {promo.headlineHighlight && (
          <><strong className="font-bold text-[#3ee4f0]">{promo.headlineHighlight}</strong>{' '}</>
        )}
        {promo.description}
      </span>
    </div>
  );
}
