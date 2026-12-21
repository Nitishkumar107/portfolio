"use client";

import { useEffect, useRef } from "react";

export type AvatarState =
  | "idle"
  | "listening"
  | "hearing"
  | "thinking"
  | "speaking";

/**
 * A stylised talking face for the AI twin (an illustration, not a likeness).
 * Zero GPU: the mouth follows the audio level of the twin's voice, the eyes blink at
 * random intervals, and listening/thinking have their own poses. Animated through CSS
 * variables in a requestAnimationFrame loop, so React never re-renders per frame.
 */
export function TwinAvatar({
  state,
  readLevel,
  size = 112,
}: {
  state: AvatarState;
  readLevel: () => number;
  size?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let frame = 0;
    let mouth = 0;
    let glow = 0;
    let nextBlink = performance.now() + 2000;
    let blinkUntil = 0;
    const tick = (now: number) => {
      const el = ref.current;
      if (el) {
        // speech RMS is small (~0.02-0.3): a square-root curve gives the mouth a natural range
        const level = Math.min(1, Math.sqrt(Math.max(0, readLevel())) * 1.8);
        const speaking = stateRef.current === "speaking";
        // fast attack, slower release: reads like syllables instead of jitter
        const target = speaking ? level : 0;
        mouth += (target - mouth) * (target > mouth ? 0.55 : 0.2);
        glow += (level - glow) * 0.2;
        if (now > nextBlink) {
          blinkUntil = now + 130;
          nextBlink = now + 2500 + Math.random() * 3500;
        }
        el.style.setProperty("--mouth", (0.12 + mouth * 1.1).toFixed(3));
        el.style.setProperty("--blink", now < blinkUntil ? "0.1" : "1");
        el.style.setProperty("--glow", glow.toFixed(3));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [readLevel]);

  const look =
    state === "thinking"
      ? "translate(3px,-4px)"
      : state === "hearing"
        ? "translate(0,-1px)"
        : "none";
  const fill = (id: string) => `url(#${id})`;

  return (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`AI twin is ${state === "idle" ? "ready" : state}`}
      style={
        {
          "--mouth": 0.12,
          "--blink": 1,
          "--glow": 0,
          overflow: "visible",
        } as React.CSSProperties
      }
    >
      <defs>
        <radialGradient id="twin-face" cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="60%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#6d28d9" />
        </radialGradient>
        <radialGradient id="twin-glow" r="50%">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* glow follows the voice level (caller's mic while listening, the twin while speaking) */}
      <circle
        cx="60"
        cy="60"
        r="60"
        fill={fill("twin-glow")}
        style={{
          transform: "scale(calc(1 + var(--glow) * 0.35))",
          transformOrigin: "60px 60px",
        }}
      />
      <circle cx="60" cy="60" r="44" fill={fill("twin-face")} />
      {/* soft highlight */}
      <ellipse cx="46" cy="40" rx="14" ry="8" fill="#fff" opacity="0.18" />

      <g style={{ transform: look, transition: "transform 300ms ease" }}>
        {[46, 74].map((cx) => (
          <ellipse
            key={cx}
            cx={cx}
            cy="54"
            rx="5"
            ry="6.5"
            fill="#1e1b4b"
            style={{
              transform: "scaleY(var(--blink))",
              transformOrigin: `${cx}px 54px`,
              transformBox: "view-box",
            }}
          />
        ))}
      </g>

      {state === "speaking" ? (
        <ellipse
          cx="60"
          cy="76"
          rx="10"
          ry="7"
          fill="#1e1b4b"
          style={{
            transform: "scaleY(var(--mouth))",
            transformOrigin: "60px 76px",
            transformBox: "view-box",
          }}
        />
      ) : (
        <path
          d={
            state === "thinking" ? "M52 77 Q60 75 68 77" : "M50 74 Q60 82 70 74"
          }
          fill="none"
          stroke="#1e1b4b"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}

      {state === "thinking" && (
        <g fill="#c4b5fd">
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={92 + i * 8}
              cy={24 - i * 4}
              r={2 + i}
              className="animate-pulse"
              style={{ animationDelay: `${i * 200}ms` }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
