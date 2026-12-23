"use client";
// The garage: pick what you drive (or fly) and its paint, how the city looks (style,
// picture quality, time of day, weather), and which names its streets and shops show.
import { useEffect, useState } from "react";
import { fmtNum, msg, t } from "@/lib/i18n";
import { GARAGE_KEYS, PAINTS, unlocked, VEHICLES, type VehicleKey } from "@/lib/vehicles";
import { PARTY_GAMES, type PartyGame } from "@/lib/party";
import { Button } from "@/components/Button";
import type { TimePick, Weather } from "@/lib/daylight";
import type { Fx, QualityPick, Tier } from "./graphics/quality";
import type { Cut } from "@/lib/perf/features";
import { saverPick, setSaverPick, watchBattery } from "./graphics/caps";
import { lowBattery } from "@/lib/perf/pace";
import type { Style } from "./tileMesh";
import type { NameMode } from "./vectorTile";
import { canFullscreen, isFullscreen, onFullscreenChange, setFullscreen } from "./fullscreen";
import { askTilt, type SteerMode } from "./DrivePad";
import { Icon, type IconName } from "./icons";
import { saveTouchPrefs, useTouchPrefs } from "./touchPrefs";
import { MixSliders } from "../game/MixSliders";

const CTL: { key: SteerMode; icon: IconName; label: string }[] = [
  { key: "wheel", icon: "wheel", label: msg("Wheel") },
  { key: "buttons", icon: "pad", label: msg("Buttons") },
  { key: "tilt", icon: "tilt", label: msg("Tilt") },
];

const NAMES: { key: NameMode; label: string }[] = [
  { key: "mine", label: msg("My language") },
  { key: "local", label: msg("As on the street") },
  { key: "both", label: msg("Both") },
];

const QUALITY: { key: QualityPick; label: string }[] = [
  { key: "auto", label: msg("Auto") },
  { key: "ultra", label: msg("Ultra") },
  { key: "high", label: msg("High") },
  { key: "medium", label: msg("Medium") },
  { key: "low", label: msg("Low") },
];
const FX_LABEL: Record<Fx | Cut, string> = {
  crowds: msg("busy streets"), streetKit: msg("street furniture"), trailers: msg("cinema trailers"), voices: msg("natural voices"), signs: msg("some shop signs"),
  shadows: msg("shadows"), reflections: msg("reflections"), ao: msg("contact shadows"), film: msg("film look"), haze: msg("haze"), bloom: msg("glow"),
  clouds: msg("drifting clouds"), paint: msg("glossy paint"), lights: msg("night lights"), surfaces: msg("road and wall detail"), wind: msg("swaying trees"), smoothEdges: msg("smooth edges"),
};
const TIER_LABEL: Record<Tier, string> = { ultra: msg("Ultra"), high: msg("High"), medium: msg("Medium"), low: msg("Low") };

const TIMES: { key: TimePick; icon: IconName; label: string }[] = [
  { key: "day", icon: "sun", label: msg("Day") },
  { key: "live", icon: "clock", label: msg("Real time") },
  { key: "sunset", icon: "sunset", label: msg("Sunset") },
  { key: "night", icon: "moon", label: msg("Night") },
];

const WEATHERS: { key: Weather; icon: IconName; label: string }[] = [
  { key: "clear", icon: "sun", label: msg("Clear sky") },
  { key: "cloudy", icon: "cloud", label: msg("Cloudy") },
  { key: "rain", icon: "rain", label: msg("Rain") },
];

type Props = {
  level: number;
  vehicle: VehicleKey;
  paint: string;
  style: Style;
  names: NameMode;
  /** Picture quality, and the tier "auto" chose for this device. */
  quality: QualityPick;
  autoTier: Tier;
  timeOfDay: TimePick;
  weather: Weather;
  fps: number;
  /** A ground-only round is running: flyers are parked until it ends. */
  locked: PartyGame | null;
  /** How you steer on a touch screen (null: no touch controls here). */
  ctl: SteerMode | null;
  onVehicle: (k: VehicleKey) => void;
  onPaint: (c: string) => void;
  onStyle: (s: Style) => void;
  onNames: (n: NameMode) => void;
  onQuality: (q: QualityPick) => void;
  onTime: (t: TimePick) => void;
  onWeather: (w: Weather) => void;
  onCtl: (m: SteerMode) => void;
  onClose: () => void;
  /** Inside the drive menu: no window of its own. */
  embedded?: boolean;
  /** Effects off on this device right now (graphics/quality.ts offEffects). */
  offFx?: (Fx | Cut)[];
  /** The pause menu splits this in two tabs: the vehicles, and everything about how it looks and handles. */
  section?: "garage" | "settings";
};

export function DriveGarage({ level, vehicle, paint, style, names, quality, autoTier, timeOfDay, weather, fps, locked, ctl, onVehicle, onPaint, onStyle, onNames, onQuality, onTime, onWeather, onCtl, onClose, section, embedded, offFx = [], top }: Props & { /** Drawn first in the settings (Drive: where you drive). */ top?: React.ReactNode }) {
  const [saver, setSaver] = useState(saverPick);
  const [lowBat, setLowBat] = useState(false);
  useEffect(() => watchBattery((b) => setLowBat(lowBattery(b))), []);
  const groundOnly = !!locked && PARTY_GAMES[locked].groundOnly;
  const [tiltError, setTiltError] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    setFull(isFullscreen());
    return onFullscreenChange(() => setFull(isFullscreen()));
  }, []);
  const pickCtl = async (m: SteerMode) => {
    // Tilt needs motion access, which iOS only grants from a tap like this one.
    if (m === "tilt" && !(await askTilt())) return setTiltError(true);
    setTiltError(false);
    onCtl(m);
  };
  const showGarage = !section || section === "garage", showSettings = !section || section === "settings";
  return (
    <div className={embedded ? "drive-tab" : "drive-sheet"} role={embedded ? undefined : "dialog"} aria-label={t("Garage")}>
      {!embedded && (
        <div className="row">
          <b className="grow">{t("Garage")}</b>
          <button className="close" onClick={onClose} aria-label={t("Close")}><Icon name="close" size={18} /></button>
        </div>
      )}
      {showGarage && (
        <>
      {groundOnly && <p className="small muted">{t("This round is on wheels only — flyers are parked until it ends.")}</p>}
      <div className="garage-grid">
        {GARAGE_KEYS.map((k) => {
          const v = VEHICLES[k];
          const open = unlocked(k, level);
          const parked = groundOnly && v.flies;
          return (
            <button key={k} className={`garage-car ${vehicle === k ? "on" : ""}`} disabled={!open || parked} onClick={() => onVehicle(k)} aria-pressed={vehicle === k}>
              <span className="ic"><Icon name={!open ? "lock" : v.flies ? "plane" : v.bike ? "bike" : "car"} size={26} /></span>
              <b>{t(v.name)}</b>
              <span className="small muted">{open ? t(v.blurb) : t("Unlocks at level {n}", { n: v.level })}</span>
              <span className="garage-stats small">
                <Icon name="bolt" size={13} />{fmtNum(Math.round(v.speed * 100))}%{v.flies ? <><span aria-hidden>·</span><Icon name="plane" size={13} />{t("flies")}</> : null}
              </span>
            </button>
          );
        })}
      </div>
      <b className="small">{t("Paint")}</b>
      <div className="garage-paints">
        {PAINTS.map((c) => (
          <button key={c} className={`swatch ${paint === c ? "on" : ""}`} style={{ background: c }} onClick={() => onPaint(c)} aria-label={c} aria-pressed={paint === c} />
        ))}
      </div>
        </>
      )}
      {showSettings && (
        <>
      {top}
      {ctl && (
        <>
          <b className="small">{t("Steering")}</b>
          <div className="ctl-pick" role="radiogroup" aria-label={t("Steering")}>
            {CTL.map((c) => (
              <button key={c.key} role="radio" aria-checked={ctl === c.key} className={ctl === c.key ? "on" : ""} onClick={() => pickCtl(c.key)}>
                <Icon name={c.icon} size={24} />
                <span>{t(c.label)}</span>
              </button>
            ))}
          </div>
          {tiltError && <p className="small" style={{ color: "var(--red)", margin: 0 }}>{t("This phone didn't allow motion access, so tilt steering can't work here.")}</p>}
          {VEHICLES[vehicle].flies && <p className="small muted" style={{ margin: 0 }}>{t("Flying uses the stick: left and right to turn, up and down to climb and descend.")}</p>}
          <TouchPrefsCard />
        </>
      )}
      <b className="small">{t("Sound")}</b>
      <MixSliders withMute />
      <b className="small">{t("Graphics")}</b>
      <div className="seg">
        <Button className={`btn small ${style === "real" ? "yellow" : "ghost"}`} onClick={() => onStyle("real")}>{t("Realistic")}</Button>
        <Button className={`btn small ${style === "toon" ? "yellow" : "ghost"}`} onClick={() => onStyle("toon")}>{t("Cartoon")}</Button>
      </div>
      <b className="small">{t("Picture quality")}</b>
      <div className="seg seg5 seg-fill" role="radiogroup" aria-label={t("Picture quality")}>
        {QUALITY.map((q) => (
          <Button key={q.key} role="radio" aria-checked={quality === q.key} className={`btn small ${quality === q.key ? "yellow" : "ghost"}`} onClick={() => onQuality(q.key)}>
            {t(q.label)}
          </Button>
        ))}
      </div>
      {quality === "auto" && <p className="small muted">{t("Auto chose {tier} for this device, and steps down by itself if the frame rate drops.", { tier: t(TIER_LABEL[autoTier]) })}</p>}
      {offFx.length > 0 && <p className="small muted">{t("Turned off on this device for smoothness: {list}.", { list: offFx.map((f) => t(FX_LABEL[f])).join(t(", ")) })}</p>}
      <b className="small">{t("Battery saver")}</b>
      <div className="seg">
        <Button className={`btn small ${saver ? "yellow" : "ghost"}`} aria-pressed={saver} onClick={() => (setSaverPick(!saver), setSaver(!saver))}>
          <Icon name="bolt" size={16} /> {t(saver ? "On" : "Off")}
        </Button>
      </div>
      {lowBat && !saver && <p className="small" style={{ margin: 0 }}>{t("On by itself right now: the battery is low.")}</p>}
      <p className="small muted" style={{ margin: 0 }}>{t("30 frames a second: a cooler phone and a longer battery. It also comes on by itself when the battery is low, and the city slows to 20 frames a second while you stand still.")}</p>
      <b className="small">{t("Wide view")}</b>
      {canFullscreen() && (
        <div className="seg">
          <Button className={`btn small ${full ? "yellow" : "ghost"}`} aria-pressed={full} onClick={() => void setFullscreen(!full)}><Icon name="expand" size={16} /> {t(full ? "Leave full screen" : "Full screen")}</Button>
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>{t("Turn the phone on its side for the wide view, like a console game — the city fills whatever shape the screen has.")}</p>
      <b className="small">{t("Time of day")}</b>
      <div className="seg seg4 seg-fill" role="radiogroup" aria-label={t("Time of day")}>
        {TIMES.map((o) => (
          <Button key={o.key} role="radio" aria-checked={timeOfDay === o.key} className={`btn small ${timeOfDay === o.key ? "yellow" : "ghost"}`} onClick={() => onTime(o.key)}>
            <Icon name={o.icon} size={16} /> {t(o.label)}
          </Button>
        ))}
      </div>
      {timeOfDay === "live" && <p className="small muted">{t("The sun is where it really is over your streets right now: day, sunset and night as they happen.")}</p>}
      <b className="small">{t("Weather")}</b>
      <div className="seg seg3 seg-fill" role="radiogroup" aria-label={t("Weather")}>
        {WEATHERS.map((o) => (
          <Button key={o.key} role="radio" aria-checked={weather === o.key} className={`btn small ${weather === o.key ? "yellow" : "ghost"}`} onClick={() => onWeather(o.key)}>
            <Icon name={o.icon} size={16} /> {t(o.label)}
          </Button>
        ))}
      </div>
      <b className="small">{t("Street and shop names")}</b>
      <div className="seg" role="radiogroup" aria-label={t("Street and shop names")}>
        {NAMES.map((n) => (
          <Button key={n.key} role="radio" aria-checked={names === n.key} className={`btn small ${names === n.key ? "yellow" : "ghost"}`} onClick={() => onNames(n.key)}>
            {t(n.label)}
          </Button>
        ))}
      </div>
      {fps > 0 && <p className="small muted">{t("{n} frames a second — the picture sharpens or softens on its own to keep it smooth.", { n: fps })}</p>}
        </>
      )}
    </div>
  );
}

/** Look sensitivity and the left-handed layout for the on-foot touch controls (components/drive/touchPrefs.ts). */
function TouchPrefsCard() {
  const p = useTouchPrefs();
  return (
    <div className="tp-card">
      <b className="small">{t("Touch controls")}</b>
      <div className="tp-row">
        <span className="small">{t("Look sensitivity")}</span>
        <input type="range" min={0.5} max={2} step={0.1} value={p.look} onChange={(e) => saveTouchPrefs({ look: Number(e.target.value) })} aria-label={t("Look sensitivity")} />
      </div>
      <div className="tp-row">
        <label className="small tgl">
          <span className="grow">{t("Left-handed layout")}</span>
          <input type="checkbox" role="switch" checked={p.left} onChange={(e) => saveTouchPrefs({ left: e.target.checked })} />
        </label>
      </div>
    </div>
  );
}
