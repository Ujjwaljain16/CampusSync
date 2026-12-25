import { useId } from 'react';
import { sealPaths } from '@/lib/seal';

interface SealProps {
  /** Text the pattern is drawn from: the credential's signature, or its id when the signature is not at hand. */
  seed: string;
  size?: number;
  broken?: boolean;
  className?: string;
}

/** Guilloche drawn from a credential. The same credential always gives the same pattern. */
export function Seal({ seed, size = 120, broken = false, className = '' }: SealProps) {
  const id = useId();
  const paths = sealPaths(seed);
  return (
    <svg
      viewBox="-100 -100 200 200"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`cs-seal ${className}`}
    >
      <defs>
        <linearGradient id={id} x1="-90" y1="-90" x2="90" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1d4fc4" />
          <stop offset="1" stopColor="#0f9a6c" />
        </linearGradient>
      </defs>
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill="none"
          stroke={broken ? '#ab2424' : `url(#${id})`}
          strokeWidth={0.7}
          strokeDasharray={broken ? '2 7' : undefined}
          opacity={broken ? 0.55 : 0.9}
        />
      ))}
    </svg>
  );
}
