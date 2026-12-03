import React, {useLayoutEffect, useState} from 'react';
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  staticFile,
  useVideoConfig,
} from 'remotion';
import {COLORS, FONT_SANS} from './tokens';

const REMOTION_DETERMINISTIC_RESET = `
.dc-app *, .dc-app *::before, .dc-app *::after {
  transition: none !important;
  animation: none !important;
}
`;

export const Stage: React.FC<{
  children: React.ReactNode;
  background?: string;
}> = ({children, background = COLORS.surface}) => {
  const {height} = useVideoConfig();
  const scale = height / 1080;

  const [assetsHandle] = useState(() =>
    delayRender('Loading self-hosted fonts and DolphinCloud design-system CSS'),
  );

  useLayoutEffect(() => {
    const stylesheets = [
      {id: 'dc-teaser-fonts', href: staticFile('fonts/fonts.css')},
      {id: 'dc-teaser-tokens', href: staticFile('theme/tokens.css')},
      {id: 'dc-teaser-bundle', href: staticFile('theme/bundle.css')},
    ];

    const loadLink = ({id, href}: {id: string; href: string}) =>
      new Promise<void>((resolve) => {
        const existing = document.getElementById(id) as HTMLLinkElement | null;
        if (existing) {
          resolve();
          return;
        }
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = () => resolve();
        link.onerror = () => resolve();
        document.head.appendChild(link);
      });

    Promise.all(stylesheets.map(loadLink))
      .then(() => document.fonts.ready)
      .then(() => continueRender(assetsHandle))
      .catch(() => continueRender(assetsHandle));
  }, [assetsHandle]);

  return (
    <AbsoluteFill style={{background, overflow: 'hidden'}}>
      <style>{REMOTION_DETERMINISTIC_RESET}</style>
      <div
        style={{
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'relative',
          fontFamily: FONT_SANS,
          color: COLORS.ink,
          WebkitFontSmoothing: 'antialiased',
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};
