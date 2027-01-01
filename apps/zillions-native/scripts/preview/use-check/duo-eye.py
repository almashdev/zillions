# Takes the picture of the iPhone Duo screen in use each time the running test has written what it shows, and folds or opens the
# phone when the test asks for it with a .pose file (use.mjs).
#   python3 duo-eye.py <duoctl> <udid> <folder> <name of the test>
import pathlib, subprocess, sys, time
duo, udid, out, name = sys.argv[1:]
seen = {p: p.stat().st_mtime for p in pathlib.Path(out).glob(f"{name}-*.txt")}
while True:
    for p in pathlib.Path(out).glob(f"{name}-*.pose"):
        done = p.with_name(p.name + ".done")
        if done.exists(): continue
        for _ in range(2):   # a busy Mac can hang on one fold
            try: ok = subprocess.run(["python3", duo, "-d", udid, p.read_text()], timeout=60).returncode == 0
            except subprocess.TimeoutExpired: ok = False
            if ok: break
        half = p.with_name(p.name + ".half"); half.write_text("ok" if ok else "failed"); half.rename(done)   # never seen half written
    for p in pathlib.Path(out).glob(f"{name}-*.txt"):
        if seen.get(p) != p.stat().st_mtime:
            seen[p] = p.stat().st_mtime
            try: subprocess.run(["python3", duo, "-d", udid, "screenshot", str(p.with_name(p.stem + "-seen.png"))], timeout=30)
            except subprocess.TimeoutExpired: print(f"no picture of {p.stem}: the Mac was busy")
    time.sleep(0.5)
