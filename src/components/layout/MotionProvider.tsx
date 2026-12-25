"use client";

import { LazyMotion, MotionConfig } from "motion/react";

const loadMotionFeatures = () =>
  import("motion/react").then((mod) => mod.domMax);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
