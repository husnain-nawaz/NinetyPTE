import { Info, Megaphone, Tag, TriangleAlert } from 'lucide-react';
import { normalizeAnnouncementBarStyle } from '../../../backend/shared/announcementBarStyles.js';
import { PassageContent } from '../../../PTEDashboard/shared/QuestionPassage.jsx';
import PromotionDiscountCode from './PromotionDiscountCode';

const DESIGNS = {
  classic: {
    Icon: Info,
    bar: 'bg-[#0d5488] text-white',
    icon: 'size-4 text-cyan-200',
    highlight: 'text-[#3ee4f0]',
  },
  soft: {
    Icon: Megaphone,
    bar: 'border-b border-sky-200 bg-sky-50 text-sky-950',
    icon: 'size-6 rounded-full bg-sky-100 p-1 text-sky-700',
    highlight: 'text-sky-800',
  },
  promotion: {
    Icon: Tag,
    bar: 'bg-linear-to-r from-indigo-900 via-violet-800 to-fuchsia-900 text-white',
    icon: 'size-4 text-violet-200',
    highlight: 'rounded-full bg-white/15 px-2 py-0.5 text-white box-decoration-clone',
  },
  important: {
    Icon: TriangleAlert,
    bar: 'border-t-2 border-amber-500 bg-amber-100 text-amber-950',
    icon: 'size-4 text-amber-800',
    highlight: 'text-amber-950 underline decoration-amber-500 underline-offset-2 [.student-home_&]:no-underline',
  },
};

export default function TopAnnouncementBar({ promo, isPreview = false }) {
  const style = normalizeAnnouncementBarStyle(promo.announcementStyle);
  const { Icon, bar, icon, highlight } = DESIGNS[style];

  return (
    <div className={`@container flex items-center justify-center gap-2 px-4 py-2.5 text-center text-xs font-medium ${bar}`}>
      <Icon aria-hidden="true" className={`shrink-0 ${icon}`} />
      <div
        className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] @min-[640px]:text-[13px]"
        onClick={isPreview ? (event) => {
          if (event.target.closest('a')) event.preventDefault();
        } : undefined}
      >
        {promo.messageDocument ? <PassageContent document={promo.messageDocument} /> : (
          <>
            {promo.headlineHighlight && (
              <><strong className={`font-bold ${highlight}`}>{promo.headlineHighlight}</strong>{' '}</>
            )}
            {promo.description}
          </>
        )}
      </div>
      <PromotionDiscountCode discount={promo.discount} />
    </div>
  );
}
