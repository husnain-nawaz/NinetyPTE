export default function PromotionDiscountCode({ discount }) {
  if (!discount?.code) return null;
  return (
    <span className="promo-discount-code inline-block max-w-full rounded-md border border-current/30 px-2 py-1 text-xs font-semibold">
      Code <code className="break-all font-bold">{discount.code}</code>
    </span>
  );
}
