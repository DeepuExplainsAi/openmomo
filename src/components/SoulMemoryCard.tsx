"use client";

import React from "react";
import { GrainGradient } from "@paper-design/shaders-react";
import { HeartIcon } from "./icons";

interface SoulMemoryCardProps {
  variant: "soul" | "memory";
  title?: string;
  subtitle?: string;
  dateLabel?: string;
  onClick?: () => void;
}

/**
 * Exact exported Paper component using @paper-design/shaders-react GrainGradient
 * for the crimson SOUL and cobalt MEMORY identity cards.
 */
export function SoulMemoryCard({
  variant,
  title = variant === "soul" ? "SOUL" : "MEMORY",
  subtitle = "ACCESS WITH CARE",
  dateLabel = variant === "soul" ? "12.13.26" : "12.14.26",
  onClick,
}: SoulMemoryCardProps) {
  const isSoul = variant === "soul";
  const colors = isSoul
    ? ["#B83742", "#7E1B24", "#C4535B", "#541118"]
    : ["#3641B3", "#7BB4D4", "#262E8C", "#4D6BC2"];
  const colorBack = isSoul ? "#5C141C" : "#1E2578";
  const heartColor = isSoul ? "rgba(255,212,216,0.75)" : "rgba(210,224,255,0.75)";

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative h-[170px] w-[158px] shrink-0 overflow-hidden rounded-[20px] text-left transition-transform duration-150 hover:scale-[1.02] active:scale-[0.99] cursor-pointer"
      style={{ backgroundColor: colorBack }}
    >
      <div className="pointer-events-none absolute inset-0">
        <GrainGradient
          width={158}
          height={170}
          colors={colors}
          colorBack={colorBack}
          shape={isSoul ? "wave" : "sphere"}
          softness={0.72}
          intensity={0.62}
          noise={0.34}
          scale={1.15}
          rotation={isSoul ? -28 : 20}
          offsetX={isSoul ? 0.1 : -0.15}
          offsetY={isSoul ? 0.1 : 0.22}
          speed={0.18}
          frame={isSoul ? 1200 : 2800}
          style={{ width: "100%", height: "100%" }}
        />
      </div>

      <div className="relative z-10 flex h-full w-full flex-col justify-between p-4">
        <div className="flex flex-col gap-1">
          <span className="text-[18px] font-bold leading-[22px] tracking-[0.01em] text-white">
            {title}
          </span>
          <span className="text-[10px] font-medium leading-[14px] tracking-[0.06em] text-white/80">
            {subtitle}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span
            className="text-[14px] font-normal leading-[18px] tracking-[0.04em] text-white/90"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {dateLabel}
          </span>
          <HeartIcon size={18} color={heartColor} filled />
        </div>
      </div>
    </button>
  );
}
