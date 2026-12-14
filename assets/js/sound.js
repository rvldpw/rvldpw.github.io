// Optional sound, silent until asked for. Every note is made here in the browser:
// no audio files and nothing borrowed. © 2026 Rivaldi.
let on = false;
try { on = localStorage.getItem('sound') === 'on'; } catch {}
let audio = null, master = null, hiss = null, timer = 0;
let want = { name: 'room', position: () => 0 };

function context() {
  if (audio) return audio;
  audio = new AudioContext();
  master = audio.createGain();
  master.gain.value = .2;
  master.connect(audio.destination);
  hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return audio;
}

const hz = midi => 440 * 2 ** ((midi - 69) / 12);
function tone(midi, at, length, { type = 'square', gain = .3, slide = 0 } = {}) {
  const wave = audio.createOscillator(), level = audio.createGain();
  wave.type = type;
  wave.frequency.setValueAtTime(hz(midi), at);
  if (slide) wave.frequency.exponentialRampToValueAtTime(hz(midi + slide), at + length);
  level.gain.setValueAtTime(gain, at);
  level.gain.exponentialRampToValueAtTime(.001, at + length);
  wave.connect(level).connect(master);
  wave.start(at);
  wave.stop(at + length + .02);
}
function noise(at, length, gain, cut) {
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), level = audio.createGain();
  source.buffer = hiss;
  filter.type = 'highpass';
  filter.frequency.value = cut;
  level.gain.setValueAtTime(gain, at);
  level.gain.exponentialRampToValueAtTime(.001, at + length);
  source.connect(filter).connect(level).connect(master);
  source.start(at);
  source.stop(at + length);
}

// Two loops of 32 steps. The signal's is 8 seconds, the same length as its picture: the hit lands with the glasses.
export const LEAD = [0, 0, 0, 0, 0, 0, 0, 0, 64, 0, 67, 0, 69, 72, 74, 76, 81, 0, 76, 79, 0, 76, 74, 0, 72, 0, 74, 76, 0, 72, 69, 0];
const BASS = [45, 0, 45, 0, 45, 0, 43, 0, 41, 0, 41, 0, 43, 0, 43, 43, 45, 57, 45, 57, 41, 53, 41, 53, 48, 60, 48, 60, 43, 55, 43, 55];
const ARPEGGIO = [57, 60, 64, 67, 71, 67, 64, 60, 53, 57, 60, 64, 69, 64, 60, 57, 48, 55, 60, 64, 67, 64, 60, 55, 55, 59, 62, 67, 71, 67, 62, 59];
console.assert(LEAD.length === 32 && BASS.length === 32 && ARPEGGIO.length === 32, 'the loops must be 32 steps');
const TRACKS = {
  room: {
    step: .32,
    play(i, at) {
      tone(ARPEGGIO[i], at, .6, { type: 'triangle', gain: .13 });
      if (i % 8 === 0) tone(ARPEGGIO[i] - 12, at, 2.4, { type: 'sine', gain: .16 });
    }
  },
  meme: {
    step: .25,
    play(i, at) {
      if (LEAD[i]) tone(LEAD[i], at, .22, { gain: i < 16 ? .1 : .17 });
      if (BASS[i]) tone(BASS[i], at, .2, { type: 'triangle', gain: .45 });
      if (i % 4 === 0) tone(40, at, .16, { type: 'sine', gain: .9, slide: -16 });   // kick
      if (i >= 16 && i % 4 === 2) noise(at, .14, .3, 1200);                         // snare
      if (i % 2) noise(at, .04, .14, 7000);                                         // hat
      if (i === 16) { tone(69, at, .8, { gain: .16 }); tone(76, at, .8, { gain: .12 }); noise(at, .45, .25, 3000); }
    }
  }
};

const EFFECTS = {
  hit: t => { noise(t, .08, .6, 900); tone(67, t, .16, { slide: 12 }); },
  big: t => [72, 76, 79, 84].forEach((n, i) => tone(n, t + i * .09, .2, { gain: .22 })),
  miss: t => { tone(50, t, .14); tone(45, t + .14, .22); },
  eat: t => tone(76, t, .1, { slide: 7, gain: .22 }),
  brick: t => tone(79, t, .06, { gain: .18 }),
  tap: t => tone(55, t, .08, { type: 'triangle', gain: .5 }),
  over: t => [64, 60, 55].forEach((n, i) => tone(n, t + i * .16, .26, { gain: .22 }))
};
export function fx(name) {
  if (on && audio) EFFECTS[name](audio.currentTime + .01);
}

function restart() {
  clearInterval(timer);
  if (!on || !audio || !want.name) return;
  const track = TRACKS[want.name];
  let step = Math.round(want.position() / track.step), next = audio.currentTime + .06;
  timer = setInterval(() => {                           // book the notes a little ahead of time
    while (next < audio.currentTime + .2) { track.play(step++ % 32, next); next += track.step; }
  }, 50);
}
export const soundOn = () => on;
// Which loop belongs to what is on screen, or null for effects only
export function music(name, position = () => 0) {
  want = { name, position };
  restart();
}

const label = () => { for (const b of document.querySelectorAll('[data-sound]')) b.textContent = `Sound: ${on ? 'on' : 'off'}${matchMedia('(pointer: coarse)').matches ? '' : b.dataset.sound}`; };
function toggle() {
  on = !on;
  try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {}
  if (on) context().resume();
  label();
  restart();
}
for (const b of document.querySelectorAll('[data-sound]')) b.addEventListener('click', toggle);
addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input, textarea, select')) toggle();
});
// Left on last time: a browser only lets sound start after a tap or a key
if (on) for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { context().resume(); restart(); }, { once: true });
document.addEventListener('visibilitychange', () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });
label();
