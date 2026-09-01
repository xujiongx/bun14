"use client";

import type { ReactNode } from "react";
import { ParticleScroll } from "@/components/canvasui/ParticleScroll";

/** 全站 Particle Scroll：向下滚动时页面在分界线处聚合成形，下方化为沙粒。 */
export function EffectShell({ children }: { children: ReactNode }) {
  return (
    <ParticleScroll
      className="h-dvh w-full flex-1"
      style={{ height: "100dvh", width: "100%" }}
      point={0.68}
      band={420}
      density={2}
      size={1.25}
      spread={220}
      gravity={0.35}
      drift={0.7}
      swirl={60}
      stagger={0.7}
      fade={0.85}
      settle={1.2}
      smoothing={0.6}
    >
      {children}
    </ParticleScroll>
  );
}
