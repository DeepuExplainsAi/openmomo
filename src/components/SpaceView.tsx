"use client";

import React, { useState } from "react";
import type { SpaceItem } from "@/lib/types";
import { MicIcon } from "./icons";

interface SpaceViewProps {
  space: SpaceItem;
  refreshing: boolean;
  onRefresh: (spaceId: string, editPrompt?: string) => Promise<void>;
  onActionInChat: (prompt: string) => void;
}

export function SpaceView({
  space,
  refreshing,
  onRefresh,
  onActionInChat,
}: SpaceViewProps) {
  const [promptInput, setPromptInput] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || refreshing) return;
    const p = promptInput.trim();
    setPromptInput("");
    await onRefresh(space.id, p);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col justify-between overflow-y-auto bg-[#181819] px-14 pt-7 pb-5">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2B2B2D] pb-[18px]">
          <div className="flex items-center gap-3.5">
            <div className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] bg-[#28292B]">
              <img src={space.icon} alt="" className="h-[30px] w-[30px] object-contain" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-[24px] font-bold tracking-[-0.015em] text-white">
                {space.name}
              </h1>
              <span className="text-[13px] text-[#93969B]">{space.refreshedLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onRefresh(space.id)}
              disabled={refreshing}
              className="flex h-[36px] items-center rounded-full bg-[#4591F7] px-4 text-[13px] font-semibold text-white hover:bg-[#599DF8] disabled:opacity-60 cursor-pointer"
            >
              {refreshing ? "Refreshing..." : "Refresh now"}
            </button>
          </div>
        </div>

        {/* 3 KPI Cards */}
        <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
          {space.kpis.map((k, idx) => (
            <div
              key={idx}
              className={`flex flex-col gap-1.5 rounded-[18px] bg-[#28292B] p-5 ${
                k.accent === "blue" ? "border border-[#4591F7]/40" : ""
              }`}
            >
              <span
                className={`text-[12px] font-medium ${
                  k.accent === "blue" ? "text-[#8FC0FF]" : "text-[#93969B]"
                }`}
              >
                {k.label}
              </span>
              <span
                className={`text-[34px] font-bold leading-[40px] ${
                  k.accent === "blue" ? "text-[#4591F7]" : "text-white"
                }`}
              >
                {k.value}
              </span>
              <span
                className={`text-[12px] ${
                  k.accent === "green" ? "text-[#50AE3D]" : "text-[#93969B]"
                }`}
              >
                {k.note}
              </span>
            </div>
          ))}
        </div>

        {/* 2-Column Interactive Widgets */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="flex flex-col gap-3.5 rounded-[18px] bg-[#28292B] p-[22px] lg:col-span-3">
            <span className="text-[16px] font-semibold text-white">
              Needs Your Input ({space.needsInput.length})
            </span>
            <div className="flex flex-col gap-3">
              {space.needsInput.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-[12px] bg-[#1E1F21] p-3.5"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-medium text-white">{item.title}</span>
                    <span className="text-[12px] text-[#93969B]">{item.subtitle}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onActionInChat(`Help me with: ${item.title} (${item.subtitle})`)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-medium text-white cursor-pointer ${
                      item.accent === "blue"
                        ? "bg-[#4591F7] font-semibold hover:bg-[#599DF8]"
                        : "bg-[#424345] hover:bg-[#525356]"
                    }`}
                  >
                    {item.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3.5 rounded-[18px] bg-[#28292B] p-[22px] lg:col-span-2">
            <span className="text-[16px] font-semibold text-white">Deadlines &amp; Radar</span>
            <div className="flex flex-col gap-3">
              {space.radar.map((r, i) => (
                <div
                  key={i}
                  className={`flex items-start justify-between gap-3 ${
                    i < space.radar.length - 1 ? "border-b border-[#2B2B2D] pb-3" : ""
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-medium text-white">{r.title}</span>
                    <span className="text-[12px] text-[#93969B]">{r.subtitle}</span>
                  </div>
                  <span
                    className={`shrink-0 text-[12px] ${
                      r.tone === "blue"
                        ? "text-[#4591F7]"
                        : r.tone === "amber"
                          ? "text-[#E5AE2B]"
                          : "text-[#93969B]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {r.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Floating Space Edit Bar */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 flex h-[48px] w-full max-w-[680px] items-center justify-between self-center rounded-full border border-white/[0.06] bg-[#323232] pr-4 pl-5"
      >
        <input
          type="text"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={`Ask your companion to edit layout, add a widget, or update ${space.name}...`}
          className="flex-1 bg-transparent text-[14px] text-white placeholder-[#8C8E92] outline-none"
        />
        <button type="submit" className="text-[#D4D4D8] hover:text-white cursor-pointer">
          <MicIcon size={17} />
        </button>
      </form>
    </div>
  );
}
