// Decorative Recall mark: two stacked flashcards with a check. Purely visual.
export default function Logo({ className = 'brand-mark' }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="recall-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect x="9" y="4" width="26" height="20" rx="5" fill="#a78bfa" opacity=".55" transform="rotate(8 22 14)" />
      <rect x="5" y="12" width="28" height="22" rx="6" fill="url(#recall-logo-grad)" />
      <path d="M13 23.5l4.2 4.2L26 19" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
