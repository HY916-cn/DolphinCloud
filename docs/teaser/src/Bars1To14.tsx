import React from 'react';
import {Act1Overture} from './Act1Overture';
import {Act2Account} from './Act2Account';
import {Act2Counter} from './Act2Counter';
import {Bars1To14Audio} from './sfx';
import {Stage} from './Stage';

export type Bars1To14Props = {
  /**
   * Optional relative path inside `public/` for licensed BGM track
   * (e.g. `music/every-color.mp3`, 125 BPM starting at 0:00.00).
   */
  musicSrc?: string;
};

export const Bars1To14: React.FC<Bars1To14Props> = ({musicSrc}) => {
  return (
    <Stage>
      <Bars1To14Audio musicSrc={musicSrc} />
      <Act1Overture />
      <Act2Counter />
      <Act2Account />
    </Stage>
  );
};
