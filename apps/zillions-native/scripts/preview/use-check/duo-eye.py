# Takes the picture of the iPhone Duo screen in use each time the running test has written what it shows (use.mjs).
#   python3 duo-eye.py <duoctl> <udid> <folder> <name of the test>
import pathlib, subprocess, sys, time
duo, udid, out, name = sys.argv[1:]
seen = {p: p.stat().st_mtime for p in pathlib.Path(out).glob(f"{name}-*.txt")}
while True:
    for p in pathlib.Path(out).glob(f"{name}-*.txt"):
        if seen.get(p) != p.stat().st_mtime:
            seen[p] = p.stat().st_mtime
            try: subprocess.run(["python3", duo, "-d", udid, "screenshot", str(p.with_name(p.stem + "-seen.png"))], timeout=30)
            except subprocess.TimeoutExpired: print(f"no picture of {p.stem}: the Mac was busy")
    time.sleep(0.5)
