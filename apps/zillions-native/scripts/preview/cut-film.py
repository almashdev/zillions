#!/usr/bin/env python3
# A film of films.mjs without the waiting of a busy Mac: every movement stays, a still picture stays at most HOLD seconds.
# A blinking caret and a turning spinner count as still. Needs ffmpeg and numpy.
#   python3 cut-film.py in.mov out.mp4 [hold seconds, 1.7] [speed, 1]
import subprocess, sys
import numpy as np

src, out = sys.argv[1:3]
hold, speed = float((sys.argv[3:] or ["1.7"])[0]), float((sys.argv[4:] or ["1"])[0])
W, H, FPS, CLOCK = 300, 652, 10, 45
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vf", f"fps={FPS},scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
pics = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.int16)[:, CLOCK:]
moves = [True, *(int((abs(b - a) > 28).sum()) > 40 for a, b in zip(pics, pics[1:]))]   # a caret changes 16 points, a spinner 28, one typed letter more
keep, last = [], 0
for i, m in enumerate(moves):
    last = i if m else last
    keep.append(i - last <= hold * FPS or any(moves[i:i + 4]))
parts, start = [], None
for i, k in enumerate([*keep, False]):
    if k and start is None: start = i
    if not k and start is not None: parts.append((start / FPS, i / FPS)); start = None
when = "+".join(f"between(t,{a},{b - 0.001})" for a, b in parts)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"fps=30,select='{when}',setpts=N/30/TB/{speed},fps=30,scale=720:-2,format=yuv420p", "-an", "-c:v", "libx264", "-crf", "23", "-movflags", "+faststart", out], check=True)
print(f"{src}: {len(pics) / FPS:.0f} s to {sum(b - a for a, b in parts) / speed:.0f} s")
