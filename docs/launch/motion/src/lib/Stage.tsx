import {ReactNode, useLayoutEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT} from './theme';

let fontsReady: Promise<void> | null = null;
const loadFonts = () => {
  fontsReady ??= Promise.all([
    new FontFace('Noto Sans SC Launch', `url(${staticFile('NotoSansSC.ttf')})`, {weight: '100 900'}).load(),
    new FontFace('Nunito Sans Launch', `url(${staticFile('NunitoSans.woff2')})`, {weight: '200 1000'}).load(),
  ]).then((faces) => {
    faces.forEach((f) => document.fonts.add(f));
  });
  return fontsReady;
};

/** 当前时刻（秒）。所有状态只由它算出。 */
export const useTime = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return frame / fps;
};

/**
 * 画面按 1920×1080 设计；4K 合成按高度等比放大，内容完全相同。
 * 字体加载完才放行渲染。
 */
export const Stage = ({bg = C.surface, children}: {bg?: string; children: ReactNode}) => {
  const {width, height} = useVideoConfig();
  const [handle] = useState(() => delayRender('加载字体'));
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    loadFonts().then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);
  const s = height / 1080;
  return (
    <AbsoluteFill style={{backgroundColor: bg, overflow: 'hidden'}}>
      {ready && (
        <div
          style={{
            position: 'absolute',
            left: (width - 1920 * s) / 2,
            top: 0,
            width: 1920,
            height: 1080,
            transform: `scale(${s})`,
            transformOrigin: '0 0',
            fontFamily: FONT,
            color: C.ink,
          }}
        >
          {children}
        </div>
      )}
    </AbsoluteFill>
  );
};
