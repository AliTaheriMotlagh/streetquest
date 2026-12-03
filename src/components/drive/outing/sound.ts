// The sound of an outing (sea3d.ts drives it from each game's `sound()`): wind that rises with speed and height,
// an engine (outboard, jet ski, buggy) whose pitch follows the throttle, and water lapping/hissing. Synthesised on
// the game's own audio graph (sfx.ts `audioOut`: the ambience and vehicles sliders, muted with everything else).
import { audioOut } from "../../game/sfx";

export type OutingSound = { set(v: { wind: number; engine: number; pitch: number; water: number }): void; stop(): void };

const noiseBuffer = (ctx: AudioContext, brown: boolean) => {
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
  }
  return buf;
};

export function outingSound(engine: boolean): OutingSound | null {
  const amb = audioOut("ambience"), veh = engine ? audioOut("vehicles") : null;
  if (!amb) return null;
  const ctx = amb.ctx, now = ctx.currentTime;
  const loop = (buf: AudioBuffer) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(now);
    return s;
  };
  // Wind: brown noise through a band that opens up with speed.
  const windSrc = loop(noiseBuffer(ctx, true)), windF = ctx.createBiquadFilter(), windG = ctx.createGain();
  windF.type = "bandpass";
  windF.Q.value = 0.7;
  windF.frequency.value = 400;
  windG.gain.value = 0;
  windSrc.connect(windF).connect(windG).connect(amb.out);
  // Water: white noise, low-passed, swelling slowly (waves on a hull).
  const waterSrc = loop(noiseBuffer(ctx, false)), waterF = ctx.createBiquadFilter(), waterG = ctx.createGain(), lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  waterF.type = "lowpass";
  waterF.frequency.value = 900;
  waterG.gain.value = 0;
  lfo.frequency.value = 0.35;
  lfoG.gain.value = 0;
  lfo.connect(lfoG).connect(waterG.gain);
  lfo.start(now);
  waterSrc.connect(waterF).connect(waterG).connect(amb.out);
  // Engine: two detuned saws an octave apart through a low-pass, a little rough.
  let eng: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
  if (veh) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = "sawtooth";
    o2.type = "square";
    o1.frequency.value = 60;
    o2.frequency.value = 30;
    o2.detune.value = 9;
    f.type = "lowpass";
    f.frequency.value = 500;
    g.gain.value = 0;
    o1.connect(f);
    o2.connect(f);
    f.connect(g).connect(veh.out);
    o1.start(now);
    o2.start(now);
    eng = { o1, o2, f, g };
  }
  let stopped = false;
  return {
    set({ wind, engine: e, pitch, water }) {
      if (stopped) return;
      const t = ctx.currentTime, k = 0.12;
      windG.gain.setTargetAtTime(0.02 + wind * 0.32, t, k);
      windF.frequency.setTargetAtTime(300 + wind * 1500, t, k);
      waterG.gain.setTargetAtTime(water * 0.16, t, k);
      lfoG.gain.setTargetAtTime(water * 0.06, t, k);
      if (eng) {
        eng.g.gain.setTargetAtTime(e * 0.07, t, 0.08);
        const hz = 42 + pitch * 120;
        eng.o1.frequency.setTargetAtTime(hz, t, 0.06);
        eng.o2.frequency.setTargetAtTime(hz / 2, t, 0.06);
        eng.f.frequency.setTargetAtTime(300 + pitch * 1600, t, 0.08);
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      for (const g of [windG, waterG, eng?.g]) g?.gain.setTargetAtTime(0, t, 0.08);
      setTimeout(() => {
        for (const n of [windSrc, waterSrc, lfo, eng?.o1, eng?.o2]) {
          try {
            n?.stop();
            n?.disconnect();
          } catch {
            /* already gone */
          }
        }
        for (const n of [windF, windG, waterF, waterG, lfoG, eng?.f, eng?.g]) n?.disconnect();
      }, 400);
    },
  };
}
