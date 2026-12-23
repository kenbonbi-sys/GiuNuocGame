"""Sets the reading of Nam quốc sơn hà to its music: cuts the take into its eight lines, slows it, puts a breath between
them and the ring of a courtyard around them, and lets one great gong fall as the last word ends.
Writes voice.mp3, tho.mp3 (the music under it) and poem.json.      python tools/poem.py"""
import json, subprocess
import numpy as np
import loop
# the take is read a little fast; PACE is what the ear asked for on top of that, and tools/loop.py has the same for the music
PACE = .85
SR, SLOW, START = 44100, .92 * PACE, 2.4 / PACE
PRE = .13  # kept before each line, or a soft first consonant such as nh is lost
def ff(*a, data=None): return subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], input=data, capture_output=True, check=True).stdout
al = json.load(open('audio-src/nam-quoc-son-ha.json')); text = ''.join(al['characters']); lines = []; i = 0
for l in text.split('\n'):
    k = l.rfind(']') + 1; b = l[k:].strip()
    if b and b != '...': j = i + l.index(b, k); lines.append((al['character_start_times_seconds'][j] / SLOW, al['character_end_times_seconds'][i + len(l) - 1] / SLOW))
    i += len(l) + 1
assert len(lines) == 8
v = np.frombuffer(ff('-i', 'audio-src/nam-quoc-son-ha.mp3', '-af', f'rubberband=tempo={SLOW}:formant=preserved:pitchq=quality', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'), np.float32)
gap, mid = .6 / PACE, 1.5 / PACE
hit = START + sum(b - a for a, b in lines) + gap * 6 + mid + .15
print('the gong falls at %.2f s' % hit)
out = np.zeros(int((hit + 5) * SR), np.float32); t = START; at = []
for n, (a, b) in enumerate(lines):
    p, q = int((a - PRE) * SR), int(min(b + .22, lines[n + 1][0] - PRE - .01 if n < 7 else 99) * SR); c = v[max(p, 0):q].copy(); f = 300
    c[:f] *= np.linspace(0, 1, f); c[-2200:] *= np.linspace(1, 0, 2200); o = int((t - PRE) * SR); out[o:o + len(c)] += c
    at.append([round(t, 2), round(t + b - a, 2)]); t += b - a + (mid if n == 3 else gap)
ff('-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'highpass=f=70,bass=g=3:f=160,treble=g=1.5:f=5200,acompressor=threshold=-22dB:ratio=3:attack=6:release=140:makeup=2,aecho=0.85:0.75:53|97|171|283:0.16|0.12|0.08|0.05,loudnorm=I=-15:TP=-1.5:LRA=7',
   '-c:a', 'libmp3lame', '-q:a', '5', '-ar', '44100', 'src/audio/rec/voice.mp3', data=out.tobytes())
# the music: the quiet piece, thinning out toward the end, and the first stroke of the ceremony on top
R = loop.SR; n = int((hit + 8) * R); bed = loop.lighten(loop.load('audio-src/tho.mp3'))[0]; bed = bed * 10 ** ((-25 - loop.lufs(bed)) / 20)
bed = np.concatenate([bed, np.zeros((max(0, n - len(bed)), 2))])[:n]; tail = np.clip((hit + 1.5 - np.arange(n) / R) / 3, 0, 1)[:, None]; bed *= tail * tail * (3 - 2 * tail)
gong = loop.lighten(loop.load('audio-src/dinh.mp3')[:int(8 * R)])[0]; m = np.abs(gong).max(1); first = max(0, int(np.argmax(m > .25 * m.max())) - int(.02 * R)); gong = gong[first:]
gong = gong / np.abs(gong).max() * .62 * np.clip((len(gong) - np.arange(len(gong))) / (3 * R), 0, 1)[:, None]; o = int(hit * R); k = min(len(gong), n - o); bed[o:o + k] += gong[:k]
# first light has its own soft stroke, and before the drum of the day's end everything holds its breath
soft = min(len(gong), n); bed[int(.7 * R):int(.7 * R) + soft][:n] += gong[:len(bed[int(.7 * R):int(.7 * R) + soft])] * .34
drum = (at[3][1] + at[4][0]) / 2 - .35; T = np.arange(n) / R; hush = np.interp(T, [drum - .95, drum - .55, drum - .02, drum + .05], [1, .06, .06, 1])[:, None]; bed *= hush
f = int(.6 * R); bed[:f] *= np.linspace(0, 1, f)[:, None]
ff('-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '6', '-ar', '44100', 'src/audio/rec/tho.mp3', data=bed.astype(np.float32).tobytes())
json.dump({'hit': round(hit, 2), 'lines': at}, open('src/audio/rec/poem.json', 'w')); print(at)
