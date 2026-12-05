#!/bin/bash
# sheet.sh clip.mp4 out.png t1 t2 t3 ...: a row of frames at those seconds, for checking a clip.
in=$1; out=$2; shift 2; args=(); n=0
for t in "$@"; do args+=(-ss "$t" -i "$in"); n=$((n+1)); done
f=""; for i in $(seq 0 $((n-1))); do f+="[$i:v]scale=-2:520[v$i];"; done
for i in $(seq 0 $((n-1))); do f+="[v$i]"; done
ffmpeg -v error -y "${args[@]}" -filter_complex "${f}hstack=inputs=$n" -frames:v 1 "$out"
