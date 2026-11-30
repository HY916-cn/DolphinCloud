import {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {drawFrame, Params} from './scene';

const FONT = 'Noto Sans SC Launch';
let fontReady: Promise<void> | null = null;
const loadFont = () => {
  fontReady ??= new FontFace(FONT, `url(${staticFile('NotoSansSC.ttf')})`, {weight: '100 900'})
    .load()
    .then((f) => {
      document.fonts.add(f);
    });
  return fontReady;
};

export const KLine = (props: Params) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const [handle] = useState(() => delayRender('加载 Noto Sans SC'));
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    loadFont().then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);

  useLayoutEffect(() => {
    if (ready && ref.current) drawFrame(ref.current, frame / fps, props);
  }, [ready, frame, fps, props]);

  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={ref} width={width} height={height} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};
