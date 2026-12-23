interface StudioLogoProps {
  compact?: boolean;
}

export function StudioLogo({ compact = false }: StudioLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 22 : 26}
        height={compact ? 22 : 26}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="6"
          fill="#151821"
          stroke="#323848"
          strokeWidth="1.25"
        />
        <path
          d="M14 6.5L19.8 11.2L17.6 18.8H10.4L8.2 11.2L14 6.5Z"
          stroke="#F1F3F6"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="13.5" r="2.6" fill="#2F80ED" />
        <path
          d="M6.5 21.5H21.5"
          stroke="#2F80ED"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
      <span
        className={`font-semibold tracking-tight text-[#F1F3F6] ${
          compact ? "text-[15px]" : "text-[17px]"
        }`}
        style={{ fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif' }}
      >
        AI Photo Studio
      </span>
    </span>
  );
}
