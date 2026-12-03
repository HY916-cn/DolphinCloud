import React from 'react';
import {icons, type IconName} from './generated/icons';

export type {IconName};

/**
 * Verbatim Icon & Notice components from client/src/components/ui.tsx
 * using the generated Lucide icon set and bundle.css classes.
 */
export function Icon({name}: {name: IconName}) {
  return (
    <svg
      className="dc-icon"
      data-icon={name}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{__html: icons[name]}}
    />
  );
}

const NOTICE = {
  info: 'help',
  success: 'success',
  danger: 'warning',
  coin: 'coin',
} as const;

export function Notice({
  tone = 'info',
  title,
  icon,
  children,
}: {
  tone?: keyof typeof NOTICE;
  title: string;
  icon?: IconName;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`dc-notice ${tone === 'info' ? '' : `dc-notice-${tone}`}`}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon name={icon ?? NOTICE[tone]} />
      <div>
        <p className="dc-notice-title">{title}</p>
        {children && <p className="dc-notice-text">{children}</p>}
      </div>
    </div>
  );
}

const STAR = Array.from({length: 10}, (_, i) => {
  const r = i % 2 ? 6.5 : 16;
  const a = (Math.PI / 5) * i - Math.PI / 2;
  return `${(50 + r * Math.cos(a)).toFixed(1)},${(49 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const RIM = [...'海豚银行'];

/**
 * Verbatim PassbookSeal from client/src/components/Passbook.tsx
 */
export function PassbookSeal() {
  return (
    <svg className="dc-pb-seal" viewBox="0 0 100 100" aria-hidden="true">
      <filter id="dc-teaser-pb-ink">
        <feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves={3} seed={7} />
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.6 2.2" />
        <feComposite in="SourceGraphic" operator="in" />
      </filter>
      <g fill="currentColor" filter="url(#dc-teaser-pb-ink)">
        <circle cx="50" cy="50" r="45.5" fill="none" stroke="currentColor" strokeWidth="4" />
        {RIM.map((c, i) => (
          <text
            key={c}
            x="50"
            y="20.5"
            fontSize="15"
            fontWeight="800"
            textAnchor="middle"
            transform={`rotate(${(i - (RIM.length - 1) / 2) * 40} 50 50)`}
          >
            {c}
          </text>
        ))}
        <polygon points={STAR} />
        <text
          x="50"
          y="80"
          fontSize="9.5"
          fontWeight="700"
          textAnchor="middle"
          letterSpacing=".5"
        >
          业务专用章
        </text>
      </g>
    </svg>
  );
}
