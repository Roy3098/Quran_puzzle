import React from 'react';
import type { AvatarId, IconName } from '../types';
import { AVS } from '../utils/storage';

const FILLED = new Set<IconName>([
  'flame',
  'star',
  'star8',
  'heart',
  'play',
  'pause',
  'crescent',
  'crown',
]);

export function Icon({
  name,
  className = '',
}: {
  name: IconName;
  className?: string;
}) {
  const isFilled = FILLED.has(name);
  const paths = (): React.ReactNode => {
    switch (name) {
      case 'home':
        return (
          <>
            <path d="M3 11l9-7.5L21 11" />
            <path d="M5.5 9.5V20h13V9.5" />
            <path d="M10 20v-5.5h4V20" />
          </>
        );
      case 'book':
        return (
          <>
            <path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z" />
            <path d="M12 6.5v13" />
          </>
        );
      case 'chart':
        return (
          <>
            <rect x="4" y="11" width="4" height="9" rx="1.2" />
            <rect x="10" y="4" width="4" height="16" rx="1.2" />
            <rect x="16" y="8" width="4" height="12" rx="1.2" />
          </>
        );
      case 'award':
        return (
          <>
            <circle cx="12" cy="9" r="5.5" />
            <path d="M8.5 13.5L7 21l5-3 5 3-1.5-7.5" />
          </>
        );
      case 'user':
        return (
          <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
          </>
        );
      case 'flame':
        return (
          <path d="M12 2.5c.6 3-1.2 4.6-2.8 6.4C7.6 10.8 6.5 12.5 6.5 14.8A5.5 5.5 0 0 0 12 20.5a5.5 5.5 0 0 0 5.5-5.7c0-2.2-1-3.6-2-4.8-.3 1.3-.9 2-1.7 2.3.5-3.3-.2-6.7-1.8-9.8z" />
        );
      case 'star':
        return (
          <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
        );
      case 'star8':
        return (
          <path d="M12 2l2.6 4.2 4.8-.9-.9 4.8L22 12l-4.2 2.6.9 4.8-4.8-.9L12 22l-2.6-4.2-4.8.9.9-4.8L2 12l4.2-2.6-.9-4.8 4.8.9z" />
        );
      case 'target':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" />
          </>
        );
      case 'check':
        return <path d="M5 12.5l4.5 4.5L19 7.5" />;
      case 'checkc':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l3 3 5-6" />
          </>
        );
      case 'back':
        return <path d="M15 5l-7 7 7 7" />;
      case 'refresh':
        return (
          <>
            <path d="M20 11a8 8 0 1 0-2.3 5.7" />
            <path d="M20 4v7h-7" />
          </>
        );
      case 'heart':
        return (
          <path d="M12 20.5S3.5 15.2 3.5 9.2A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.5c0 6-8.5 11.3-8.5 11.3z" />
        );
      case 'heartoff':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M9 9l6 6M15 9l-6 6" />
          </>
        );
      case 'bulb':
        return (
          <>
            <path d="M9 18h6M10 21h4" />
            <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
          </>
        );
      case 'play':
        return <path d="M8 5.5v13l11-6.5z" />;
      case 'pause':
        return (
          <>
            <rect x="6.5" y="5" width="3.8" height="14" rx="1" />
            <rect x="13.7" y="5" width="3.8" height="14" rx="1" />
          </>
        );
      case 'calendar':
        return (
          <>
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </>
        );
      case 'clock':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3.5 2" />
          </>
        );
      case 'trophy':
        return (
          <>
            <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
            <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8.5 20.5h7" />
          </>
        );
      case 'type':
        return <path d="M5 6V4.5h14V6M12 4.5V20M9 20h6" />;
      case 'sprout':
        return (
          <>
            <path d="M12 21v-9" />
            <path d="M12 12c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5zM12 15c0-3-2.2-5-5.5-5 0 3 2.2 5 5.5 5z" />
          </>
        );
      case 'crescent':
        return <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />;
      case 'mosque':
        return (
          <>
            <path d="M6 20v-7.5a6 6 0 0 1 12 0V20" />
            <path d="M3 20h18M12 3.5v3M10 20v-3.5a2 2 0 0 1 4 0V20" />
          </>
        );
      case 'crown':
        return <path d="M3.5 8L8 12l4-7 4 7 4.5-4-1.5 11h-14z" />;
      case 'shield':
        return (
          <>
            <path d="M12 3l8 3v6c0 4.5-3.3 7.8-8 9-4.7-1.2-8-4.5-8-9V6z" />
            <path d="M8.5 12l2.5 2.5 4.5-5" />
          </>
        );
      case 'list':
        return (
          <>
            <path d="M9 6h11M9 12h11M9 18h11" />
            <circle cx="4.5" cy="6" r="1.2" />
            <circle cx="4.5" cy="12" r="1.2" />
            <circle cx="4.5" cy="18" r="1.2" />
          </>
        );
      case 'grid':
        return (
          <>
            <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
            <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
            <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
            <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
          </>
        );
      case 'eye':
        return (
          <>
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </>
        );
      case 'headset':
        return (
          <>
            <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
            <rect x="3" y="14" width="4.5" height="6.5" rx="1.8" />
            <rect x="16.5" y="14" width="4.5" height="6.5" rx="1.8" />
          </>
        );
      case 'lock':
        return (
          <>
            <rect x="5" y="11" width="14" height="9.5" rx="2.2" />
            <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
          </>
        );
      case 'users':
        return (
          <>
            <circle cx="9.5" cy="8.5" r="3.5" />
            <path d="M3 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6" />
            <circle cx="17" cy="9.5" r="2.5" />
            <path d="M17.5 14.5c2.2.6 3.5 2.3 3.5 5.5" />
          </>
        );
      case 'eyeoff':
        return (
          <>
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
            <path d="M6.3 6.3C3.8 8 2 12 2 12s3.6 6.5 10 6.5c2 0 3.7-.5 5.2-1.3" />
            <path d="M9.8 5.6c.7-.1 1.4-.1 2.2-.1 6.4 0 10 6.5 10 6.5a16.8 16.8 0 0 1-2.5 3.3" />
          </>
        );
      case 'plus':
        return <path d="M12 5v14M5 12h14" />;
      case 'trash':
        return (
          <>
            <path d="M4 7h16" />
            <path d="M9.5 7V4.5h5V7" />
            <path d="M6.5 7l1 13h9l1-13" />
          </>
        );
      case 'logout':
        return (
          <>
            <path d="M10 17l5-5-5-5" />
            <path d="M15 12H3" />
            <path d="M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" />
          </>
        );
      case 'mail':
        return (
          <>
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="M4 7l8 6 8-6" />
          </>
        );
      case 'key':
        return (
          <>
            <circle cx="8.5" cy="14.5" r="4" />
            <path d="M11.5 11.5L20 3M17 6l2.5 2.5M14.5 8.5l2 2" />
          </>
        );
      case 'quran':
        return (
          <>
            <path d="M12 6.2C9.8 4.8 6.8 4.4 4 5.1v10.2c2.8-.7 5.8-.3 8 1.2 2.2-1.5 5.2-1.9 8-1.2V5.1c-2.8-.7-5.8-.3-8 1.1z" />
            <path d="M12 6.2v10.3" />
            <path d="M7.5 19.5L12 16.5l4.5 3" />
            <path d="M7 9h2.5M14.5 9H17" />
          </>
        );
      case 'chevronright':
        return <path d="M9 5l7 7-7 7" />;
      case 'gamepad':
        return (
          <>
            <rect x="3" y="7" width="18" height="10" rx="5" />
            <path d="M8.5 10v4M6.5 12h4" />
            <circle cx="15.5" cy="11" r="1" fill="currentColor" />
            <circle cx="17.5" cy="13" r="1" fill="currentColor" />
          </>
        );
      case 'userplus':
        return (
          <>
            <circle cx="9.5" cy="8.5" r="3.5" />
            <path d="M3 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6" />
            <path d="M19 8v6M16 11h6" />
          </>
        );
      case 'close':
        return <path d="M6 6l12 12M18 6L6 18" />;
      case 'sliders':
        return (
          <>
            <path d="M4 7h16M4 17h16" />
            <circle cx="9" cy="7" r="2.2" fill="var(--card)" />
            <circle cx="15" cy="17" r="2.2" fill="var(--card)" />
          </>
        );
      case 'translate':
        return (
          <>
            <path d="M4 6h10M9 4v2c0 4.4-2.2 7.5-5 9" />
            <path d="M6.5 9.5c1.5 2.4 3.6 4.2 5.5 5" />
            <path d="M13 19l3.5-9L20 19M14.2 16.5h4.6" />
          </>
        );
      case 'download':
        return (
          <>
            <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
            <path d="M4 17v1.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V17" />
          </>
        );
      case 'info':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 16v-4.5M12 8.2h.01" />
          </>
        );
      case 'wifioff':
        return (
          <>
            <path d="M3 3l18 18" />
            <path d="M10.7 10.7a7 7 0 0 0-5.2 2.2M16.5 11.4a9.8 9.8 0 0 1 2 1.5" />
            <path d="M1.5 8.5a15.2 15.2 0 0 1 6.7-3.3M11.7 5a15.3 15.3 0 0 1 10.8 3.5" />
            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
            <circle cx="12" cy="19.5" r="0.8" fill="currentColor" />
          </>
        );
      case 'smartphone':
        return (
          <>
            <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
            <path d="M10.5 18h3" />
          </>
        );
      case 'volume':
        return (
          <>
            <path d="M11 5L6 9H3v6h3l5 4z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
          </>
        );
      case 'volumeoff':
        return (
          <>
            <path d="M11 5L6 9H3v6h3l5 4z" />
            <path d="M22 9l-6 6M16 9l6 6" />
          </>
        );
      case 'puzzle':
        return (
          <path d="M19 10V7a2 2 0 0 0-2-2h-3a2.5 2.5 0 0 0-5 0H6a2 2 0 0 0-2 2v3a2.5 2.5 0 0 1 0 5v3a2 2 0 0 0 2 2h3a2.5 2.5 0 0 1 5 0h3a2 2 0 0 0 2-2v-3a2.5 2.5 0 0 0 0-5z" />
        );
    }
  };

  return (
    <svg
      className={`w-[1.2em] h-[1.2em] shrink-0 ${className}`}
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths()}
    </svg>
  );
}

export function Avatar({
  avatar,
  size = 'md',
}: {
  avatar: AvatarId;
  size?: 'sm' | 'md' | 'xl';
}) {
  const found = AVS.find(([id]) => id === avatar) || AVS[0];
  const sizeClass =
    size === 'sm'
      ? 'w-[26px] h-[26px] text-[0.9rem]'
      : size === 'xl'
        ? 'w-[70px] h-[70px] text-[2.1rem] shadow-[0_0_0_4px_rgba(255,255,255,0.25)]'
        : 'w-10 h-10 text-[1.25rem]';

  return (
    <span
      className={`inline-grid place-items-center shrink-0 rounded-full text-white ${sizeClass}`}
      style={{ backgroundColor: found[1] }}
    >
      <Icon name={found[0]} />
    </span>
  );
}
