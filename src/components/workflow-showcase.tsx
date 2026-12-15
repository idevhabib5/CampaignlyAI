"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Globe,
  Palette,
  Sparkles,
  Megaphone,
  Smartphone,
  Users,
  MessageCircle,
  Clock3,
  Gauge,
  Headphones,
  ChartNoAxesCombined,
  Check,
  ArrowRight,
  MousePointer2,
  Dumbbell,
  Bell,
  type LucideIcon,
} from "lucide-react";
import s from "./workflow-showcase.module.css";

// The last time in each track is the end boundary.
export const web = [0, 4, 7, 12, 16, 20, 23, 29, 33, 37, 42, 45];
export const movie = [0, 7, 12, 20, 26, 32, 37, 46, 52, 58, 66, 72];
const story: [LucideIcon, string, string, string, string][] = [
  [
    Globe,
    "Import",
    "Start with",
    "your website.",
    "Campaignly finds your services and location.",
  ],
  [
    Palette,
    "Profile",
    "Make it",
    "your own.",
    "Check your details and approve the studio profile.",
  ],
  [
    Sparkles,
    "Create",
    "Your first ad,",
    "on us.",
    "Review a complimentary draft before it goes live.",
  ],
  [
    Megaphone,
    "Campaign",
    "Choose who",
    "sees your ad.",
    "Check the audience, budget and dates before launch.",
  ],
  [
    Smartphone,
    "Discover",
    "Meet Olivia.",
    "She’s nearby.",
    "A seven-day pass catches her eye in the feed.",
  ],
  [
    Users,
    "Lead",
    "One enquiry.",
    "One inbox.",
    "Olivia shares her details and agrees to a WhatsApp follow-up.",
  ],
  [
    MessageCircle,
    "WhatsApp",
    "Reply in",
    "the moment.",
    "Olivia starts the chat. Your AI assistant replies with the offer.",
  ],
  [
    Clock3,
    "Follow-up",
    "Pick up the",
    "conversation.",
    "A timely follow-up brings Olivia back to class times.",
  ],
  [
    Gauge,
    "Intent",
    "Spot a lead",
    "ready to book.",
    "At 70, the studio gets a ready alert.",
  ],
  [
    Headphones,
    "Handoff",
    "Your turn",
    "to step in.",
    "Follow-ups stop. The studio owner checks the space and confirms.",
  ],
  [
    ChartNoAxesCombined,
    "Results",
    "One more",
    "customer.",
    "Mark Olivia as converted and see the total update.",
  ],
];
const studio = "Momentum Fitness",
  person = "Olivia Mitchell",
  pass = "7-day studio pass";
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
function reveal(n: number, distance = 16): CSSProperties {
  const k = 1 - ease(n);
  return {
    opacity: 1 - k,
    transform:
      "translateY(" + k * distance + "%) scale(" + (1 - 0.045 * k) + ")",
  };
}
function Badge({
  icon: Icon,
  phase = 1,
}: {
  icon: LucideIcon;
  phase?: number;
}) {
  const k = 1 - ease(phase);
  return (
    <span
      className={s.badge}
      style={{
        transform:
          "perspective(9em) rotateY(" +
          (-72 * k - 12) +
          "deg) rotateX(12deg) rotateZ(" +
          (-8 - 18 * k) +
          "deg) scale(" +
          (1 - 0.5 * k) +
          ")",
      }}
    >
      <Icon />
    </span>
  );
}
function Poster({ p }: { p: number }) {
  return (
    <div className={s.poster}>
      <svg
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle
          cx={307 + 35 * (1 - ease(p * 2))}
          cy="96"
          r="88"
          fill="var(--accent)"
        />
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d="M-40 202 Q120 134 205 158 T445 80"
            fill="none"
            stroke="#94ead4"
            strokeWidth="2"
            transform={"translate(0 " + i * 6 + ")"}
          />
        ))}
        <g
          fill="#0c2927"
          transform={"translate(" + -28 * (1 - ease(p * 2)) + " 0)"}
        >
          <path d="M303 51 Q314 40 329 50 L336 62 321 87 300 108 308 121 291 139 255 114Z" />
          <circle cx="342" cy="35" r="15" />
          <path d="M331 27 Q298 8 295 38 L280 47 Q303 48 312 36Z" />
          <g
            stroke="#0c2927"
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M316 58L270 57 238 85 M323 64L350 92 379 59" />
            <path
              d="M271 111L237 150 171 137 M287 123L337 123 316 191"
              strokeWidth="22"
            />
            <path d="M172 135L160 151 M314 192L336 196" strokeWidth="12" />
          </g>
        </g>
      </svg>
      <b>
        7 days.
        <br />
        Get moving.
      </b>
      <small>A$25</small>
    </div>
  );
}
function Line({
  label,
  value,
  phase = 1,
}: {
  label: string;
  value: ReactNode;
  phase?: number;
}) {
  return (
    <div className={s.line} style={reveal(phase, 30)}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
function Frame({ i, p }: { i: number; p: number }) {
  const [Icon] = story[i];
  const step = (a: number) => ease((p - a) * 6);
  const action = (label: string, a = 0.6) => (
    <div className={s.action} style={reveal((p - a) * 6)}>
      {label}
      <ArrowRight />
      <MousePointer2
        style={{
          transform:
            "translate(" +
            (1 - step(a + 0.12)) * 45 +
            "%, " +
            (1 - step(a + 0.12)) * 40 +
            "%)",
        }}
      />
    </div>
  );
  const onPhone = i === 4;
  const score =
    i === 8 ? Math.round(19 + 25 * step(0.05) + 35 * step(0.53)) : 79;
  const booking = p >= 0.53;
  const bubble = (who: string, body: string, a: number, right = false) => (
    <div className={right ? s.out : s.in} style={reveal((p - a) * 7, 32)}>
      <small>{who}</small>
      {body}
    </div>
  );
  return (
    <div className={s.focus}>
      <div
        className={onPhone ? s.phone : s.panel}
        style={{
          ...reveal(p * 5, 8),
          transform:
            "perspective(60em) rotateY(" +
            (1 - step(0)) * 14 +
            "deg) translateY(" +
            (1 - step(0)) * 7 +
            "%)",
        }}
      >
        <div className={s.bar}>
          <span className={s.avatar} style={reveal(p * 5, 38)}>
            {i >= 5 && i < 10 ? "OM" : <Dumbbell />}
          </span>
          <div>
            <b>{i >= 5 && i < 10 ? person : studio}</b>
            <small>
              {
                [
                  "AI website import",
                  "Marketing profile",
                  "Private draft",
                  "Campaign preview",
                  "Sponsored",
                  "Meta lead form",
                  "WhatsApp",
                  "WhatsApp",
                  "Lead insights",
                  "WhatsApp",
                  "Studio overview",
                ][i]
              }
            </small>
          </div>
          <Badge icon={Icon} phase={p * 3} />
        </div>
        {i === 0 && (
          <>
            <div className={s.search}>
              <Globe />
              momentumfitness.example
            </div>
            <div className={s.scan}>
              <Line label="Location" value="Melbourne" phase={step(0.23)} />
              <Line label="Service" value="Group fitness" phase={step(0.38)} />
              <Line label="Offer" value={pass} phase={step(0.54)} />
              <div
                style={{
                  top: clamp((p - 0.12) * 1.45) * 100 + "%",
                  opacity: p < 0.81 ? 1 : 0,
                }}
              />
            </div>
          </>
        )}
        {i === 1 && (
          <>
            <Line label="Studio" value="Group fitness" />
            <Line
              label="Brand colours"
              value={
                <span className={s.palette}>
                  {["var(--brand)", "var(--accent)", "var(--ink)"].map(
                    (background, j) => (
                      <i
                        key={j}
                        style={{
                          background,
                          ...reveal((p - 0.1 - j * 0.08) * 5, 60),
                        }}
                      />
                    ),
                  )}
                </span>
              }
            />
            <Line label="Seven days" value="A$25" />
            {action("Confirm profile", 0.45)}
          </>
        )}
        {(i === 2 || i === 4) && (
          <>
            <Poster p={p} />
            <strong style={reveal((p - 0.2) * 5)}>{pass}</strong>
            {i === 2 ? (
              <Line label="First ad" value="Complimentary" phase={step(0.46)} />
            ) : (
              action("Enquire now", 0.43)
            )}
          </>
        )}
        {i === 3 && (
          <>
            <Line label="Audience" value="Melbourne · 18+" phase={step(0.08)} />
            <Line label="Daily budget" value="A$20" phase={step(0.22)} />
            <Line label="Schedule" value="7 days" phase={step(0.36)} />
            {action("Preview campaign", 0.55)}
          </>
        )}
        {i === 5 && (
          <>
            <Line label="Enquiry" value={pass} />
            <Line
              label="WhatsApp consent"
              value={
                <>
                  <Check /> Yes
                </>
              }
              phase={step(0.1)}
            />
            <Line label="Form" value="Submitted" phase={step(0.24)} />
            <div className={s.notice} style={reveal((p - 0.38) * 5)}>
              <Bell /> New lead received
            </div>
          </>
        )}
        {i === 6 && (
          <>
            {bubble("Olivia", "How much is the pass?", 0.08)}
            {bubble("AI assistant", "A$25 covers all seven days.", 0.43, true)}
            <Line label="Pricing enquiry" value="19 / 100" phase={step(0.66)} />
          </>
        )}
        {i === 7 && (
          <>
            <div className={s.clock}>
              <Clock3
                style={{ transform: "rotate(" + step(0.08) * 360 + "deg)" }}
              />
              4 hours later
            </div>
            {bubble(
              "AI follow-up",
              "Would you like today’s class times?",
              0.22,
              true,
            )}
            {bubble("Olivia", "What times are available today?", 0.56)}
          </>
        )}
        {i === 8 && (
          <>
            <div className={s.meter}>
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="51" />
                <circle
                  cx="60"
                  cy="60"
                  r="51"
                  pathLength="100"
                  strokeDasharray={score + " 100"}
                />
              </svg>
              <strong>{score}</strong>
            </div>
            <b className={s.signal}>
              {score >= 70
                ? "Ready to book"
                : booking
                  ? "Booking request"
                  : "Asked about availability"}
            </b>
            <div
              className={s.quote}
              style={reveal(booking ? (p - 0.53) * 8 : p * 8)}
            >
              {booking
                ? "“Yes, can I book today?”"
                : "“What times are available today?”"}
            </div>
          </>
        )}
        {i === 9 && (
          <>
            <div className={s.notice}>
              <Bell /> Ready · Follow-ups stopped
            </div>
            <Line
              label="Owner check"
              value="6 pm available"
              phase={step(0.18)}
            />
            {bubble(
              "Studio owner",
              "You’re booked for 6 pm, Olivia!",
              0.43,
              true,
            )}
          </>
        )}
        {i === 10 && (
          <>
            <Line
              label="Olivia Mitchell"
              value={
                <>
                  <Check /> Converted
                </>
              }
              phase={step(0.03)}
            />
            <div className={s.chart}>
              <div>
                <small>Conversions</small>
                <strong>{p > 0.29 ? 12 : 11}</strong>
              </div>
              {[34, 49, 39, 76, 61, 98].map((h, j) => (
                <i key={j} style={{ height: h * step(j * 0.04) + "%" }} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function WalkthroughFrame({
  time,
  film = false,
  still = false,
}: {
  time: number;
  film?: boolean;
  still?: boolean;
}) {
  const track = film ? movie : web;
  const i = track.slice(1).findIndex((end) => time < end);
  const index = i < 0 ? 0 : i;
  const length = track[index + 1] - track[index];
  const ending = film && time >= 68.25;
  const p = still
    ? 1
    : clamp((time - track[index]) / (film && index === 10 ? 2.25 : length));
  const [Icon, name, title, em, body] = story[index];
  const left = (film && index === 10 ? 68.25 : track[index + 1]) - time;
  const exit = still ? 1 : clamp(left / 0.29);
  return (
    <div className={s.stage} aria-hidden="true">
      <div className={s.orbit} />
      <div className={s.orbit2} />
      {ending ? (
        <div className={s.end} style={reveal((time - 68.25) * 1.8)}>
          <div className={s.logo}>
            <i />
            Campaignly.AI
          </div>
          <strong>
            Create better ads.
            <br />
            Follow up faster.
            <br />
            <em>Win more customers.</em>
          </strong>
          <div className={s.cta} style={reveal((time - 68.54) * 2)}>
            Create your first ad <ArrowRight />
          </div>
        </div>
      ) : (
        <>
          <div className={s.top}>
            <div className={s.logo}>
              <i />
              Campaignly.AI
            </div>
            <span>Illustrative demo</span>
          </div>
          <div
            className={s.layout}
            style={{
              opacity: exit,
              transform: "translateY(" + -2 * (1 - exit) + "%)",
            }}
          >
            <div className={s.copy}>
              <div className={s.eyebrow}>
                <Icon
                  style={{
                    transform: "rotate(" + (1 - ease(p * 5)) * -65 + "deg)",
                  }}
                />
                {String(index + 1).padStart(2, "0")} &nbsp; / &nbsp; {name}
              </div>
              <h3 style={reveal(p * 8)}>
                {title}
                <br />
                <em>{em}</em>
              </h3>
              <p style={reveal((p - 0.045) * 7)}>{body}</p>
            </div>
            <Frame i={index} p={p} />
          </div>
        </>
      )}
    </div>
  );
}

export default function WorkflowShowcase() {
  const root = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const chapter = web.slice(1).findIndex((end) => time < end);
  useEffect(() => {
    const el = root.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(motion.matches);
    let inView = false;
    const sync = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(el);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    if (!visible || reduced) return;
    let last = performance.now(),
      id: number;
    function frame(now: number) {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      setTime((t) => (t + dt) % web[web.length - 1]);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [visible, reduced]);
  return (
    <div
      className={s.player}
      role="group"
      aria-label="Campaignly product walkthrough"
    >
      <div className={s.screen} ref={root}>
        <WalkthroughFrame time={time} still={reduced} />
      </div>
      <Chapters chapter={chapter} setTime={setTime} />
    </div>
  );
}

// Only the scene changes per frame. Keep the navigation and focus stable.
const Chapters = memo(function Chapters({
  chapter,
  setTime,
}: {
  chapter: number;
  setTime: (value: number) => void;
}) {
  return (
    <div className={s.tabs}>
      {story.map(([Icon, name, title, em, body], j) => (
        <button
          key={name}
          type="button"
          aria-label={name + ". " + title + " " + em + " " + body}
          aria-current={chapter === j ? "step" : undefined}
          onClick={() => setTime(web[j] + 0.001)}
        >
          <Icon />
          {name}
        </button>
      ))}
    </div>
  );
});
