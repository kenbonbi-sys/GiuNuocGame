"""Cuts the masters in audio-src/ into what the game plays. The music is slow and free, so it is not joined on a beat
but in a breath: at two quiet moments that sound alike, with a long crossfade. The low end is held down to the same
share in every piece, the loudness is evened, and small mp3 files with their loop points go to src/audio/rec/.
    python tools/loop.py [name ...]"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
SR = 48000
# how much of the sound may lie below 150 Hz, dB under the whole
LOW = -11
# name: loudness, shortest and longest loop (none: played once), last usable second
WANT = {'mo': (-19, 55, 84, 90), 'ngay': (-20.5, 70, 100, 110), 'dem': (-19, 70, 100, 110), 'trum': (-17.5, 62, 92, 100), 'thang': (-18, 42, 64, 70),
        'dinh': (-16, 0, 0, 41), 'thua': (-20, 0, 0, 28)}
def ff(*a, data=None): return subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], input=data, capture_output=True, check=True).stdout
def load(p): return np.frombuffer(ff('-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'), np.float32).reshape(-1, 2).copy()
def lufs(x):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(), capture_output=True).stderr.decode('utf8', 'replace')
    return float([l.split()[1] for l in r.splitlines() if l.strip().startswith('I:')][-1])
def share(x):
    P = (np.abs(np.fft.rfft(x.mean(1))) ** 2); f = np.fft.rfftfreq(len(x), 1 / SR); return 10 * np.log10(P[f < 150].sum() / P.sum() + 1e-9)
def level_out(x):
    """lifts the quiet phrases toward the loud ones, slowly, so that they are still heard over a fight"""
    y = ff('-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'acompressor=threshold=-34dB:ratio=2.4:attack=60:release=900:knee=8', '-f', 'f32le', '-', data=x.astype(np.float32).tobytes())
    return np.frombuffer(y, np.float32).reshape(-1, 2).astype(np.float64)
def lighten(x):
    """turns the low end down, below 130 Hz fully and from 300 Hz up not at all, until its share is right"""
    f = np.fft.rfftfreq(len(x), 1 / SR); u = np.clip((np.log(np.maximum(f, 1)) - np.log(130)) / (np.log(300) - np.log(130)), 0, 1); u = u * u * (3 - 2 * u)
    F = np.fft.rfft(x, axis=0); F[f < 38] = 0; P = (np.abs(F) ** 2).sum(1); g = 0
    for g in np.arange(0, -20.1, -.5):
        G = 10 ** (g * (1 - u) / 20); Q = P * G * G
        if 10 * np.log10(Q[f < 150].sum() / Q.sum() + 1e-9) <= LOW: break
    return np.fft.irfft(F * G[:, None], len(x), axis=0), float(g)
def make(n):
    level, lo, hi, last = WANT[n]
    x = load(f'audio-src/{n}.mp3')[:int(last * SR)]; was = share(x); x, cut = lighten(x); x = level_out(x * 10 ** ((-18 - lufs(x)) / 20)); info = {'low': [round(was, 1), round(share(x), 1)], 'cut': cut}
    if lo:
        m, H, N = x.mean(1), 2400, 8192                                      # 50 ms steps
        k = (len(m) - N) // H; F = np.abs(np.fft.rfft(np.stack([m[i * H:i * H + N] for i in range(k)]) * np.hanning(N), axis=1))
        edge = np.unique(np.geomspace(8, 1400, 48).astype(int)); B = np.log1p(np.stack([F[:, a:b].mean(1) for a, b in zip(edge, edge[1:])], 1) * 20)
        e = np.convolve(np.log(F.sum(1) + 1), np.ones(10) / 10, 'same'); e = (e - e.mean()) / e.std(); B = B - B.mean(0); W = 50
        E = np.lib.stride_tricks.sliding_window_view(B, 2 * W, axis=0).reshape(k - 2 * W + 1, -1); E = E / (np.linalg.norm(E, axis=1, keepdims=True) + 1e-9); z = e[W:W + len(E)]
        best = (-9, 0, 0, 0)
        for g in range(lo * 20, min(hi * 20, len(E) - 1), 2):
            q = np.einsum('ij,ij->i', E[:-g], E[g:]); v = q - .13 * (z[:-g] + z[g:]); v[26 * 20:] = -9; i = int(np.argmax(v))
            if v[i] > best[0]: best = (float(v[i]), i + W, i + W + g, float(q[i]))
        _, a, b, s = best; a *= H; b *= H; X = min(int(2.2 * SR), a); u = np.linspace(0, 1, X)[:, None]
        x = x[:b].copy(); x[b - X:b] = x[b - X:b] * np.cos(u * np.pi / 2) + x[a - X:a] * np.sin(u * np.pi / 2)
        info.update(a=round(a / SR, 4), b=round(b / SR, 4), alike=round(s, 2)); x = np.concatenate([x, x[a:a + 4800]])
    x *= 10 ** ((level - lufs(x)) / 20); peak = np.abs(x).max()
    if peak > .9: x = np.where(np.abs(x) > .7, np.sign(x) * (.7 + .22 * np.tanh((np.abs(x) - .7) / .22)), x)
    ff('-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '6', '-ar', '44100', f'src/audio/rec/{n}.mp3', data=x.astype(np.float32).tobytes())
    return n, {'sec': round(len(x) / SR, 1), 'peak': round(float(peak), 2), **info}
if __name__ == '__main__':
    names = sys.argv[1:] or list(WANT)
    with ThreadPoolExecutor(4) as ex: r = dict(ex.map(make, names))
    for k, v in r.items(): print(k, v)
    p = 'src/audio/rec/loops.json'; old = json.load(open(p)) if os.path.exists(p) else {}
    old.update({k: [v['a'], v['b']] if 'a' in v else None for k, v in r.items()}); json.dump(old, open(p, 'w'))
