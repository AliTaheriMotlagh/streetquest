"use client";
// Meet new people (lib/meet.ts, /api/meet): make a card, look through people near you or anywhere — ❤️ or ✕ — and
// when two people like each other, chat or call right away. Photos stay blurred until tapped (the video chat's
// setting), every card can be reported or blocked, and your own card can be hidden. 18+ only.
import { useCallback, useEffect, useState } from "react";
import { Button } from "../Button";
import { fmtNum, msg, t } from "@/lib/i18n";
import { BIO_MAX, INTERESTS, INTEREST_KEYS, LOOKING, LOOKING_KEYS, MAX_INTERESTS, MIN_AGE, NAME_MAX, type Interest, type Looking } from "@/lib/meet";
import { REPORT_REASONS, type ReportReason } from "@/lib/vchat";
import type { MeetCard, MyProfile } from "@/server/meet";
import { api } from "./client";
import { Chip } from "./Filters";
import { resizePhoto } from "./photo";
import { Sheet, useGame } from "./ui";

type Tab = "discover" | "matches" | "card";
type Match = { id: string; name: string; age: number; photo: string | null; username: string; avatar: string };
const REASON_TEXT: Record<ReportReason, string> = {
  nudity: msg("Nudity or sexual"),
  minor: msg("Looks under 18"),
  abuse: msg("Insults or threats"),
  spam: msg("Ads or spam"),
  other: msg("Something else"),
};
/** The video chat's "blur faces until tapped" setting (on by default). */
const blurOn = () => {
  try {
    return (JSON.parse(localStorage.getItem("sq_vchat") ?? "{}") as { blur?: boolean }).blur !== false;
  } catch {
    return true;
  }
};
const dmRoom = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;

export function MeetPeople({ onClose, peek }: { onClose: () => void; peek: boolean }) {
  const { me, toast, openChat, startCall } = useGame();
  const [profile, setProfile] = useState<MyProfile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("discover");
  const [matchList, setMatchList] = useState<Match[] | null>(null);
  useEffect(() => {
    api<{ profile: MyProfile | null }>("/api/meet?me=1")
      .then((r) => {
        setProfile(r.profile);
        if (!r.profile) setTab("card");
      })
      .catch((e) => (toast({ kind: "error", title: (e as Error).message }), setProfile(null)));
  }, [toast]);
  const loadMatches = useCallback(() => {
    api<{ matches: Match[] }>("/api/meet?matches=1").then((r) => setMatchList(r.matches)).catch(() => setMatchList([]));
  }, []);
  useEffect(() => {
    if (profile) loadMatches();
  }, [profile, loadMatches]);
  if (!me) return null;
  const say = (m: Match) => openChat(dmRoom(me.id, m.id), `${m.avatar} ${m.name}`);

  return (
    <Sheet title={t("Meet new people")} onClose={onClose} peek={peek} tall>
      {profile === undefined ? (
        <p className="muted">{t("Loading…")}</p>
      ) : (
        <>
          {profile && (
            <div className="fx-chips" role="tablist">
              <Chip label={t("Discover")} emoji="✨" on={tab === "discover"} onClick={() => setTab("discover")} />
              <Chip label={t("Matches")} emoji="💞" n={matchList?.length || undefined} on={tab === "matches"} onClick={() => setTab("matches")} />
              <Chip label={t("My card")} emoji="🪪" on={tab === "card"} onClick={() => setTab("card")} />
            </div>
          )}
          {tab === "discover" && profile && <Discover onMatch={(m) => (loadMatches(), m && say(m))} />}
          {tab === "matches" && profile && (
            <Matches list={matchList} onChat={say} onCall={(m) => startCall({ id: m.id, username: m.username, avatar: m.avatar }, true)} onChanged={loadMatches} />
          )}
          {tab === "card" && <CardForm profile={profile} onSaved={(p) => (setProfile(p), setTab("discover"))} />}
        </>
      )}
    </Sheet>
  );
}

function Photo({ src, name, blur }: { src: string | null; name: string; blur: boolean }) {
  const [shown, setShown] = useState(!blur);
  useEffect(() => setShown(!blur), [src, blur]);
  if (!src) return <div className="meet-photo meet-nophoto" aria-hidden>{name.slice(0, 1)}</div>;
  return (
    <button type="button" className="meet-photo" onClick={() => setShown(true)} aria-label={shown ? name : t("Tap to show the photo")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={name} className={shown ? "" : "vc-blur"} loading="lazy" />
      {!shown && <span className="meet-tap">{t("Tap to show")}</span>}
    </button>
  );
}

function Discover({ onMatch }: { onMatch: (m: Match | null) => void }) {
  const { toast } = useGame();
  const [near, setNear] = useState(false);
  const [people, setPeople] = useState<MeetCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [matched, setMatched] = useState<MeetCard | null>(null);
  const blur = blurOn();
  const load = useCallback(() => {
    setPeople(null);
    api<{ people: MeetCard[] }>(`/api/meet?browse=1${near ? "&near=1" : ""}`)
      .then((r) => setPeople(r.people))
      .catch((e) => (toast({ kind: "error", title: (e as Error).message }), setPeople([])));
  }, [near, toast]);
  useEffect(load, [load]);
  const p = people?.[0];
  const next = () => setPeople((l) => {
    const rest = (l ?? []).slice(1);
    if (!rest.length) setTimeout(load, 0);
    return rest;
  });
  const answer = async (kind: "like" | "pass") => {
    if (!p || busy) return;
    setBusy(true);
    try {
      const r = await api<{ match: boolean }>("/api/meet", { body: { action: kind, userId: p.id } });
      if (r.match) setMatched(p);
      next();
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const report = async (reason: ReportReason | null) => {
    if (!p) return;
    setReporting(false);
    await api("/api/meet", { body: { action: "block", userId: p.id, ...(reason ? { reason } : {}) } }).catch(() => {});
    toast({ kind: "info", title: reason ? t("Reported — you won't see them again") : t("Blocked — you won't see them again") });
    next();
  };
  if (matched)
    return (
      <div className="meet-match">
        <div className="meet-match-big" aria-hidden>💞</div>
        <h3>{t("It's a match!")}</h3>
        <p>{t("You and {name} like each other.", { name: matched.name })}</p>
        <Button className="btn primary block" onClick={() => (setMatched(null), onMatch({ id: matched.id, name: matched.name, age: matched.age, photo: matched.photo, username: matched.name, avatar: "💞" }))}>
          {t("Say hello")}
        </Button>
        <Button className="btn ghost block" onClick={() => (setMatched(null), onMatch(null))}>{t("Keep looking")}</Button>
      </div>
    );
  return (
    <div className="meet-discover">
      <div className="fx-chips">
        <Chip label={t("Anywhere")} on={!near} onClick={() => setNear(false)} />
        <Chip label={t("Near me")} emoji="📍" on={near} onClick={() => setNear(true)} />
      </div>
      {people == null ? (
        <p className="muted">{t("Looking for people…")}</p>
      ) : !p ? (
        <div className="meet-empty">
          <p>{near ? t("No one new near you right now.") : t("You've seen everyone for now.")}</p>
          <Button className="btn ghost" onClick={load}>{t("Look again")}</Button>
        </div>
      ) : (
        <article className="meet-card" aria-label={p.name}>
          <Photo src={p.photo} name={p.name} blur={blur} />
          <div className="meet-body">
            <h3 dir="auto">
              {p.name}, {fmtNum(p.age)}
              {p.likedMe && <span className="meet-likes" title={t("Likes you")}> 💗</span>}
            </h3>
            <p className="meet-sub">
              {[p.city || null, p.km != null ? t("{n} km away", { n: fmtNum(p.km) }) : null, `${LOOKING[p.looking as Looking]?.emoji ?? ""} ${t(LOOKING[p.looking as Looking]?.label ?? "")}`].filter(Boolean).join(" · ")}
            </p>
            {p.interests.length > 0 && (
              <ul className="meet-tags">
                {p.interests.map((i) => (
                  <li key={i} className={p.shared.includes(i) ? "on" : ""}>{INTERESTS[i as Interest]?.emoji} {t(INTERESTS[i as Interest]?.label ?? i)}</li>
                ))}
              </ul>
            )}
            {p.bio && <p className="meet-bio" dir="auto">{p.bio}</p>}
          </div>
          {reporting ? (
            <div className="meet-report">
              <b>{t("Why?")}</b>
              {REPORT_REASONS.map((r) => (
                <Button key={r} className="btn ghost small" onClick={() => report(r)}>{t(REASON_TEXT[r])}</Button>
              ))}
              <Button className="btn ghost small" onClick={() => report(null)}>{t("Just block")}</Button>
              <Button className="btn ghost small" onClick={() => setReporting(false)}>{t("Cancel")}</Button>
            </div>
          ) : (
            <div className="meet-actions">
              <Button className="meet-btn pass" onClick={() => answer("pass")} disabled={busy} aria-label={t("Pass")}>✕</Button>
              <Button className="meet-btn like" onClick={() => answer("like")} disabled={busy} aria-label={t("Like")}>❤</Button>
              <Button className="btn ghost small meet-more" onClick={() => setReporting(true)}>{t("Report or block")}</Button>
            </div>
          )}
        </article>
      )}
    </div>
  );
}

function Matches({ list, onChat, onCall, onChanged }: { list: Match[] | null; onChat: (m: Match) => void; onCall: (m: Match) => void; onChanged: () => void }) {
  const blur = blurOn();
  if (!list) return <p className="muted">{t("Loading…")}</p>;
  if (!list.length) return <p className="muted">{t("No matches yet — like someone, and if they like you too you'll see them here.")}</p>;
  const unmatch = async (m: Match) => {
    if (!confirm(t("Unmatch {name}? You won't be able to chat any more.", { name: m.name }))) return;
    await api("/api/meet", { body: { action: "unmatch", userId: m.id } }).catch(() => {});
    onChanged();
  };
  return (
    <ul className="meet-matches">
      {list.map((m) => (
        <li key={m.id}>
          <Photo src={m.photo} name={m.name} blur={blur} />
          <b className="grow" dir="auto">{m.name}, {fmtNum(m.age)}</b>
          <Button className="btn cyan small" onClick={() => onChat(m)}>💬 {t("Chat")}</Button>
          <Button className="btn ghost small" onClick={() => onCall(m)} aria-label={t("Video call")}>📹</Button>
          <Button className="btn ghost small" onClick={() => unmatch(m)} aria-label={t("Unmatch")}>✕</Button>
        </li>
      ))}
    </ul>
  );
}

function CardForm({ profile, onSaved }: { profile: MyProfile | null; onSaved: (p: MyProfile) => void }) {
  const { toast } = useGame();
  const year = new Date().getFullYear();
  const [name, setName] = useState(profile?.name ?? "");
  const [birthYear, setBirthYear] = useState<number>(profile?.birthYear ?? 0);
  const [city, setCity] = useState(profile?.city ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);
  const [looking, setLooking] = useState<Looking>((profile?.looking as Looking) ?? "friends");
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [on, setOn] = useState(profile?.on ?? true);
  const [busy, setBusy] = useState(false);
  const flip = (i: string) => setInterests((l) => (l.includes(i) ? l.filter((x) => x !== i) : l.length >= MAX_INTERESTS ? l : [...l, i]));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ profile: MyProfile }>("/api/meet", { body: { action: "save", name, birthYear, city, bio, interests, looking, ...(photo !== undefined ? { photo } : {}) } });
      if (profile && on !== profile.on) await api("/api/meet", { body: { action: "visible", on } });
      toast({ kind: "info", title: t("Your card is saved") });
      onSaved({ ...r.profile, on });
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const shownPhoto = photo === undefined ? profile?.photo ?? null : photo;
  return (
    <form className="meet-form" onSubmit={save}>
      {!profile && <p className="muted">{t("Make a card so people can find you. Only your first name, age and what you write show — never your exact place.")}</p>}
      <label className="meet-photo-pick">
        {shownPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shownPhoto} alt="" />
        ) : (
          <span>📷 {t("Add a photo")}</span>
        )}
        <input type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setPhoto(await resizePhoto(f, 900).catch((err) => (toast({ kind: "error", title: (err as Error).message }), undefined)));
        }} />
      </label>
      {shownPhoto && <Button className="btn ghost small" type="button" onClick={() => setPhoto(null)}>{t("Remove photo")}</Button>}
      <label>
        <span>{t("First name")}</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} required minLength={2} dir="auto" autoComplete="given-name" />
      </label>
      <label>
        <span>{t("Year of birth")}</span>
        <select className="input" value={birthYear || ""} onChange={(e) => setBirthYear(Number(e.target.value))} required>
          <option value="" disabled>{t("Pick a year")}</option>
          {Array.from({ length: 80 }, (_, i) => year - MIN_AGE - i).map((y) => <option key={y} value={y}>{fmtNum(y).replace(/٬|,/g, "")}</option>)}
        </select>
      </label>
      <label>
        <span>{t("City")}</span>
        <input className="input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} dir="auto" autoComplete="address-level2" />
      </label>
      <fieldset>
        <legend>{t("Here for")}</legend>
        <div className="fx-chips wrap">
          {LOOKING_KEYS.map((k) => <Chip key={k} emoji={LOOKING[k].emoji} label={t(LOOKING[k].label)} on={looking === k} onClick={() => setLooking(k)} />)}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("Interests (up to {n})", { n: MAX_INTERESTS })}</legend>
        <div className="fx-chips wrap">
          {INTEREST_KEYS.map((k) => <Chip key={k} emoji={INTERESTS[k].emoji} label={t(INTERESTS[k].label)} on={interests.includes(k)} onClick={() => flip(k)} />)}
        </div>
      </fieldset>
      <label>
        <span>{t("About me")}</span>
        <textarea className="input" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={BIO_MAX} rows={3} dir="auto" />
      </label>
      {profile && (
        <label className="tgl">
          <span className="grow">{t("Show my card to others")}</span>
          <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} />
        </label>
      )}
      <p className="tiny muted">{t("18 and over only. Meet in public places, and report anyone who makes you feel unsafe.")}</p>
      <Button className="btn primary block" type="submit" disabled={busy}>{profile ? t("Save my card") : t("Make my card")}</Button>
    </form>
  );
}
