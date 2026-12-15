"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import {
  Bell,
  CheckCheck,
  CircleCheck,
  Clock3,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import { scoreInboundMessage } from "@/lib/services/whatsapp/engine/score";
import s from "./whatsapp-demo.module.css";

const questions = {
  price: "How much is the pass?",
  times: "What times are available today?",
  beginner: "Is it suitable for beginners?",
  book: "Yes, can I book today?",
  direct: "Can I book a session?",
  confirm: "Yes, can I book today at 6 pm?",
};
type Question = keyof typeof questions;
type Phase =
  | Question
  | "choose"
  | "follow"
  | "available"
  | "suggest"
  | "ready"
  | "manual"
  | "done";
type Message = {
  from: "Olivia" | "AI assistant" | "Owner" | "time";
  text: string;
  at: string;
};
type State = {
  phase: Phase;
  messages: Message[];
  score: number;
  interactive: boolean;
  reason: string;
};
const confirmation = "You’re booked for 6 pm, Olivia!";
const replies = [
  "We have a 6 pm class available.",
  "Would you like me to reserve a spot?",
  "I can help you get started today.",
];
const delays: Partial<Record<Phase, number>> = {
  price: 1800,
  choose: 4000,
  follow: 2600,
  times: 1700,
  beginner: 1800,
  available: 3200,
  direct: 1500,
  book: 1500,
  suggest: 2800,
  confirm: 1400,
  ready: 4400,
  manual: 15000,
  done: 3000,
};
function append(
  state: State,
  phase: Phase,
  from: Message["from"],
  text: string,
): State {
  const later = state.messages.some((m) => m.from === "time");
  const at =
    (later ? "14:" : "10:") +
    String(10 + Math.floor(state.messages.length / 2));
  return { ...state, phase, messages: [...state.messages, { from, text, at }] };
}
function inbound(state: State, q: Question): State {
  const text = questions[q];
  const result = scoreInboundMessage(text, state.score, {
    priorMessageCount:
      state.messages.filter((m) => m.from !== "time").length + 1,
  });
  const reason = result.readyForConversion
    ? "Ready to book"
    : q === "price"
      ? "Pricing enquiry"
      : q === "times"
        ? "Checking availability"
        : q === "beginner"
          ? "Exploring classes"
          : "Booking enquiry";
  return append(
    { ...state, score: result.leadScore, reason },
    result.readyForConversion ? "ready" : q,
    "Olivia",
    text,
  );
}
function start(): State {
  return inbound(
    { phase: "price", messages: [], score: 0, reason: "", interactive: false },
    "price",
  );
}
type Action =
  | { type: "next"; phase: Phase }
  | { type: "pick"; q: Question }
  | { type: "owner" }
  | { type: "reset" }
  | { type: "send"; text: string }
  | { type: "confirm" };
function reducer(state: State, action: Action): State {
  if (action.type === "reset") return start();
  if (action.type === "next" && action.phase !== state.phase) return state;
  if (state.phase === "done") return action.type === "next" ? start() : state;
  if (action.type === "owner")
    return { ...state, phase: "manual", interactive: true };
  if (state.phase === "manual") {
    if (action.type === "next") return start();
    if (action.type === "send" && action.text.trim())
      return append(state, "manual", "Owner", action.text.trim());
    if (action.type === "confirm")
      return append(state, "done", "Owner", confirmation);
    return state;
  }
  if (action.type === "pick")
    return inbound({ ...state, interactive: true }, action.q);
  if (action.type !== "next") return state;
  switch (state.phase) {
    case "price":
      return append(
        state,
        "choose",
        "AI assistant",
        "A$25 covers all seven days. Would you like to know more about our classes?",
      );
    case "choose":
      return append(
        append(state, "follow", "time", "4 hours later"),
        "follow",
        "AI assistant",
        "Hi Olivia! Would you like help choosing a class time?",
      );
    case "follow":
      return inbound(state, "times");
    case "beginner":
      return append(
        state,
        "available",
        "AI assistant",
        "Yes! Our beginner class starts at 6 pm. Would you like to join?",
      );
    case "times":
      return append(
        state,
        "available",
        "AI assistant",
        "There’s a 6 pm class. Would you like to join?",
      );
    case "available":
      return inbound(state, "book");
    case "book":
    case "direct":
    case "confirm":
      return append(
        state,
        "suggest",
        "AI assistant",
        "Would you like the studio team to confirm a place at 6 pm?",
      );
    case "suggest":
      return inbound(state, "confirm");
    case "ready":
      return append(state, "done", "Owner", confirmation);
    default:
      return state;
  }
}

export default function WhatsAppDemo() {
  const [state, dispatch] = useReducer(reducer, undefined, start);
  const { phase, messages, score, interactive } = state;
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [draft, setDraft] = useState("");
  const root = useRef<HTMLDivElement>(null),
    log = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const manual = phase === "manual",
    done = phase === "done",
    ready = phase === "ready";
  const options: Question[] =
    phase === "choose" || phase === "follow"
      ? ["times", "beginner", "direct"]
      : phase === "available"
        ? ["book"]
        : phase === "suggest"
          ? ["confirm"]
          : [];
  const waiting = options.length > 0;
  const typing = !manual && !done && !ready && !waiting;
  const [activity, setActivity] = useState(0);
  const noteActivity = () => setActivity((n) => n + 1);
  const advance = () => dispatch({ type: "next", phase });
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(motion.matches);
    let inside = false;
    const sync = () => setVisible(inside && !document.hidden);
    const observer = new IntersectionObserver((entries) => {
      inside = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(root.current!);
    motion.addEventListener("change", syncMotion);
    syncMotion();
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const remaining = useRef({ state, activity, ms: 0 });
  useEffect(() => {
    const delay = interactive && (waiting || ready) ? 5000 : delays[phase];
    if (!delay || paused || !visible || reduced || (manual && draft.length > 0))
      return;
    if (
      remaining.current.state !== state ||
      remaining.current.activity !== activity ||
      !remaining.current.ms
    )
      remaining.current = { state, activity, ms: delay };
    const timer = remaining.current;
    const begin = performance.now();
    const id = setTimeout(() => {
      if (manual && input.current?.value) return;
      dispatch({ type: "next", phase });
    }, timer.ms);
    return () => {
      clearTimeout(id);
      timer.ms = Math.max(1, timer.ms - (performance.now() - begin));
    };
  }, [
    state,
    phase,
    visible,
    paused,
    reduced,
    interactive,
    waiting,
    ready,
    manual,
    draft,
    activity,
  ]);
  useEffect(() => {
    const el = log.current!;
    el.scrollTop = el.scrollHeight;
    if (manual) input.current?.focus({ preventScroll: true });
  }, [messages, manual]);
  const reset = () => {
    setDraft("");
    setPaused(false);
    dispatch({ type: "reset" });
  };
  return (
    <div
      className={s.frame}
      data-complete={done}
      data-running={visible && !paused && !reduced}
      onPointerDown={manual ? noteActivity : undefined}
      onKeyDown={manual ? noteActivity : undefined}
      ref={root}
      role="group"
      aria-label="Interactive WhatsApp demo"
    >
      <div className={s.header}>
        <span className={s.avatar}>{manual ? <Headphones /> : "OM"}</span>
        <div>
          <strong>Olivia Mitchell</strong>
          <small>
            {manual
              ? "You’re in control"
              : done
                ? "Booking confirmed"
                : "Momentum Fitness"}
          </small>
        </div>
        <span className={s.demo}>Demo</span>
        {!reduced && (
          <button
            type="button"
            aria-label={paused ? "Resume demo" : "Pause demo"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
        <button type="button" aria-label="Replay demo" onClick={reset}>
          <RotateCcw />
        </button>
      </div>
      <div
        className={s.log}
        ref={log}
        role="log"
        aria-label="Simulated conversation"
        tabIndex={0}
        aria-live={interactive ? "polite" : "off"}
      >
        {messages.map((m, i) =>
          m.from === "time" ? (
            <div key={i} className={s.time}>
              <Clock3 />
              {m.text}
            </div>
          ) : (
            <div key={i + m.text} className={s.bubble} data-author={m.from}>
              {m.from !== "Olivia" && (
                <b>
                  {m.from === "Owner" ? <Headphones /> : <Sparkles />} {m.from}
                </b>
              )}
              <span>{m.text}</span>
              <small>
                {m.at} {m.from !== "Olivia" && <CheckCheck />}
              </small>
            </div>
          ),
        )}
        {typing && !reduced && !paused && (
          <div className={s.typing}>
            AI assistant <i />
            <i />
            <i />
          </div>
        )}
      </div>
      <div className={s.controls}>
        <div className={s.score}>
          <strong>Lead intent</strong>
          <span>{state.reason}</span>
          <b>{score}/100</b>
        </div>
        <div className={s.track}>
          <div style={{ width: score + "%" }} />
        </div>
        {done ? (
          <div className={s.success}>
            <CircleCheck />
            <div>
              <strong>Booking confirmed</strong>
              <small>Olivia Mitchell · 6 pm · 7-day studio pass</small>
            </div>
            <button type="button" onClick={reset}>
              Replay
            </button>
          </div>
        ) : manual ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) {
                dispatch({ type: "send", text: draft });
                setDraft("");
              }
            }}
          >
            <small>Demo only · Nothing is sent to WhatsApp.</small>
            <div className={s.choices}>
              {replies.map((r, i) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setDraft(r);
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  {["Offer 6 pm", "Reserve a spot", "Offer help"][i]}
                </button>
              ))}
            </div>
            <div className={s.compose}>
              <input
                ref={input}
                aria-label="Owner reply"
                maxLength={300}
                placeholder="Write a demo reply…"
                value={draft}
                onChange={(e) => {
                  noteActivity();
                  setDraft(e.target.value);
                }}
              />
              <button
                aria-label="Send demo reply"
                type="submit"
                disabled={!draft.trim()}
              >
                <Send />
              </button>
            </div>
            <button
              type="button"
              className={s.main}
              disabled={draft.length > 0}
              onClick={() => dispatch({ type: "confirm" })}
            >
              Confirm 6 pm booking
            </button>
            {draft.length > 0 && (
              <small>Send or clear your reply before confirming.</small>
            )}
          </form>
        ) : (
          <>
            {ready ? (
              <div className={s.alert}>
                <Bell />
                Olivia is ready to book. Follow-ups stopped.
              </div>
            ) : waiting ? (
              <>
                <small>Reply as Olivia</small>
                <div className={s.choices}>
                  {options.map((q) => (
                    <button
                      type="button"
                      key={q}
                      onClick={() => {
                        dispatch({ type: "pick", q });
                      }}
                    >
                      {q === "times"
                        ? "Class times"
                        : q === "beginner"
                          ? "Beginner classes"
                          : q === "confirm"
                            ? "Yes, 6 pm please"
                            : "Book a session"}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <small>
                {reduced
                  ? "Continue to see the assistant’s reply."
                  : paused
                    ? "Demo paused"
                    : "AI assistant is preparing a reply."}
              </small>
            )}
            <div className={s.footer}>
              <button
                type="button"
                className={s.main}
                onClick={() => dispatch({ type: "owner" })}
              >
                <Headphones /> Take over conversation
              </button>
              {(reduced || paused || phase === "choose") && (
                <button type="button" onClick={advance}>
                  {phase === "choose" ? "See follow-up" : "Next"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
