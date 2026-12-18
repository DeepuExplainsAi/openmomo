"use client";

import React, { useState } from "react";
import type { FeedItem } from "@/lib/types";
import {
  ChatIcon,
  DotsHIcon,
  HeartIcon,
  PencilIcon,
  SidebarToggleIcon,
} from "./icons";

interface FeedViewProps {
  feedPrompt: string;
  items: FeedItem[];
  generating: boolean;
  onToggleSidebar: () => void;
  onEditPrompt: () => void;
  onGenerate: () => void;
  onToggleLike: (id: string) => void;
  onDiscuss: (item: FeedItem) => void;
}

export function FeedView({
  feedPrompt,
  items,
  generating,
  onToggleSidebar,
  onEditPrompt,
  onGenerate,
  onToggleLike,
  onDiscuss,
}: FeedViewProps) {
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#181819]">
      {/* Sticky Top Header */}
      <div className="relative flex h-[58px] w-full shrink-0 items-center justify-center border-b border-[#2B2B2D]">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="absolute top-5 left-[22px] text-[#8C8E92] hover:text-white cursor-pointer"
          title="Toggle sidebar"
        >
          <SidebarToggleIcon size={18} />
        </button>
        <div className="flex w-full max-w-[700px] items-center px-4">
          <h1 className="text-[23px] font-semibold tracking-[-0.015em] text-white">Feed</h1>
        </div>
      </div>

      {/* Scrollable Feed Column */}
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 pb-16">
        <div className="flex w-full max-w-[700px] flex-col gap-9">
          {/* YOUR FEED PROMPT Card (#343638, Exact 1:1) */}
          <div className="flex w-full flex-col gap-3.5 rounded-t-[14px] rounded-b-[20px] bg-[#343638] px-[22px] py-[18px]">
            <span className="text-[11px] font-semibold tracking-[0.06em] text-[#93969B]">
              YOUR FEED PROMPT
            </span>
            <p className="text-[15px] leading-[22px] text-[#F2F2F4]">{feedPrompt}</p>
            <div className="flex items-center justify-end gap-2.5 pt-1.5">
              <button
                type="button"
                onClick={onEditPrompt}
                className="flex h-[34px] items-center gap-1.5 rounded-full bg-[#4D4E50] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#5B5C5F] cursor-pointer"
              >
                <PencilIcon size={13} />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={onGenerate}
                disabled={generating}
                className="flex h-[34px] items-center justify-center rounded-full bg-[#4591F7] px-[18px] text-[13px] font-semibold text-white transition-colors hover:bg-[#599DF8] disabled:opacity-60 cursor-pointer"
              >
                {generating ? "Generating..." : "Generate"}
              </button>
            </div>
          </div>

          {/* Feed Items */}
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[18px] border border-[#2B2B2D] bg-[#1D1E20] px-6 py-12 text-center">
              <span className="text-[15px] font-semibold text-white">Your Feed is empty</span>
              <span className="max-w-[400px] text-[13px] leading-[19px] text-[#93969B]">
                Edit your Feed prompt above and click Generate to curate fresh stories with Meta
                OpenMomo Native 1.3.
              </span>
            </div>
          ) : (
            items.map((item) => (
            <article
              key={item.id}
              className="relative flex items-start gap-4 md:-ml-[56px] md:w-[calc(100%+56px)]"
            >
              <div className="mt-0.5 flex h-[40px] w-[40px] shrink-0 items-center justify-center">
                <img
                  src={item.icon}
                  alt=""
                  className="h-[38px] w-[38px] object-contain"
                />
              </div>

              <div className="flex flex-1 flex-col gap-2.5">
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-[16px] font-semibold leading-[22px] text-white">
                    {item.title}
                  </h2>
                  <div className="relative flex shrink-0 items-center gap-3">
                    <span className="text-[13px] text-[#93969B]">{item.timeAgo}</span>
                    <button
                      type="button"
                      onClick={() => setMenuOpenId(menuOpenId === item.id ? null : item.id)}
                      className="text-[#93969B] hover:text-white cursor-pointer"
                    >
                      <DotsHIcon size={15} />
                    </button>
                    {menuOpenId === item.id && (
                      <div className="absolute top-6 right-0 z-20 w-[180px] rounded-[12px] border border-[#343436] bg-[#28292B] p-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpenId(null);
                            onDiscuss(item);
                          }}
                          className="w-full rounded-[8px] px-3 py-1.5 text-left text-[13px] text-white hover:bg-[#343638] cursor-pointer"
                        >
                          Discuss in Side Chat
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-[14.5px] leading-[21px] text-[#E8E8EA]">
                  {(() => {
                    let safeHref = "#";
                    try {
                      const u = new URL(item.linkUrl);
                      if (u.protocol === "https:" || u.protocol === "http:") {
                        safeHref = u.toString();
                      }
                    } catch {
                      safeHref = "#";
                    }
                    return safeHref === "#" ? (
                      <span className="text-[#4591F7]">{item.linkLabel}</span>
                    ) : (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#4591F7] hover:underline"
                      >
                        {item.linkLabel}
                      </a>
                    );
                  })()}
                  {item.bodyAfterLink}
                  {item.codeSnippet && (
                    <code
                      className="mx-1 rounded bg-[#28292B] px-1.5 py-0.5 text-[13px] text-white"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {item.codeSnippet}
                    </code>
                  )}
                  {item.bodyAfterCode || ""}
                </p>

                {item.previewImage && (
                  <div className="mt-0.5 max-w-[368px] overflow-hidden rounded-[14px] border border-white/[0.08]">
                    <img
                      src={item.previewImage}
                      alt={item.title}
                      className="h-auto w-full object-cover"
                    />
                  </div>
                )}

                <div className="flex items-center gap-5 pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleLike(item.id)}
                    className="flex items-center gap-1.5 text-[#D4D4D8] transition-colors hover:text-white cursor-pointer"
                  >
                    <HeartIcon
                      size={17}
                      color={item.liked ? "#E5484D" : "#D4D4D8"}
                      filled={item.liked}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDiscuss(item)}
                    className="flex items-center gap-[7px] text-[13px] font-medium text-[#E8E8EA] transition-colors hover:text-white cursor-pointer"
                  >
                    <ChatIcon size={16} color="#D4D4D8" />
                    <span>Discuss</span>
                  </button>
                </div>
              </div>
            </article>
          )))}
        </div>
      </div>
    </div>
  );
}
