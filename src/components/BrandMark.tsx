/**
 * Catch brand mark — a pine rounded tile holding a white "C" with the gold
 * "catch" dot. Single source of truth: used by the header, the footer and the
 * favicon (src/app/icon.svg) so the brand never drifts between places.
 */
export function BrandMark({ size = 40, className = "", title = "Catch" }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={title}
      focusable="false"
      className={className}
    >
      <rect width="48" height="48" rx="14" fill="#0E5A46" />
      <path
        d="M32.9 16.1a10.6 10.6 0 1 0 0 15.8"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <circle cx="35.6" cy="31.9" r="3.1" fill="#D9A441" />
    </svg>
  );
}
