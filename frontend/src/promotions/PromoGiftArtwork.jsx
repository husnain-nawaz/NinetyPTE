/**
 * Lightweight vector gift box + "Limited Offer" tag illustration matching
 * the promotional banner aesthetic when no custom image is uploaded.
 */
export default function PromoGiftArtwork({ accentColor = '#d946ef', className = 'w-24 h-24 sm:w-28 sm:h-28' }) {
  return (
    <svg
      viewBox="0 0 140 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="giftBoxFront" x1="16" y1="48" x2="78" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#dbeafe" />
        </linearGradient>
        <linearGradient id="giftBoxSide" x1="60" y1="54" x2="94" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id="giftRibbon" x1="20" y1="16" x2="88" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e879f9" />
          <stop offset="100%" stopColor={accentColor || '#a21caf'} />
        </linearGradient>
      </defs>

      {/* Subtle shadow */}
      <ellipse cx="52" cy="106" rx="34" ry="7" fill="#000000" fillOpacity="0.28" />

      {/* Gift box base left face */}
      <path d="M18 52L58 63V104L18 92V52Z" fill="url(#giftBoxFront)" />
      {/* Gift box base right face */}
      <path d="M58 63L86 50V90L58 104V63Z" fill="url(#giftBoxSide)" />

      {/* Gift box lid */}
      <path d="M14 40L58 29L90 39L58 51L14 40Z" fill="#f8fafc" />
      <path d="M14 40L58 51V62L14 50V40Z" fill="#e2e8f0" />
      <path d="M58 51L90 39V49L58 62V51Z" fill="#cbd5e1" />

      {/* Ribbon vertical on faces */}
      <path d="M33 56L43 59V99L33 96V56Z" fill="url(#giftRibbon)" />
      <path d="M69 57L77 54V94L69 98V57Z" fill="#a21caf" />

      {/* Ribbon bow */}
      <path d="M50 38C40 20 22 24 27 36C31 44 45 41 50 38Z" fill="url(#giftRibbon)" />
      <path d="M52 38C60 19 80 21 75 34C71 42 57 41 52 38Z" fill="url(#giftRibbon)" />
      <circle cx="51" cy="38" r="6" fill="#c026d3" />

      {/* Tilted Limited Offer tag */}
      <g transform="translate(82 46) rotate(32)">
        <rect x="0" y="0" width="54" height="30" rx="5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
        <circle cx="7" cy="15" r="2.5" fill="#94a3b8" />
        <text x="15" y="13" fill="#0f766e" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">
          Limited
        </text>
        <text x="18" y="23" fill="#0e7490" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">
          Offer
        </text>
      </g>
    </svg>
  );
}
