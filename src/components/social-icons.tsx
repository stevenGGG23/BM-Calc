/**
 * Lucide has no company icons, so these two are drawn to match it: same size, same line weight.
 */
function LineIcon({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function InstagramIcon({ size = 20 }: { size?: number }) {
  return (
    <LineIcon size={size}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </LineIcon>
  );
}

export function TikTokIcon({ size = 20 }: { size?: number }) {
  return (
    <LineIcon size={size}>
      <path d="M16 2c.3 2.9 2.2 4.7 5 5v3.7c-1.9 0-3.6-.6-5-1.6V16a6 6 0 1 1-7-5.9v3.8a2.3 2.3 0 1 0 3.3 2.1V2z" />
    </LineIcon>
  );
}
