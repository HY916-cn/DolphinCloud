# Finds the moments a clip shows a page still loading (its content area empty) and writes them to the clip's JSON as
# "blank": [[from, to], ...] in seconds, for the teaser to skip. Usage: python3 capture/blanks.py public/clips/<name>.mp4 …
import json, subprocess, sys
import numpy as np
for path in sys.argv[1:]:
    meta_path = path[:-4] + '.json'
    meta = json.load(open(meta_path))
    w = 96; h = round(w * meta['height'] / meta['width'] / 2) * 2
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={w}:{h},format=gray', '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(float)
    # The content area: right of a sidebar, below a heading; empty when nearly one colour.
    x0 = int(w * (0.2 if meta['width'] >= 1000 else 0.04))
    area = frames[:, int(h * 0.18):int(h * 0.9), x0:]
    empty = area.std(axis=(1, 2)) < 3
    spans, start = [], None
    for i, e in enumerate(list(empty) + [False]):
        if e and start is None: start = i
        if not e and start is not None:
            if i - start >= 2: spans.append([round(start / 60, 3), round(i / 60, 3)])
            start = None
    meta['blank'] = spans
    json.dump(meta, open(meta_path, 'w'), indent=1)
    print(meta['name'], spans)
