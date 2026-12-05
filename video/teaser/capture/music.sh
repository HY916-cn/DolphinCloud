#!/bin/bash
# Builds public/audio/mix.wav (118.00 s): 《Every Color》 from its first downbeat (2.072 s) for bars 1–28, 《Keep Moving》
# from 26.794 s for 20 bars, eased to exactly 111 BPM, silence for the suspense, then its last chorus from 224.818 s to
# its natural end. Usage: capture/music.sh <folder with the two .m4a files>
set -euo pipefail
D=$1; OUT="$(dirname "$0")/../public/audio/mix.wav"
ffmpeg -v error -y -i "$D/Louis The Child & Foster the People - Every Color.m4a" -i "$D/Jungle - Keep Moving.m4a" -filter_complex "
[0:a]atrim=start=2.072:duration=53.76,asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=53.28:d=0.48[a];
[1:a]atrim=start=26.794:duration=43.054,asetpts=PTS-STARTPTS,atempo=0.995616,atrim=duration=43.243,afade=t=in:d=0.01,afade=t=out:st=43.218:d=0.025,adelay=53760|53760[b];
[1:a]atrim=start=224.818:duration=13.2,asetpts=PTS-STARTPTS,afade=t=out:st=11.6:d=1.6,adelay=104800|104800[c];
[a][b][c]amix=inputs=3:normalize=0:duration=longest,volume=-2dB,atrim=duration=118,aformat=sample_rates=48000:channel_layouts=stereo[o]" \
  -map "[o]" -c:a pcm_s16le "$OUT"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
