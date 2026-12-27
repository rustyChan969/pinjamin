"use client";

import { m, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export type MascotMood =
  | "idle"
  | "typing"
  | "otp"
  | "loading"
  | "error"
  | "nim"
  | "success";

export interface MascotEyesProps {
  mood: MascotMood;
  lookX?: number;
  lookY?: number;
  className?: string;
}

const PUPIL_SPRING = {
  type: "spring" as const,
  stiffness: 260,
  damping: 22,
};

const BROW_SPRING = {
  type: "spring" as const,
  stiffness: 300,
  damping: 24,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function MascotEyes({
  mood,
  lookX = 0,
  lookY = 0,
  className,
}: MascotEyesProps) {
  const prefersReducedMotion = useReducedMotion();

  const clampedX = clamp(lookX, -1, 1);
  const clampedY = clamp(lookY, -1, 1);

  const pupilOffsetX = prefersReducedMotion
    ? 0
    : mood === "loading"
      ? 0
      : mood === "error"
        ? 0
        : clampedX * 13;

  const pupilOffsetY = prefersReducedMotion
    ? 0
    : mood === "loading"
      ? -9
      : mood === "otp" || mood === "typing" || mood === "nim"
        ? 9 + clampedY * 4
        : mood === "error"
          ? 5
          : 4 + clampedY * 5;

  const leftBrowRotate =
    mood === "error"
      ? 14
      : mood === "nim" || mood === "success"
        ? -12
        : mood === "otp"
          ? 2
          : -8;

  const rightBrowRotate =
    mood === "error"
      ? -14
      : mood === "nim" || mood === "success"
        ? 12
        : mood === "otp"
          ? -2
          : 8;

  const browOffsetY =
    mood === "error"
      ? 7
      : mood === "nim" || mood === "success"
        ? -5
        : mood === "loading"
          ? -4
          : 0;

  const showErrorSquint = mood === "error";
  const showSuccessEyes = mood === "success";
  const shouldBlink =
    !prefersReducedMotion &&
    (mood === "idle" || mood === "typing" || mood === "nim");

  return (
    <m.div
      aria-hidden="true"
      animate={
        !prefersReducedMotion && mood === "error"
          ? { x: [0, -6, 6, -4, 4, 0] }
          : { x: 0 }
      }
      transition={{ duration: 0.34 }}
      className={cn("select-none", className)}
    >
      <svg
        viewBox="0 0 320 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-auto w-full"
      >
        {/* Bayangan lembut di belakang mata agar menyatu di atas Royal Blue */}
        <ellipse
          cx="160"
          cy="144"
          rx="124"
          ry="62"
          fill="var(--mascot-shadow)"
          fillOpacity="0.45"
        />

        {/* Jambul kecil playful di tengah atas (flat vector tanpa outline) */}
        <m.g
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  rotate: mood === "success" || mood === "nim" ? 6 : 0,
                  y: mood === "loading" ? -3 : 0,
                }
          }
          transition={BROW_SPRING}
          style={{ transformOrigin: "160px 44px" }}
        >
          <path
            d="M150 42C144 26 158 14 170 20C178 24 178 33 172 37C181 36 188 44 184 52C179 60 163 60 155 53C152 50 151 46 150 42Z"
            fill="var(--mascot-tuft)"
          />
        </m.g>

        {/* Alis kiri (kapsul tumpul lembut tanpa garis hitam) */}
        <m.g
          animate={{
            rotate: leftBrowRotate,
            y: browOffsetY,
          }}
          transition={BROW_SPRING}
          style={{ transformOrigin: "102px 58px" }}
        >
          <rect
            x="66"
            y="50"
            width="68"
            height="14"
            rx="7"
            fill="var(--mascot-brow)"
          />
        </m.g>

        {/* Alis kanan */}
        <m.g
          animate={{
            rotate: rightBrowRotate,
            y: browOffsetY,
          }}
          transition={BROW_SPRING}
          style={{ transformOrigin: "218px 58px" }}
        >
          <rect
            x="186"
            y="50"
            width="68"
            height="14"
            rx="7"
            fill="var(--mascot-brow)"
          />
        </m.g>

        {/* Mata kiri & kanan (bola mata besar flat tanpa outline hitam) */}
        <g className={cn(shouldBlink && "mascot-blink")}>
          {/* Mata kiri */}
          <g transform="rotate(-4 106 132)">
            <ellipse
              cx="106"
              cy="132"
              rx="56"
              ry="62"
              fill="var(--mascot-sclera)"
            />
            {showSuccessEyes ? (
              <path
                d="M78 134C86 116 126 116 134 134"
                stroke="var(--mascot-pupil)"
                strokeWidth="11"
                strokeLinecap="round"
              />
            ) : (
              <m.g
                animate={{ x: pupilOffsetX, y: pupilOffsetY }}
                transition={PUPIL_SPRING}
              >
                <circle cx="109" cy="134" r="32" fill="var(--mascot-iris)" />
                <circle cx="109" cy="134" r="22" fill="var(--mascot-pupil)" />
                <circle cx="101" cy="125" r="6.5" fill="var(--mascot-sclera)" />
                <circle cx="117" cy="142" r="3" fill="var(--mascot-sclera)" />
              </m.g>
            )}
          </g>

          {/* Mata kanan */}
          <g transform="rotate(4 214 132)">
            <ellipse
              cx="214"
              cy="132"
              rx="56"
              ry="62"
              fill="var(--mascot-sclera)"
            />
            {showSuccessEyes ? (
              <path
                d="M186 134C194 116 234 116 242 134"
                stroke="var(--mascot-pupil)"
                strokeWidth="11"
                strokeLinecap="round"
              />
            ) : (
              <m.g
                animate={{ x: pupilOffsetX, y: pupilOffsetY }}
                transition={PUPIL_SPRING}
              >
                <circle cx="211" cy="134" r="32" fill="var(--mascot-iris)" />
                <circle cx="211" cy="134" r="22" fill="var(--mascot-pupil)" />
                <circle cx="203" cy="125" r="6.5" fill="var(--mascot-sclera)" />
                <circle cx="219" cy="142" r="3" fill="var(--mascot-sclera)" />
              </m.g>
            )}
          </g>

          {/* Kelopak bawah menyipit lembut saat error (flat Royal Blue tanpa outline) */}
          <m.path
            d="M44 172C88 156 132 162 160 172C188 162 232 156 276 172V210H44V172Z"
            fill="var(--blue-primary)"
            initial={false}
            animate={{
              y: showErrorSquint ? 0 : 42,
              opacity: showErrorSquint ? 1 : 0,
            }}
            transition={BROW_SPRING}
          />
        </g>

        {/* Paruh / hidung amber mungil di antara kedua mata */}
        <path
          d="M148 175C148 167 172 167 172 175C172 184 165 196 160 196C155 196 148 184 148 175Z"
          fill="var(--mascot-beak)"
        />
      </svg>
    </m.div>
  );
}
