export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="TapeShop"
      className="shrink-0"
    >
      <title>TapeShop</title>
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path
        d="M10 12h12l1.4 12H8.6L10 12zm3.2-2.2a2.8 2.8 0 0 1 5.6 0h-1.8a1 1 0 0 0-2 0h-1.8z"
        fill="currentColor"
      />
    </svg>
  );
}
