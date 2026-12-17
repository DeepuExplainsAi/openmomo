"use client";

import React, { useState } from "react";
import type { GoalItem } from "@/lib/types";
import { DotsHIcon, PlusIcon, SidebarToggleIcon } from "./icons";

interface GoalsViewProps {
  goals: GoalItem[];
  onToggleSidebar: () => void;
  onToggleGoal: (goalId: string) => void;
  onCreateGoal: (title: string, description: string) => Promise<void>;
}

export function GoalsView({
  goals,
  onToggleSidebar,
  onToggleGoal,
  onCreateGoal,
}: GoalsViewProps) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateGoal(title.trim(), desc.trim());
    setTitle("");
    setDesc("");
    setAdding(false);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#181819]">
      {/* Sticky Top Bar */}
      <div className="relative flex h-[58px] w-full shrink-0 items-center justify-center border-b border-[#2B2B2D]">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="absolute top-5 left-[22px] text-[#8C8E92] hover:text-white cursor-pointer"
          title="Toggle sidebar"
        >
          <SidebarToggleIcon size={18} />
        </button>

        <div className="flex w-full max-w-[700px] items-center justify-between px-4">
          <h1 className="text-[23px] font-semibold tracking-[-0.015em] text-white">Goals</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              title="Add goal"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#28292B] text-white hover:bg-[#343638] cursor-pointer"
            >
              {adding ? <DotsHIcon size={16} /> : <PlusIcon size={16} />}
            </button>
          </div>
        </div>
      </div>

      {/* Checklist Stream */}
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 pt-[22px] pb-16">
        <div className="flex w-full max-w-[700px] flex-col gap-[22px]">
          {adding && (
            <form
              onSubmit={handleAdd}
              className="flex flex-col gap-2.5 rounded-[16px] border border-[#343436] bg-[#222325] p-4"
            >
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Goal title (e.g., Launch OpenMuse v1)"
                autoFocus
                className="rounded-[10px] bg-[#323232] px-3 py-2 text-[14px] text-white placeholder-[#8C8E92] outline-none"
              />
              <input
                type="text"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Context or status notes"
                className="rounded-[10px] bg-[#323232] px-3 py-2 text-[13px] text-white placeholder-[#8C8E92] outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="h-[32px] rounded-full bg-[#28292B] px-3.5 text-[12px] text-[#D4D4D8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-[32px] rounded-full bg-[#4591F7] px-4 text-[12px] font-semibold text-white cursor-pointer"
                >
                  Add Goal
                </button>
              </div>
            </form>
          )}

          {goals.length === 0 && !adding ? (
            <div className="flex flex-col items-center gap-2 rounded-[18px] border border-[#2B2B2D] bg-[#1D1E20] px-6 py-12 text-center">
              <span className="text-[15px] font-semibold text-white">No goals yet</span>
              <span className="max-w-[400px] text-[13px] leading-[19px] text-[#93969B]">
                Click the + button above or ask your companion in Chat to start tracking goals.
              </span>
            </div>
          ) : (
            goals.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onToggleGoal(g.id)}
              className="group flex w-full items-start gap-3.5 text-left cursor-pointer"
            >
              <div
                className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border-[1.6px] transition-colors ${
                  g.completed
                    ? "border-[#4591F7] bg-[#4591F7]"
                    : "border-[#6E7176] group-hover:border-white"
                }`}
              >
                {g.completed && (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path
                      d="m2.5 6.2 2.2 2.3 4.8-5"
                      stroke="#FFFFFF"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1">
                <span
                  className={`text-[15px] font-semibold leading-[20px] ${
                    g.completed ? "text-[#6E7176] line-through" : "text-white"
                  }`}
                >
                  {g.title}
                </span>
                <span className="text-[13.5px] leading-[19px] text-[#93969B]">
                  {g.description}
                </span>
              </div>
            </button>
          )))}
        </div>
      </div>
    </div>
  );
}
