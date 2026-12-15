"use client";

import { useEffect, useRef, useState } from "react";
import { Images, MessagesSquare, Sparkles, Timer } from "lucide-react";
import styles from "./marketing-readiness-preview.module.css";

const recommendations = [
  [Images, "Improve ad creative consistency"],
  [MessagesSquare, "Centralise customer enquiries"],
  [Timer, "Strengthen lead follow-ups"],
] as const;

const score = 72;
const duration = 5500;
const progress = (value: number) => Math.min(1, Math.max(0, value));
function reveal(value: number) {
  const opacity = 1 - (1 - progress(value)) ** 3;
  return { opacity, transform: "translateY(" + (1 - opacity) * 10 + "px)" };
}

export default function MarketingReadinessPreview() {
  const container = useRef<HTMLElement>(null);
  // The server-rendered card is readable even when JavaScript is unavailable.
  const [elapsed, setElapsed] = useState(duration);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || !("IntersectionObserver" in window)) return;
    let time = 0;
    let previous = 0;
    let frame = 0;
    let inView = false;
    function tick(now: number) {
      time = Math.min(duration, time + Math.max(0, now - previous));
      previous = now;
      setElapsed(time);
      if (time < duration) frame = requestAnimationFrame(tick);
      else cleanup();
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (motion.matches) {
        setElapsed(duration);
        cleanup();
      } else if (inView && !document.hidden && time < duration) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[entries.length - 1].intersectionRatio >= 0.25;
        sync();
      },
      { threshold: 0.25 },
    );
    function cleanup() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    }
    setElapsed(0);
    observer.observe(container.current!);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return cleanup;
  }, []);

  const fill = score * (1 - (1 - progress((elapsed - 1200) / 1800)) ** 2);
  const scan = progress((elapsed - 500) / 700);
  const glow = Math.sin(Math.PI * progress((elapsed - 5000) / 500));
  return (
    <aside
      className={styles.preview}
      ref={container}
      aria-label="Example marketing readiness scorecard"
    >
      <div className={styles.card} style={reveal(elapsed / 500)}>
        <header className={styles.header}>
          <span className={styles.icon}>
            <Sparkles size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <h3>Marketing readiness</h3>
            <p>Momentum Fitness</p>
          </div>
          <span className={styles.example}>Example</span>
        </header>
        <div
          className={styles.gauge}
          role="img"
          aria-label="Example score of 72 out of 100"
        >
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <linearGradient id="readiness-fill" x1="0" y1="1" x2="1" y2="0">
                <stop stopColor="var(--brand-dark)" />
                <stop offset=".56" stopColor="var(--brand)" />
                <stop offset="1" stopColor="#37baa5" />
              </linearGradient>
            </defs>
            <circle
              cx="100"
              cy="100"
              r="94"
              stroke="var(--brand)"
              strokeOpacity=".32"
              pathLength="120"
              strokeDasharray=".24 1.76"
              strokeWidth="5"
            />
            <g transform="rotate(-90 100 100)">
              <circle
                cx="100"
                cy="100"
                r="80"
                stroke="#dbece8"
                strokeWidth="13"
              />
              <circle
                cx="100"
                cy="100"
                r="80"
                stroke="url(#readiness-fill)"
                strokeWidth="13"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray={fill + " 100"}
              />
              <g transform={"rotate(" + fill * 3.6 + " 100 100)"}>
                <circle
                  cx="180"
                  cy="100"
                  r={11 + glow * 5}
                  fill="var(--brand)"
                  opacity=".13"
                />
                <circle
                  cx="180"
                  cy="100"
                  r="5.5"
                  fill="white"
                  stroke="var(--brand-dark)"
                  strokeWidth="2.5"
                />
              </g>
            </g>
          </svg>
          <div aria-hidden="true">
            <strong>{Math.floor(fill)}</strong>
            <span>out of 100</span>
          </div>
        </div>
        <p className={styles.status} style={reveal((elapsed - 3000) / 500)}>
          Room for improvement
        </p>
        <h4>Recommended next steps</h4>
        <ul>
          {recommendations.map(([Icon, text], i) => (
            <li key={text} style={reveal((elapsed - 3500 - i * 500) / 500)}>
              <span className={styles.recIcon}>
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
        {scan > 0 && scan < 1 && (
          <div
            className={styles.scan}
            style={{
              transform:
                "translateX(" + (scan * 440 - 120) + "%) skewX(-22deg)",
            }}
          />
        )}
      </div>
    </aside>
  );
}
