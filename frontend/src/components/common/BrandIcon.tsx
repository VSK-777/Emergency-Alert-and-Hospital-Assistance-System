import React, { useId } from 'react';

export interface BrandIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  variant?: 'glyph' | 'container' | 'monochrome' | 'white' | 'single-blue';
  className?: string;
  withGlow?: boolean;
}

const SHIELD_PATH =
  'M 256 106 C 322 106 382 122 414 146 C 418 150 420 156 420 164 L 420 248 C 420 354 344 426 256 462 C 168 426 92 354 92 248 L 92 164 C 92 156 94 150 98 146 C 130 122 190 106 256 106 Z';

const PULSE_FULL = 'M 146 268 L 204 268 L 228 220 L 254 318 L 280 242 L 298 268 L 366 268';
const PULSE_RED = 'M 152 268 L 204 268 L 228 220 L 254 318 L 280 242 L 298 268';
const PULSE_CYAN = 'M 298 268 L 360 268';

export const BrandIcon: React.FC<BrandIconProps> = ({
  size = 'md',
  variant = 'container',
  className = '',
  withGlow = false,
}) => {
  const uid = useId().replace(/:/g, '');

  const getDimension = () => {
    if (typeof size === 'number') return { width: size, height: size };
    switch (size) {
      case 'xs':
        return { width: 16, height: 16 };
      case 'sm':
        return { width: 24, height: 24 };
      case 'md':
        return { width: 36, height: 36 };
      case 'lg':
        return { width: 48, height: 48 };
      case 'xl':
        return { width: 64, height: 64 };
      default:
        return { width: 36, height: 36 };
    }
  };

  const { width, height } = getDimension();
  const cutMaskId = `crossCut_${uid}`;
  const monoMaskId = `monoCut_${uid}`;

  if (variant === 'monochrome' || variant === 'white' || variant === 'single-blue') {
    const strokeOrFill =
      variant === 'white'
        ? '#FFFFFF'
        : variant === 'single-blue'
          ? '#1677FF'
          : 'currentColor';

    return (
      <svg
        viewBox="0 0 512 512"
        width={width}
        height={height}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`inline-block shrink-0 ${className}`}
        aria-label="Emergency Alert and Hospital Assistance System Emblem"
        role="img"
      >
        <defs>
          <mask id={monoMaskId}>
            <rect x="0" y="0" width="512" height="512" fill="white" />
            <rect x="222" y="162" width="68" height="212" rx="16" fill="black" />
            <rect x="150" y="234" width="212" height="68" rx="16" fill="black" />
            <circle cx="256" cy="106" r="26" fill="black" />
          </mask>
        </defs>
        <path
          d="M 206 66 A 68 68 0 0 1 306 66"
          stroke={strokeOrFill}
          strokeWidth="15"
          strokeLinecap="round"
        />
        <path d={SHIELD_PATH} fill={strokeOrFill} mask={`url(#${monoMaskId})`} />
        <circle cx="256" cy="106" r="14" fill={strokeOrFill} />
        <path
          d="M 152 268 L 204 268 L 228 220 L 254 318 L 280 242 L 298 268 L 360 268"
          stroke={strokeOrFill}
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="360" cy="268" r="9" fill={strokeOrFill} />
      </svg>
    );
  }

  const shieldEmblem = (
    <>
      <defs>
        <mask id={cutMaskId}>
          <rect x="0" y="0" width="512" height="512" fill="white" />
          <path
            d={PULSE_FULL}
            fill="none"
            stroke="black"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </mask>
      </defs>
      <path
        d="M 206 66 A 68 68 0 0 1 306 66"
        stroke="#20C7D9"
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path
        d={SHIELD_PATH}
        fill="#102A43"
        className="stroke-[#1677FF] dark:stroke-[#20C7D9]"
        strokeWidth="18"
        strokeLinejoin="round"
      />
      <circle cx="256" cy="106" r="24" fill="#102A43" />
      <circle cx="256" cy="106" r="14" fill="#20C7D9" />
      <g mask={`url(#${cutMaskId})`}>
        <rect x="222" y="162" width="68" height="212" rx="16" fill="#FFFFFF" />
        <rect x="150" y="234" width="212" height="68" rx="16" fill="#FFFFFF" />
      </g>
      <path
        d={PULSE_RED}
        stroke="#E53945"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={PULSE_CYAN}
        stroke="#20C7D9"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="360" cy="268" r="9" fill="#20C7D9" />
    </>
  );

  if (variant === 'glyph') {
    return (
      <svg
        viewBox="0 0 512 512"
        width={width}
        height={height}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`inline-block shrink-0 ${withGlow ? 'drop-shadow-[0_4px_14px_rgba(22,119,255,0.28)]' : ''} ${className}`}
        aria-label="Emergency Alert and Hospital Assistance System Emblem"
        role="img"
      >
        {shieldEmblem}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 512 512"
      width={width}
      height={height}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 ${withGlow ? 'drop-shadow-[0_6px_18px_rgba(22,119,255,0.28)]' : ''} ${className}`}
      aria-label="Emergency Alert and Hospital Assistance System Icon"
      role="img"
    >
      <rect
        x="4"
        y="4"
        width="504"
        height="504"
        rx="112"
        className="fill-[#F5F8FC] stroke-[#D9E2EC] dark:fill-[#102A43] dark:stroke-[#1E3A5F]"
        strokeWidth="8"
      />
      <g transform="translate(46, 46) scale(0.8203125)">{shieldEmblem}</g>
    </svg>
  );
};
