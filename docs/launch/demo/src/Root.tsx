import {Composition, staticFile} from 'remotion';
import {Clip, Tablet, Props} from './Tablet';

const FPS = 25;

// 时长取自录制时写下的 <段名>.json。样片 1920×1080；成片 3840×2160，画面相同，按高度等比放大。
const metadata = async ({props}: {props: Props}) => {
  const clip: Clip = await fetch(staticFile(`${props.name}.json`)).then((r) => r.json());
  return {durationInFrames: Math.ceil(clip.seconds * FPS), props: {...props, clip}};
};

const shots = [
  {id: 'Deposit', name: 'counter-deposit'},
  {id: 'Withdraw', name: 'counter-withdraw'},
];

export const Root = () => (
  <>
    {shots.flatMap(({id, name}) =>
      [
        [id, 1920, 1080],
        [`${id}4K`, 3840, 2160],
      ].map(([cid, width, height]) => (
        <Composition
          key={cid}
          id={cid as string}
          component={Tablet}
          fps={FPS}
          width={width as number}
          height={height as number}
          durationInFrames={1}
          defaultProps={{name} as Props}
          calculateMetadata={metadata}
        />
      )),
    )}
  </>
);
