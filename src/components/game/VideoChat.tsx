"use client";
// Random video chat with new people (lib/vchat.ts): Start → you're matched with someone looking at the
// same moment → talk face to face, type, add them as a friend → «Next» for someone new, any time.
// Waiting and matching go through /api/vchat; each match is an ordinary 1:1 call (Call.tsx's Session
// over /api/calls), with the camera kept on from one person to the next and text on a data channel.
// Safety: 18+ only, faces blurred until tapped (a setting, on by default), report / block on screen —
// reported people are never matched with you again and enough reports keep them out for a day.
import { useEffect, useRef, useState } from "react";
import { Button } from "../Button";
import { fmtNum, getLocale, msg, t } from "@/lib/i18n";
import { cleanMsg, CONNECT_GIVE_UP_MS, MSG_MAX, REPORT_REASONS, WAIT_POLL_MS, type ReportReason } from "@/lib/vchat";
import type { VchatPeer, VchatState } from "@/server/vchat";
import { Icon } from "../drive/icons";
import { api } from "./client";
import { CAMERA, getMedia, PROBLEM_TITLE, Session, type MediaProblem, type PeerState } from "./Call";
import { browserInfo, cameraSteps } from "./location/browser";
import { sfx } from "./sfx";
import { useGame } from "./ui";

type Phase = "intro" | "searching" | "connecting" | "live";
type Line = { id: number; mine: boolean; text: string };

const REASON_TEXT: Record<ReportReason, string> = {
  nudity: msg("Nudity or sexual"),
  minor: msg("Looks under 18"),
  abuse: msg("Insults or threats"),
  spam: msg("Ads or spam"),
  other: msg("Something else"),
};

const PREFS = "sq_vchat";
type Prefs = { adult: boolean; near: boolean; blur: boolean };
const readPrefs = (): Prefs => {
  try {
    return { adult: false, near: false, blur: true, ...JSON.parse(localStorage.getItem(PREFS) ?? "{}") };
  } catch {
    return { adult: false, near: false, blur: true };
  }
};

export function VideoChat({ onClose }: { onClose: () => void }) {
  const { toast } = useGame();
  const [prefs, setPrefs] = useState(readPrefs);
  const [phase, setPhase] = useState<Phase>("intro");
  const [peer, setPeer] = useState<VchatPeer | null>(null);
  const [counts, setCounts] = useState<{ waiting: number; chatting: number } | null>(null);
  const [note, setNote] = useState("");
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [hasCam, setHasCam] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [them, setThem] = useState<PeerState>({ cam: true, mic: true });
  const [remoteVideo, setRemoteVideo] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [friended, setFriended] = useState(false);
  const [problem, setProblem] = useState<Exclude<MediaProblem, "nodevice"> | null>(null);
  const [busy, setBusy] = useState(false);

  const stream = useRef<MediaStream | null>(null);
  const sess = useRef<Session | null>(null);
  const localV = useRef<HTMLVideoElement>(null);
  const remoteV = useRef<HTMLVideoElement>(null);
  const pollT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giveUpT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteT = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Bumped on every new search / match / close: late answers from an older one are dropped. */
  const run = useRef(0);
  /** This side ended the chat itself (Next, Stop, report): don't treat it as the other one leaving. */
  const leaving = useRef(false);
  const closed = useRef(false);
  const lineId = useRef(0);

  const save = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {}
  };
  const flash = (text: string) => {
    setNote(text);
    if (noteT.current) clearTimeout(noteT.current);
    noteT.current = setTimeout(() => setNote(""), 2200);
  };
  const clearTimers = () => {
    if (pollT.current) clearTimeout(pollT.current);
    if (giveUpT.current) clearTimeout(giveUpT.current);
    pollT.current = giveUpT.current = null;
  };

  const showLocal = () => {
    if (localV.current && localV.current.srcObject !== stream.current) localV.current.srcObject = stream.current;
  };
  useEffect(showLocal, [phase, hasCam]);

  /** Camera + mic once, for every chat until Stop. */
  const openMedia = async () => {
    const { stream: s, problem: p } = await getMedia(true);
    if (p && p !== "nodevice" && !s) {
      setProblem(p);
      return false;
    }
    if (p === "nodevice") toast({ kind: "info", title: s ? t("No camera found — voice only") : t("No camera or mic found — you can still watch and listen") });
    else if (p) toast({ kind: "info", title: t(PROBLEM_TITLE[p]) });
    setProblem(null);
    stream.current = s;
    setHasCam(!!s?.getVideoTracks().length);
    return true;
  };

  /** Drop the current person (if any) and look for the next one. */
  const search = async () => {
    const my = ++run.current;
    clearTimers();
    endSession();
    setPeer(null);
    setLines([]);
    setRemoteVideo(false);
    setRevealed(false);
    setReporting(false);
    setFriended(false);
    setThem({ cam: true, mic: true });
    setPhase("searching");
    try {
      handle(await api<VchatState>("/api/vchat", { body: { action: "join", near: prefs.near, lang: getLocale() } }), my);
    } catch (e) {
      if (my !== run.current) return;
      toast({ kind: "error", title: (e as Error).message });
      stop(false);
    }
  };

  const poll = (my: number) => {
    pollT.current = setTimeout(async () => {
      if (my !== run.current) return;
      try {
        const st = await api<VchatState>("/api/vchat");
        if (my !== run.current) return;
        // Dropped out of the queue (a long background tab): back in.
        if (st.state === "idle") return void search();
        handle(st, my);
      } catch {
        if (my === run.current) poll(my);
      }
    }, WAIT_POLL_MS);
  };

  const handle = (st: VchatState, my: number) => {
    if (my !== run.current || closed.current) return;
    if (st.state !== "matched") {
      setCounts({ waiting: st.waiting, chatting: st.chatting });
      return poll(my);
    }
    // Matched: the caller offers, the callee answers; the camera stays ours.
    setPeer(st.peer);
    setPhase("connecting");
    sfx("beep");
    leaving.current = false;
    const s = (sess.current = new Session(st.callId, stream.current, {
      connected: () => {
        if (my !== run.current) return;
        if (giveUpT.current) clearTimeout(giveUpT.current);
        setPhase("live");
        sfx("go");
        // Tell them our camera/mic state if we start muted.
        if (!mic || !cam) s.send("state", JSON.stringify({ cam, mic }));
      },
      accepted: () => {},
      track: () => {
        if (remoteV.current && remoteV.current.srcObject !== s.remote) remoteV.current.srcObject = s.remote;
        remoteV.current?.play().catch(() => {});
        setRemoteVideo(!!s.remote.getVideoTracks().length);
      },
      peer: setThem,
      msg: (text) => {
        const v = cleanMsg(text);
        if (v) setLines((l) => [...l.slice(-30), { id: ++lineId.current, mine: false, text: v }]);
      },
      ended: (reason) => {
        if (leaving.current || my !== run.current || closed.current) return;
        // They pressed Next or left: on to someone new by ourselves, like the apps people know.
        flash(reason === "report" ? t("The chat ended") : reason === "failed" || reason === "norelay" ? t("Couldn't connect — finding someone else") : t("They moved on — finding someone new"));
        void search();
      },
    }, { keepLocal: true }));
    s.connect(st.iceServers, st.role === "caller", true);
    s.poll();
    // A match that can't connect (strict networks) shouldn't hold anyone: on to the next.
    giveUpT.current = setTimeout(() => {
      if (my !== run.current || s.live) return;
      flash(t("Couldn't connect — finding someone else"));
      next();
    }, CONNECT_GIVE_UP_MS);
  };

  /** End the chat with the current person (tells the server unless told not to). */
  const endSession = (reason = "skip", tell = true) => {
    const s = sess.current;
    sess.current = null;
    if (!s) return;
    leaving.current = true;
    s.finish(reason, tell);
  };

  const start = async () => {
    if (!prefs.adult) return;
    setBusy(true);
    closed.current = false;
    const ok = stream.current ? true : await openMedia();
    setBusy(false);
    if (ok) void search();
  };

  const next = () => void search();

  const stop = (tell = true) => {
    run.current++;
    clearTimers();
    endSession("hangup", tell);
    if (tell) api("/api/vchat", { body: { action: "leave" } }).catch(() => {});
    setPhase("intro");
    setPeer(null);
  };

  const close = () => {
    closed.current = true;
    stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    onClose();
  };

  // Leaving the page mid-chat: the server hears it by beacon. Unmounted some other way (the app
  // closed the screen): let go of the camera and the queue — deferred a tick, and only if the screen
  // really went, because React's dev double mount unmounts and mounts again at once.
  useEffect(() => {
    const bye = () => {
      sess.current?.beacon();
      navigator.sendBeacon?.("/api/vchat", new Blob([JSON.stringify({ action: "leave" })], { type: "application/json" }));
    };
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      setTimeout(() => {
        if (closed.current || document.querySelector(".vchat")) return;
        closed.current = true;
        run.current++;
        clearTimers();
        endSession("hangup", true);
        api("/api/vchat", { body: { action: "leave" } }).catch(() => {});
        stream.current?.getTracks().forEach((t) => t.stop());
      }, 0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pushState = (next: PeerState) => sess.current?.send("state", JSON.stringify(next));
  const toggleMic = () => {
    const on = !mic;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = on));
    setMic(on);
    pushState({ cam, mic: on });
  };
  const toggleCam = () => {
    const on = !cam;
    stream.current?.getVideoTracks().forEach((t) => (t.enabled = on));
    setCam(on);
    pushState({ cam: on, mic });
  };
  const flip = async () => {
    const local = stream.current;
    if (!local) return;
    const want: "user" | "environment" = facing === "user" ? "environment" : "user";
    local.getVideoTracks().forEach((t) => (t.stop(), local.removeTrack(t)));
    const open = (mode: string) => navigator.mediaDevices.getUserMedia({ video: { ...CAMERA, facingMode: { exact: mode } } }).then((m) => m.getVideoTracks()[0]);
    let track = await open(want).catch(() => null);
    let used = want;
    if (!track) {
      toast({ kind: "error", title: t("Couldn't switch camera") });
      track = await open(facing).catch(() => null);
      used = facing;
    }
    if (!track) return setHasCam(false);
    track.enabled = cam;
    local.addTrack(track);
    await sess.current?.replaceVideo(track);
    if (localV.current) localV.current.srcObject = local;
    setFacing(used);
  };

  const send = () => {
    const v = cleanMsg(draft);
    if (!v || !sess.current) return;
    if (!sess.current.say(v)) return toast({ kind: "info", title: t("Wait a moment — still connecting") });
    setLines((l) => [...l.slice(-30), { id: ++lineId.current, mine: true, text: v }]);
    setDraft("");
  };

  const report = async (reason: ReportReason | null) => {
    const s = sess.current;
    setReporting(false);
    if (!s) return;
    const id = s.id;
    // Ours to end: the server ends it as it records the report.
    endSession(reason ? "report" : "skip", false);
    api("/api/vchat", { body: { action: "block", callId: id, ...(reason ? { reason } : {}) } }).catch(() => {});
    flash(reason ? t("Reported — you won't see them again") : t("Blocked — you won't see them again"));
    void search();
  };

  const addFriend = async () => {
    if (!peer || friended) return;
    try {
      await api("/api/friends", { body: { action: "request", username: peer.username } });
      setFriended(true);
      toast({ kind: "social", title: t("Friend request sent to {name}", { name: peer.username }) });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    }
  };

  const b = browserInfo();
  const showRemote = phase === "live" && remoteVideo && them.cam;
  const blurred = showRemote && prefs.blur && !revealed;
  const status =
    phase === "searching"
      ? t("Looking for someone…")
      : phase === "connecting"
        ? t("Connecting…")
        : "";

  return (
    <div className={`vchat call ${phase}`} role="dialog" aria-label={t("Video chat")}>
      {phase !== "intro" && (
        <>
          <video ref={remoteV} className={`call-remote ${showRemote ? "" : "hidden"} ${blurred ? "vc-blur" : ""}`} autoPlay playsInline onClick={() => setRevealed(true)} />
          {blurred && (
            <button type="button" className="vc-reveal" onClick={() => setRevealed(true)}>
              {t("Tap to see them")}
            </button>
          )}
          {/* Searching: your own camera fills the screen behind the spinner, like the apps people know. */}
          <video ref={localV} className={`${phase === "searching" ? "vc-self-full" : "call-local"} ${hasCam && cam ? "" : "hidden"} ${facing === "user" ? "mirror" : ""}`} autoPlay playsInline muted />
          {!showRemote && phase !== "searching" && peer && (
            <div className="call-peer">
              <div className="call-avatar">{peer.avatar}</div>
              <h2 dir="auto">{peer.username}</h2>
              {phase === "live" && !them.cam && <p className="muted small">{t("Camera off")}</p>}
            </div>
          )}
          {phase === "searching" && (
            <div className="vc-wait" aria-live="polite">
              <span className="vc-spin" aria-hidden />
              <b>{status}</b>
              {counts && counts.waiting + counts.chatting > 0 && <span className="small">{t("{n} people in video chat now", { n: fmtNum(Math.max(1, counts.waiting + counts.chatting)) })}</span>}
              {prefs.near && <span className="small">{t("Only people near you")}</span>}
            </div>
          )}

          <div className="vc-top">
            <button type="button" className="vc-x" onClick={close} aria-label={t("Stop video chat")}>
              <Icon name="close" size={20} />
            </button>
            {peer && phase !== "searching" && (
              <span className="vc-who">
                <span aria-hidden>{peer.avatar}</span>
                <b dir="auto">{peer.username}</b>
                {peer.near && <span className="vc-chip">{t("Nearby")}</span>}
                {phase === "live" && !them.mic && <span aria-label={t("Muted")}>🔇</span>}
              </span>
            )}
            {phase === "connecting" && <span className="vc-status">{status}</span>}
            {peer && phase === "live" && (
              <span className="vc-tools">
                <button type="button" className={`vc-tool ${friended ? "on" : ""}`} onClick={addFriend} aria-label={t("Add friend")} disabled={friended}>
                  <Icon name={friended ? "check" : "plus"} size={18} />
                </button>
                <button type="button" className="vc-tool" onClick={() => setReporting(true)} aria-label={t("Report or block")}>
                  <Icon name="flag" size={18} />
                </button>
              </span>
            )}
          </div>

          {note && <div className="vc-note" role="status">{note}</div>}

          {(phase === "live" || phase === "connecting") && (
            <div className="vc-chat">
              <div className="vc-lines">
                {lines.slice(-6).map((l) => (
                  <p key={l.id} className={l.mine ? "mine" : ""} dir="auto">{l.text}</p>
                ))}
              </div>
              {typing && (
                <form
                  className="vc-type"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <input autoFocus value={draft} maxLength={MSG_MAX} onChange={(e) => setDraft(e.target.value)} placeholder={t("Say something…")} dir="auto" enterKeyHint="send" aria-label={t("Message")} />
                  <button type="submit" className="btn cyan" disabled={!cleanMsg(draft)}>{t("Send")}</button>
                </form>
              )}
            </div>
          )}

          <div className="vc-bar">
            <Button className={`call-btn ${mic ? "" : "off"}`} onClick={toggleMic} aria-label={mic ? t("Mute") : t("Unmute")} aria-pressed={!mic}>
              <Icon name={mic ? "sound" : "mute"} size={24} />
            </Button>
            {hasCam && (
              <Button className={`call-btn ${cam ? "" : "off"}`} onClick={toggleCam} aria-label={cam ? t("Camera off") : t("Camera on")} aria-pressed={!cam}>
                <Icon name="camera" size={24} />
              </Button>
            )}
            {phase !== "searching" && (
              <Button className="vc-next" onClick={next} aria-label={t("Next person")}>
                {t("Next")} <Icon name="left" size={20} className="vc-next-ic" />
              </Button>
            )}
            {(phase === "live" || phase === "connecting") && (
              <Button className={`call-btn ${typing ? "off" : ""}`} onClick={() => setTyping((v) => !v)} aria-label={t("Type a message")} aria-pressed={typing}>
                <Icon name="chat" size={24} />
              </Button>
            )}
            {hasCam && phase !== "live" && phase !== "connecting" && (
              <Button className="call-btn" onClick={flip} aria-label={t("Switch camera")}>
                <Icon name="expand" size={24} />
              </Button>
            )}
          </div>

          {reporting && (
            <div className="call-help vc-report" role="alertdialog" aria-labelledby="vc-report-title">
              <h3 id="vc-report-title">{t("Report {name}", { name: peer?.username ?? "" })}</h3>
              <div className="vc-reasons">
                {REPORT_REASONS.map((r) => (
                  <button key={r} type="button" className="btn ghost" onClick={() => report(r)}>
                    {t(REASON_TEXT[r])}
                  </button>
                ))}
              </div>
              <div className="row wrap" style={{ justifyContent: "center" }}>
                <Button className="btn ghost" onClick={() => report(null)}>{t("Just block, don't report")}</Button>
                <Button className="btn ghost" onClick={() => setReporting(false)}>{t("Cancel")}</Button>
              </div>
            </div>
          )}
        </>
      )}

      {phase === "intro" && (
        <div className="vc-intro">
          <div className="vc-hero" aria-hidden>
            <Icon name="camera" size={34} />
          </div>
          <h2>{t("Video chat with new people")}</h2>
          <p className="muted">{t("Meet someone new face to face. Not for you? Tap Next for someone else.")}</p>
          <ul className="vc-rules">
            <li>{t("18 and over only")}</li>
            <li>{t("Nudity, insults or ads → reported people are kept out")}</li>
            <li>{t("Never share your number or address with a stranger")}</li>
          </ul>
          <label className="vc-opt">
            <input type="checkbox" role="switch" checked={prefs.near} onChange={(e) => save({ near: e.target.checked })} />
            <span>
              <b>{t("Only people near me")}</b>
              <span className="small muted">{t("Within about 50 km — never your exact place")}</span>
            </span>
          </label>
          <label className="vc-opt">
            <input type="checkbox" role="switch" checked={prefs.blur} onChange={(e) => save({ blur: e.target.checked })} />
            <span>
              <b>{t("Blur new faces until I tap")}</b>
            </span>
          </label>
          <label className="vc-opt">
            <input type="checkbox" checked={prefs.adult} onChange={(e) => save({ adult: e.target.checked })} />
            <span>
              <b>{t("I'm 18 or older and I accept the rules")}</b>
            </span>
          </label>
          {problem && (
            <div className="vc-problem" role="alert">
              <b>{t(PROBLEM_TITLE[problem])}</b>
              {problem === "blocked" && (
                <ol className="steps small">
                  {cameraSteps(b, false).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
          <div className="vc-intro-actions">
            <Button className="btn cyan big" onClick={start} disabled={!prefs.adult || busy}>
              {busy ? t("Opening the camera…") : t("Start")}
            </Button>
            <Button className="btn ghost" onClick={close}>{t("Not now")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
