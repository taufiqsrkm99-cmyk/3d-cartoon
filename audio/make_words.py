#!/usr/bin/env python3
"""Regenerate words.json from the real Bram VO SRT, aligned to script words."""
import json, re, difflib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
srt = (ROOT / "voice/vo-bram.srt").read_text()
script = (ROOT / "../SCRIPT.md").read_text()

# clean script words (section A)
sec = script.split("## A. Naskah bersih (final)")[1].split("## B.")[0]
words = sec.split()
print("script words:", len(words))

def ts(x):
    h, m, s = x.replace(",", ".").split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)

segs = []
for block in re.split(r"\n\s*\n", srt.strip()):
    lines = block.strip().splitlines()
    if len(lines) < 3:
        continue
    a, b = lines[1].split(" --> ")
    text = " ".join(lines[2:])
    text = re.sub(r"\(Disalin oleh TurboScribe[^)]*\)\s*", "", text)
    segs.append((ts(a), ts(b), text))

# SRT tokens with interpolated times
srt_tokens = []  # (norm, start, end)
for a, b, text in segs:
    toks = text.split()
    if not toks:
        continue
    step = (b - a) / len(toks)
    for i, tok in enumerate(toks):
        srt_tokens.append((tok, a + i * step, a + (i + 1) * step))

def norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())

script_norm = [norm(w) for w in words]
srt_norm = [norm(t[0]) for t in srt_tokens]
# expand numeric SRT tokens to word counts they represent in script
expand = {"12": 2, "1159": 4, "500000": 2, "199000": 3, "rp": 0}
srt_expanded = []  # indices into srt_tokens, repeated per script-word count
for i, n in enumerate(srt_norm):
    srt_expanded.extend([i] * expand.get(n, 1))
srt_exp_norm = [srt_norm[i] for i in srt_expanded]

sm = difflib.SequenceMatcher(a=script_norm, b=srt_exp_norm, autojunk=False)
times = [None] * len(words)
matched = 0
for tag, i1, i2, j1, j2 in sm.get_opcodes():
    if tag == "equal":
        for k in range(i2 - i1):
            tok = srt_tokens[srt_expanded[j1 + k]]
            times[i1 + k] = (tok[1], tok[2])
            matched += 1
print(f"matched {matched}/{len(words)}")

# interpolate gaps
known = [i for i, t in enumerate(times) if t]
for i in range(len(words)):
    if times[i]:
        continue
    prev = max([k for k in known if k < i], default=None)
    nxt = min([k for k in known if k > i], default=None)
    if prev is not None and nxt is not None:
        t0, t1 = times[prev][1], times[nxt][0]
        n = nxt - prev - 1
        j = i - prev
        s = t0 + (t1 - t0) * (j - 1) / n if n else t0
        e = t0 + (t1 - t0) * j / n if n else t1
        times[i] = (s, max(e, s + 0.05))
    elif prev is not None:
        times[i] = (times[prev][1], times[prev][1] + 0.3)
    else:
        times[i] = (max(0.0, times[nxt][0] - 0.3), times[nxt][0])

out = [{"w": w, "s": round(s, 3), "e": round(e, 3)} for w, (s, e) in zip(words, times)]
# monotonic sanity
for i in range(1, len(out)):
    if out[i]["s"] < out[i - 1]["s"]:
        out[i]["s"] = out[i - 1]["s"]
    if out[i]["e"] <= out[i]["s"]:
        out[i]["e"] = out[i]["s"] + 0.05
(ROOT / "src/videos/kalap/words.json").write_text(json.dumps(out, ensure_ascii=False))
print("first:", out[0], "last:", out[-1])
for probe in ["Jam", "Hitung", "Untungnya,", "Tunggu.", "Pernah", "Paginya,", "Yang"]:
    hits = [(o["w"], o["s"]) for o in out if o["w"] == probe]
    print(probe, hits)
