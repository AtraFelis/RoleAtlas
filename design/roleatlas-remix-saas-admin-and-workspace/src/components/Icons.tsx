import React from 'react';

export type IconName =
  | 'sun'
  | 'moon'
  | 'search'
  | 'x'
  | 'link'
  | 'download'
  | 'chevronRight'
  | 'check'
  | 'arrowRight'
  | 'sortNone'
  | 'sortAsc'
  | 'sortDesc';

interface IconProps {
  name: IconName;
  size?: number;
}

export const Icon: React.FC<IconProps> = ({ name, size = 16 }) => {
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
      aria-hidden="true"
    >
      {name === 'sun' && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </>
      )}
      {name === 'moon' && (
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      )}
      {name === 'search' && (
        <>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </>
      )}
      {name === 'x' && <path d="M18 6 6 18M6 6l12 12" />}
      {name === 'link' && (
        <>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </>
      )}
      {name === 'download' && (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </>
      )}
      {name === 'chevronRight' && <polyline points="9 18 15 12 9 6" />}
      {name === 'check' && <polyline points="20 6 9 17 4 12" />}
      {name === 'arrowRight' && (
        <>
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </>
      )}
      {name === 'sortNone' && (
        <>
          <path d="m7 15 5 5 5-5" />
          <path d="m7 9 5-5 5 5" />
        </>
      )}
      {name === 'sortAsc' && <path d="m7 14 5-5 5 5" />}
      {name === 'sortDesc' && <path d="m7 10 5 5 5-5" />}
    </svg>
  );
};
