import React from 'react';
import type { Track } from '../types/music';

interface ArtworkProps {
  accentColor: string;
  secondaryColor: string;
  pattern?: Track['artPattern'];
  imageUrl?: string | null;
  title?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  isPlaying?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ArtworkProps['size']>, string> = {
  xs: 'w-10 h-10',
  sm: 'w-12 h-12',
  md: 'w-14 h-14',
  lg: 'w-40 h-40',
  xl: 'w-56 h-56',
  full: 'w-full h-full',
};

const ROUNDED_CLASSES: Record<NonNullable<ArtworkProps['rounded']>, string> = {
  sm: 'rounded',
  md: 'rounded-md',
  lg: 'rounded-xl',
  full: 'rounded-full',
};

export const Artwork: React.FC<ArtworkProps> = ({
  accentColor,
  secondaryColor,
  pattern = 'fox',
  imageUrl,
  title = '',
  size = 'md',
  rounded = 'sm',
  isPlaying = false,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden shrink-0 select-none ${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} ${className}`}
        style={{
          background: `linear-gradient(135deg, ${accentColor}, ${secondaryColor})`,
        }}
      >
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none ${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${accentColor}, ${secondaryColor})`,
      }}
    >
      <svg
        viewBox="0 0 200 200"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid slice"
        aria-label={title}
      >
        <defs>
          <linearGradient id={`grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentColor} />
            <stop offset="100%" stopColor={secondaryColor} />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </radialGradient>
        </defs>

        <rect width="200" height="200" fill={`url(#grad-${uid})`} />
        <rect width="200" height="200" fill={`url(#glow-${uid})`} />

        {pattern === 'fox' && (
          <g opacity="0.88">
            <circle cx="100" cy="100" r="64" fill="rgba(0,0,0,0.22)" />
            <polygon points="56,64 78,94 52,110" fill="#ffffff" opacity="0.92" />
            <polygon points="144,64 122,94 148,110" fill="#ffffff" opacity="0.92" />
            <polygon points="52,110 100,148 148,110 122,94 78,94" fill="#ffffff" opacity="0.82" />
            <polygon points="92,134 108,134 100,144" fill={secondaryColor} />
          </g>
        )}

        {pattern === 'vinyl' && (
          <g>
            <circle cx="100" cy="100" r="76" fill="#111111" opacity="0.72" />
            <circle cx="100" cy="100" r="58" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
            <circle cx="100" cy="100" r="42" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
            <circle cx="100" cy="100" r="24" fill={accentColor} />
            <circle cx="100" cy="100" r="7" fill="#111111" />
          </g>
        )}

        {pattern === 'sunset' && (
          <g>
            <circle cx="100" cy="94" r="48" fill="#ffffff" opacity="0.85" />
            <rect x="0" y="106" width="200" height="8" fill={secondaryColor} opacity="0.85" />
            <rect x="0" y="122" width="200" height="10" fill={secondaryColor} opacity="0.9" />
            <rect x="0" y="140" width="200" height="60" fill="rgba(0,0,0,0.38)" />
          </g>
        )}

        {pattern === 'prism' && (
          <g>
            <polygon points="100,32 168,154 32,154" fill="none" stroke="#ffffff" strokeWidth="6" opacity="0.88" />
            <polygon points="100,56 146,142 54,142" fill="rgba(255,255,255,0.18)" />
            <line x1="20" y1="110" x2="86" y2="95" stroke="#ffffff" strokeWidth="4" opacity="0.75" />
            <line x1="116" y1="96" x2="188" y2="122" stroke="#ffeb3b" strokeWidth="5" opacity="0.8" />
          </g>
        )}

        {pattern === 'grid' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="2">
            <line x1="0" y1="50" x2="200" y2="50" />
            <line x1="0" y1="100" x2="200" y2="100" />
            <line x1="0" y1="150" x2="200" y2="150" />
            <line x1="50" y1="0" x2="50" y2="200" />
            <line x1="100" y1="0" x2="100" y2="200" />
            <line x1="150" y1="0" x2="150" y2="200" />
            <rect x="64" y="64" width="72" height="72" fill="rgba(255,255,255,0.18)" stroke="#ffffff" strokeWidth="3" />
          </g>
        )}

        {pattern === 'waves' && (
          <g fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="4">
            <path d="M-10,70 Q50,35 100,70 T210,70" />
            <path d="M-10,100 Q50,65 100,100 T210,100" strokeOpacity="0.75" />
            <path d="M-10,130 Q50,95 100,130 T210,130" />
            <path d="M-10,160 Q50,125 100,160 T210,160" strokeOpacity="0.4" />
          </g>
        )}

        {pattern === 'neon' && (
          <g>
            <rect x="34" y="34" width="132" height="132" rx="22" fill="none" stroke="#ffffff" strokeWidth="5" opacity="0.85" />
            <circle cx="100" cy="100" r="34" fill="none" stroke="#ffffff" strokeWidth="5" opacity="0.9" />
            <circle cx="144" cy="56" r="8" fill="#ffffff" />
          </g>
        )}

        {pattern === 'minimal' && (
          <g>
            <circle cx="100" cy="100" r="52" fill="rgba(255,255,255,0.18)" />
            <circle cx="100" cy="100" r="22" fill="rgba(255,255,255,0.75)" />
          </g>
        )}
      </svg>

      {isPlaying && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <div className="flex items-end gap-0.5 h-4">
            <span className="w-1 bg-white rounded-t animate-eq-1" />
            <span className="w-1 bg-white rounded-t animate-eq-2" />
            <span className="w-1 bg-white rounded-t animate-eq-3" />
          </div>
        </div>
      )}
    </div>
  );
};
