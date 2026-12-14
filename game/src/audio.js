// Ashen Banner — all sound is synthesized with WebAudio; there are no audio files.
// The context is created lazily on the first user gesture so browsers never block it.

let ctx = null;
let master = null;
let muted = false;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return true;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export function isMuted() { return muted; }

// A pitched blip with an exponential decay — the workhorse for UI and jingles.
function tone(freq, dur, { type = 'sine', vol = 0.25, slide = 0, delay = 0 } = {}) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// Filtered noise burst — hits, whooshes, splashes.
function noise(dur, { vol = 0.3, from = 3000, to = 400, delay = 0, type = 'lowpass' } = {}) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  unlock() { ensure(); },
  select() { tone(660, 0.09, { type: 'triangle', vol: 0.18 }); tone(990, 0.07, { type: 'triangle', vol: 0.1, delay: 0.04 }); },
  cancel() { tone(420, 0.1, { type: 'triangle', vol: 0.14, slide: -160 }); },
  step() { noise(0.06, { vol: 0.1, from: 900, to: 300 }); },
  sword() { noise(0.16, { vol: 0.32, from: 5200, to: 700, type: 'bandpass' }); tone(190, 0.12, { type: 'square', vol: 0.1, slide: -90 }); },
  spear() { noise(0.13, { vol: 0.26, from: 4200, to: 900, type: 'bandpass' }); },
  bow() { tone(880, 0.16, { type: 'sawtooth', vol: 0.06, slide: -520 }); noise(0.1, { vol: 0.12, from: 2600, to: 900 }); },
  fire() { noise(0.42, { vol: 0.3, from: 500, to: 2400 }); tone(120, 0.35, { type: 'sawtooth', vol: 0.08, slide: 160 }); },
  spit() { tone(520, 0.18, { type: 'sine', vol: 0.16, slide: -340 }); },
  claw() { noise(0.14, { vol: 0.28, from: 3600, to: 600, type: 'bandpass' }); noise(0.12, { vol: 0.2, from: 3000, to: 500, type: 'bandpass', delay: 0.07 }); },
  club() { tone(90, 0.22, { type: 'sine', vol: 0.4, slide: -40 }); noise(0.18, { vol: 0.25, from: 800, to: 200 }); },
  mace() { tone(240, 0.14, { type: 'square', vol: 0.12, slide: -110 }); noise(0.12, { vol: 0.2, from: 1800, to: 400 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.28, { type: 'sine', vol: 0.16, delay: i * 0.09 })); },
  death() { tone(220, 0.45, { type: 'triangle', vol: 0.24, slide: -150 }); noise(0.3, { vol: 0.16, from: 1200, to: 150 }); },
  phasePlayer() { tone(392, 0.16, { type: 'triangle', vol: 0.2 }); tone(587, 0.22, { type: 'triangle', vol: 0.2, delay: 0.12 }); },
  phaseEnemy() { tone(311, 0.18, { type: 'triangle', vol: 0.2 }); tone(233, 0.26, { type: 'triangle', vol: 0.2, delay: 0.13 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.22, delay: i * 0.16 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, { type: 'triangle', vol: 0.2, delay: i * 0.2 })); },
};
