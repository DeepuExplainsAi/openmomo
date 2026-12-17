"use client";

import React, { useEffect, useState } from "react";
import type { ChatThread } from "@/lib/types";
import { ChatIcon, SearchIcon } from "./icons";

interface GlobalSearchModalProps {
  threads: ChatThread[];
  onClose: () => void;
  onSelectThread: (threadId: string) => void;
}

/**
 * Global Search / Command Modal (Cmd+K)
 */
export function GlobalSearchModal({
  threads,
  onClose,
  onSelectThread,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const q = query.trim().toLowerCase();
  const filtered = threads.filter((t) => {
    if (!q) return true;
    const lastMsg = t.messages[t.messages.length - 1]?.content || "";
    return (
      t.title.toLowerCase().includes(q) ||
      lastMsg.toLowerCase().includes(q)
    );
  });

  const ordered = filtered;

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(ordered.length - 1, i + 1));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      }
      if (e.key === "Enter" && ordered[selectedIdx]) {
        onSelectThread(ordered[selectedIdx].id);
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ordered, selectedIdx, onClose, onSelectThread]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[668px] flex-col rounded-[20px] border border-[#343436] bg-[#181819] pb-4 shadow-[0_24px_64px_rgba(0,0,0,0.72)]"
      >
        <div className="flex h-[64px] items-center gap-3.5 border-b border-[#2B2B2D] px-6">
          <SearchIcon size={19} color="#8C8E92" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            autoFocus
            className="w-full bg-transparent text-[18px] text-white placeholder-[#8C8E92] outline-none"
          />
        </div>

        <div className="flex flex-col gap-1 px-3.5 pt-3.5">
          <span className="px-3 pb-1.5 text-[13px] font-medium text-[#93969B]">
            {q ? `Matches (${ordered.length})` : "Recents"}
          </span>

          {ordered.length === 0 ? (
            <div className="px-3 py-6 text-center text-[13.5px] text-[#6E7176]">
              No matching threads found.
            </div>
          ) : (
            ordered.map((t, idx) => {
              const last = t.messages[t.messages.length - 1]?.content || "";
              const sel = idx === selectedIdx;
              return (
                <button
                  key={t.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    onSelectThread(t.id);
                    onClose();
                  }}
                  className={`flex h-[60px] w-full items-center gap-3.5 rounded-[14px] px-3.5 text-left transition-colors cursor-pointer ${
                    sel ? "bg-[#28292B]" : "bg-transparent hover:bg-[#222325]"
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      sel ? "bg-[#343538]" : "bg-[#28292B]"
                    }`}
                  >
                    <ChatIcon size={18} color="#FFFFFF" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] font-medium leading-[20px] text-white">
                      {t.title}
                    </span>
                    <div className="flex items-center gap-1 text-[13px] leading-[18px] text-[#93969B]">
                      <span className="truncate">{last}</span>
                      <span className="shrink-0">· {t.updatedAt}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
