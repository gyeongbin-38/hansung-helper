export function Logo({
  size = 24,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  // assets/logo-src.svg와 같은 마크 — 인라인 SVG라 크기·테마에 깨지지 않는다
  return (
    <svg
      className={`brand-logo ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#012461" />
      <g transform="translate(32 33) scale(0.86) translate(-32 -33)">
        <path fill="#ffffff" d="M32 7 57 18.5 32 30 7 18.5Z" />
        <path
          fill="#ffffff"
          d="M21.5 25.5v7.2c0 4.8 21 4.8 21 0v-7.2l-10.5 5.7Z"
        />
        <path
          d="M57 18.5v11"
          stroke="#f5b93b"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="57" cy="34.5" r="2.9" fill="#f5b93b" />
        <path
          fill="#ffffff"
          d="M32 45.5c-4.6-2.8-11.4-3.1-17-1.2v12.4c5.6-1.9 12.4-1.6 17 1.2 4.6-2.8 11.4-3.1 17-1.2V44.3c-5.6-1.9-12.4-1.6-17 1.2Z"
        />
        <path d="M32 45.8v11.7" stroke="#012461" strokeWidth="1.7" />
      </g>
    </svg>
  );
}
