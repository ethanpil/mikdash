#!/usr/bin/env python3
"""Prepare the recorded background sounds: public-domain field recordings -> public/assets/audio/*.mp3 + the table
src/audio/recordings-data.js (docs/decisions/sound-recordings.md; sources and licences: docs/ASSETS.md).

    python3 -I tools/bake/sounds.py --src DIR [--fetch] [--out public/assets/audio] [--only wind,crowd]

--src: where the source recordings are kept (outside the repository); --fetch downloads the missing ones from archive.org.
Needs numpy and ffmpeg (with libmp3lame). MP3 at 32 kHz: every browser's decodeAudioData reads it (AAC is missing from
the open-source Chromium builds, Opus from older Safari).

Steps: cut, high-pass (rumble, traffic, hum), a light spectral gate where the recording has a steady hiss, level to the
mixer's references (library.js: steady beds -20 dBFS RMS; one-shots -16 dB K-weighted in their loudest 400 ms), encode.
A loop is made periodic (its tail is cross-faded into its head) and written with MARGIN seconds of itself before and
after: MP3 decoders shift the sound by some milliseconds, and any stretch of exactly `len` seconds of a periodic sound
loops without a seam.
"""
import argparse, json, os, subprocess, sys, time, urllib.parse
import numpy as np

SR = 32000
MARGIN = 0.2
IA = 'https://archive.org/download/'
# key: (archive.org item, file)
SOURCES = {
    'kassel': ('aporee_14837_17301', 'KasselFridericianium2StockKunstpublikum.mp3'),
    'tewkesbury': ('aporee_65095_75187', 'AudienceLeavingOrganRecitalTewkesburyAbbey.mp3'),
    'sardinia': ('aporee_59775_68620', 'MUSEODIFFUSOEXEWindBirdsStereo9624DR60M5XYDayTimeMonteLaNoceSantAntiocoSardegnaITA02.mp3'),
    'aminteo': ('aporee_54277_62057', 'upload20210828115652.mp3'),
    'ramatgan': ('aporee_31475_36165', '03RGShabatBoker.mp3'),
    'scopus': ('aporee_43305_49340', 'EladBirds.wav'),
    'topolo': ('aporee_45588_51770', 'SwallowsbuzzthebelltowerTopolo.ogg'),
    'staremesto': ('aporee_19015_22056', 'LASTOVICKY.MP3'),
    'campfire': ('soundica-fs-729395-campfire-01', '729395__heckfricker__campfire-01.wav'),
    'bigfire': ('Red_Library_Fire', 'R27-25-Large Fire Burning.wav'),
    'stream': ('soundica-fs-550756-water-stream', '550756.mp3'),
    'bleats': ('Red_Library_Animals_Farm', 'R01-05-Sheep Bleating.wav'),
    'herd': ('Red_Library_Animals_Farm', 'R01-29-Herd of Sheep Bleating.wav'),
    'bigherd': ('Red_Library_Animals_Farm', 'R01-43-Large Herd of Sheep and Goats.wav'),
}
# loops: parts = [(source, start s, gain dB)] summed; len s; hp / lp Hz; gate = dB of hiss taken off; ch; kbps
LOOPS = {
    'wind': dict(parts=[('sardinia', 30, 0)], len=24, hp=110, ch=2, kbps=56),
    'crowd-court': dict(parts=[('kassel', 139, 0), ('kassel', 181, 0)], len=30, hp=150, lp=6500, ch=1, kbps=48),
    'crowd-far': dict(parts=[('tewkesbury', 343, 0), ('tewkesbury', 411, 0)], len=25, hp=150, lp=5000, ch=1, kbps=40),
    'insects': dict(parts=[('aminteo', 18, 0)], len=20, hp=1700, ch=2, kbps=48),
    'sparrows': dict(parts=[('ramatgan', 28, 0)], len=24, hp=1100, gate=8, ch=2, kbps=56),
    'fire': dict(parts=[('bigfire', 5, 0), ('campfire', 59, 2)], len=22, hp=170, ch=1, kbps=56),
    'campfire': dict(parts=[('campfire', 74, 0)], len=16, hp=200, gate=4, ch=1, kbps=48),
    'water': dict(parts=[('stream', 334, 0)], len=16, hp=180, ch=1, kbps=48),
}
# one-shots, several takes in one file: takes = [(source, from s, to s)]; sets: which takes belong together
SHOTS = {
    'songbird': dict(takes=[('scopus', 3.1, 7.8), ('scopus', 16.9, 20.0), ('scopus', 27.5, 30.35), ('scopus', 63.0, 65.6), ('scopus', 69.95, 73.7), ('scopus', 80.2, 83.45)],
                     hp=1000, gate=14, kbps=48),
    # single calls of three or four notes: the director plays them in bouts, as the dove does (every ~2.3 s)
    'dove': dict(takes=[('scopus', 47.85, 48.68), ('scopus', 83.85, 84.65), ('scopus', 62.45, 63.2), ('scopus', 81.55, 82.3), ('scopus', 64.8, 65.55)], hp=490, lp=760, steep=3, gate=30, kbps=40),
    'swift': dict(takes=[('topolo', 28.05, 32.8), ('topolo', 40.4, 43.4), ('topolo', 15.4, 19.0), ('staremesto', 13.2, 17.4)], hp=3300, lp=12000, gate=16, kbps=48),
    'sheep': dict(takes=[('bleats', .55, 1.85), ('bleats', 3.1, 4.5), ('bleats', 8.7, 9.85), ('bleats', 12.9, 14.55), ('bigherd', 10.2, 10.85), ('bigherd', 11.88, 12.8), ('herd', 5.35, 6.6), ('herd', 12.05, 13.25)],
                  hp=220, gate=10, kbps=48, sets=dict(lamb=[0, 1, 2, 3, 4, 5], ram=[6, 7])),
}


def path_of(src, key):
    item, name = SOURCES[key]
    return os.path.join(src, f'{item}__{name}')


def fetch(src):
    for k, (item, name) in SOURCES.items():
        p = path_of(src, k)
        if os.path.exists(p): continue
        url = f'{IA}{item}/{urllib.parse.quote(name)}'
        print('fetch', url)
        subprocess.run(['curl', '-sSfL', '--retry', '2', '-A', 'AmbientSoundResearch/1.0 (generic script; low rate)', '-o', p + '.part', url], check=True)
        os.replace(p + '.part', p)
        time.sleep(1)


def load(src, key, ss, dur, ch):
    c = ['ffmpeg', '-v', 'error', '-ss', f'{ss:.3f}', '-t', f'{dur:.3f}', '-i', path_of(src, key), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).T.astype(float)
    assert x.shape[1] >= (dur - 0.1) * SR, f'{key}: {x.shape[1] / SR:.2f} s of {dur}'
    return x if ch == 2 else x.mean(0, keepdims=True)


def band(x, hp, lp=None, steep=1):
    """zero-phase high/low pass in the frequency domain (order-4 Butterworth magnitudes, `steep` times over)"""
    n = x.shape[1] + SR
    f = np.fft.rfftfreq(n, 1 / SR)
    h = 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** 8)
    if lp: h = h / np.sqrt(1 + (f / lp) ** 8)
    return np.fft.irfft(np.fft.rfft(x, n) * h ** steep, n)[:, :x.shape[1]]


def gate(x, db, n=1024):
    """a light spectral gate: each frequency is lowered by up to `db` where it is no louder than its own quiet level"""
    if not db: return x
    hop, w = n // 4, np.sqrt(np.hanning(n + 1)[:n])
    floor = 10 ** (-db / 20)
    out = np.zeros_like(x)
    for c in range(x.shape[0]):
        p = np.pad(x[c], n)
        k = np.arange(0, len(p) - n, hop)
        X = np.fft.rfft(np.stack([p[i:i + n] for i in k]) * w, axis=1)
        a = np.abs(X)
        N = np.percentile(a, 25, axis=0)
        N = np.convolve(np.pad(N, 4, 'edge'), np.ones(9) / 9, 'valid') * 1.7
        s = np.pad(a, ((2, 2), (1, 1)), 'edge')
        s = sum(s[i:i + a.shape[0], j:j + a.shape[1]] for i in range(5) for j in range(3)) / 15
        g = np.clip(1 - (N / (s + 1e-9)) ** 2, floor, 1)
        Y = np.fft.irfft(X * g, n, axis=1) * w
        y = np.zeros(len(p))
        for i, r in zip(k, Y): y[i:i + n] += r
        out[c] = y[n:n + x.shape[1]] / 2
    return out


def kweight(x):
    n = x.shape[1]
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1e-3)
    h = 1 / np.sqrt(1 + (38 / f) ** 4) * np.sqrt((1 + (f / 1050) ** 2 * 1.585) / (1 + (f / 1680) ** 2 * 1.0) * 1.0)
    h = h * np.where(f > 0, 1, 0)
    return np.fft.irfft(np.fft.rfft(x, n) * np.minimum(h, 1.585), n)


def loudest400(x):
    e = (kweight(x) ** 2).mean(0)
    w = min(len(e), int(.4 * SR))
    c = np.cumsum(np.concatenate([[0], e]))
    return 10 * np.log10(((c[w:] - c[:-w]) / w).max() + 1e-12)


def limit(x, ceil=.72):
    """soft knee over 0.5: a fire's sharpest cracks keep their place without setting the level of the rest"""
    a, k = np.abs(x), .5
    return np.where(a > k, np.sign(x) * (k + (ceil - k) * np.tanh((a - k) / (ceil - k))), x)


def make_loop(src, d):
    L, X = int(d['len'] * SR), int(2.5 * SR)
    acc = 0
    for key, ss, db in d['parts']:
        x = load(src, key, ss - .5, d['len'] + 3.5, d['ch'])
        x = gate(band(x, d['hp'], d.get('lp')), d.get('gate', 0))[:, SR // 2:]
        x = x / np.sqrt((x ** 2).mean()) * 10 ** (db / 20)
        t = np.linspace(0, np.pi / 2, X)
        y = x[:, :L].copy()
        y[:, :X] = y[:, :X] * np.sin(t) + x[:, L:L + X] * np.cos(t)  # the tail runs into the head: periodic
        acc = acc + y
    # an even level (slow swings of more than a few dB would be heard coming round): divide by a third of the 3 s swing
    e = (acc ** 2).mean(0)
    w = np.hanning(3 * SR); W = np.fft.rfft(np.pad(w / w.sum(), (0, L - len(w)))) if L > len(w) else 1
    env = np.sqrt(np.maximum(np.roll(np.fft.irfft(np.fft.rfft(e) * W, L), -len(w) // 2), 1e-12))
    acc = acc / (env / env.mean()) ** .5
    acc = limit(acc / np.sqrt((acc ** 2).mean()) * .1)
    acc = np.minimum(1, .1 / np.sqrt((acc ** 2).mean())) * acc
    m = int(MARGIN * SR)
    return np.concatenate([acc[:, -m:], acc, acc[:, :m]], 1), dict(start=MARGIN, len=d['len'])


def make_shots(src, d):
    out, takes, t = [], [], .1
    out.append(np.zeros((1, int(.1 * SR))))
    for key, a, b in d['takes']:
        pre = min(a, 3)
        x = gate(band(load(src, key, a - pre, b - a + pre + 1.5, 1), d['hp'], d.get('lp'), d.get('steep', 1)), d.get('gate', 0))
        x = x[:, int(pre * SR):int((pre + b - a) * SR)]
        fi, fo = int(.03 * SR), int(min(.25, (b - a) * .2) * SR)
        x[:, :fi] *= np.linspace(0, 1, fi); x[:, -fo:] *= np.linspace(1, 0, fo) ** 2
        x = limit(x * 10 ** ((-16 - loudest400(x)) / 20))
        takes.append([round(t, 4), round(x.shape[1] / SR, 4)])
        out += [x, np.zeros((1, int(.2 * SR)))]
        t += x.shape[1] / SR + int(.2 * SR) / SR
    r = dict(takes=takes)
    if d.get('sets'): r['sets'] = d['sets']
    return np.concatenate(out, 1), r


def encode(x, path, kbps):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0',
                    '-joint_stereo', '1', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', path], input=x.T.astype(np.float32).tobytes(), check=True)


def main():
    ap = argparse.ArgumentParser()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument('--src', required=True); ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--out', default=os.path.join(root, 'public/assets/audio')); ap.add_argument('--table', default=os.path.join(root, 'src/audio/recordings-data.js'))
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    if a.fetch: fetch(a.src)
    os.makedirs(a.out, exist_ok=True)
    only = set(filter(None, a.only.split(',')))
    table = {}
    if only and os.path.exists(a.table): table = json.loads(open(a.table).read().split('=', 1)[1].rstrip().rstrip(';'))
    total = 0
    for name, d in [*LOOPS.items(), *SHOTS.items()]:
        p = os.path.join(a.out, f'{name}.mp3')
        if not only or name in only:
            x, info = (make_loop if 'len' in d else make_shots)(a.src, d)
            encode(x, p, d['kbps'])
            table[name] = info
            print(f'{name:12s} {x.shape[1] / SR:5.1f} s  {x.shape[0]} ch  rms {20 * np.log10(np.sqrt((x ** 2).mean())):6.1f}  peak {20 * np.log10(np.abs(x).max()):5.1f}  {os.path.getsize(p) / 1000:6.0f} kB')
        total += os.path.getsize(p)
    order = [k for k in [*LOOPS, *SHOTS] if k in table]
    body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(table[k])}' for k in order)
    with open(a.table, 'w') as f:
        f.write('// Written by tools/bake/sounds.py: the recorded sounds of public/assets/audio/ (seconds). A loop: any `len` seconds from\n'
                '// `start` on repeat without a seam; one-shots: takes [start, duration] in the file, `sets` of takes by kind.\n'
                f'export const RECORDINGS = {{\n{body}\n}};\n')
    print(f'total {total / 1000:.0f} kB')


main()
