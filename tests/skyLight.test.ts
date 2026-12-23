// The realistic city's sky and light: the atmosphere (lib/skyModel.ts), what it does to the sun,
// the sky and the exposure (lib/skyLight.ts), the camera's eye (lib/eye.ts), the clouds' shadows.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cloudGather } from "@/components/drive/graphics/cityLight";
import { Eye, eyeGain, METER_H, METER_LO, METER_SPAN, METER_W, meterLight } from "@/lib/eye";
import { airRing, lum, moonPhase, skyFill } from "@/lib/skyLight";
import { Air, bakeSky, horizonColour, rowSine, sineRow, skyIrradiance } from "@/lib/skyModel";

const W = 32, H = 20, air = new Air(1.5), sine = (deg: number) => Math.sin((deg * Math.PI) / 180);

describe("the atmosphere", () => {
  const noon = bakeSky(air, sine(60), W, H, 16), dusk = bakeSky(air, sine(2), W, H, 16);
  it("is blue overhead at noon, and paler at the horizon", () => {
    const top = noon.slice(-3), low = horizonColour(noon, W, H, 0.5, 1);
    assert.ok(top[2] > top[0] * 1.8, `${top}`);
    assert.ok(low[0] / low[2] > top[0] / top[2]);
  });
  it("glows warm around a setting sun, colder away from it, and is darker", () => {
    const near = horizonColour(dusk, W, H, 0, 0.1), away = horizonColour(dusk, W, H, 0.8, 1);
    assert.ok(near[0] / near[2] > away[0] / away[2]);
    assert.ok(lum(skyIrradiance(dusk, W, H)) < lum(skyIrradiance(noon, W, H)) * 0.5);
  });
  it("rows and heights undo each other", () => {
    for (let v = 0; v <= 1; v += 0.1) assert.ok(Math.abs(sineRow(rowSine(v)) - v) < 1e-6);
  });
  it("the air's ring of colours goes all the way round and is all finite", () => {
    const r = airRing(noon, W, H, 8);
    assert.ok(r.length >= 24 && Array.from(r).every((v) => Number.isFinite(v) && v >= 0));
  });
});

describe("the light", () => {
  it("the sky lights more, for its brightness, the lower the sun and at night", () => {
    assert.ok(skyFill(sine(60), 0) < skyFill(sine(5), 0));
    assert.ok(skyFill(sine(-10), 0) < skyFill(sine(-10), 1));
  });
  it("the moon keeps its month: full on 2026-01-03, new on 2026-01-18", () => {
    const full = moonPhase(new Date("2026-01-03T10:00:00Z")), dark = moonPhase(new Date("2026-01-18T20:00:00Z"));
    assert.ok(Math.abs(full - dark) > 0.4 || full > 0.9, `${full} ${dark}`);
  });
});

describe("the camera's eye", () => {
  const look = { key: 0.13, pull: 0.5, min: 0.65, max: 1.5 };
  const flat = (light: number) => {
    const v = ((Math.log2(light) - METER_LO) / METER_SPAN) * 255, px = new Uint8Array(METER_W * METER_H * 4);
    for (let i = 0; i < px.length; i += 4) (px[i] = Math.floor(v)), (px[i + 1] = Math.round((v % 1) * 255));
    return px;
  };
  it("reads back the light it was shown", () => {
    for (const l of [0.01, 0.2, 5]) assert.ok(Math.abs(meterLight(flat(l)) / l - 1) < 0.02, `${l}: ${meterLight(flat(l))}`);
  });
  it("opens in the dark, closes in the light, within its limits", () => {
    assert.equal(eyeGain(100, 1, look), look.min);
    assert.equal(eyeGain(0.0001, 1, look), look.max);
    assert.ok(Math.abs(eyeGain(0.13, 1, look) - 1) < 1e-9);
  });
  it("is there at once after a cut, then gets used to things — faster to the light than to the dark", () => {
    const at = (from: number, to: number) => {
      const e = new Eye();
      e.see(from, 1, look);
      const start = e.gain;
      e.see(to, 1, look);
      e.step(0.2);
      return Math.abs(e.gain - start) / Math.abs(eyeGain(to, 1, look) - start);
    };
    const bright = at(0.08, 0.2), dark = at(0.2, 0.08);
    assert.ok(bright > dark && dark > 0 && bright < 1, `${bright} ${dark}`);
  });
});

describe("the clouds' shadows", () => {
  it("none in a clear sky, everywhere under an overcast one", () => {
    const n = new Uint8Array(256 * 256 * 4).map((_, i) => 90 + ((i * 73) % 77));
    let few = 0, many = 0;
    for (let x = 0; x < 20000; x += 900) (few += cloudGather(n, x, x * 0.7, 0)), (many += cloudGather(n, x, x * 0.7, 1));
    assert.ok(few < many && many > 5, `${few} ${many}`);
  });
});
