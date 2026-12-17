"use client";

import React from "react";
import type { IdeaItem } from "@/lib/types";
import { DotsHIcon, SidebarToggleIcon } from "./icons";

interface IdeasViewProps {
  ideas: IdeaItem[];
  refreshing: boolean;
  onToggleSidebar: () => void;
  onSelectIdea: (idea: IdeaItem) => void;
  onRefreshIdeas: () => void;
}

export function IdeasView({
  ideas,
  refreshing,
  onToggleSidebar,
  onSelectIdea,
  onRefreshIdeas,
}: IdeasViewProps) {
  const mainIdeas = ideas.filter((i) => i.section === "main");
  const shoppingIdeas = ideas.filter((i) => i.section === "shopping");

  const renderRow = (idea: IdeaItem) => (
    <button
      key={idea.id}
      type="button"
      onClick={() => onSelectIdea(idea)}
      className="group flex w-full items-start gap-[18px] rounded-[14px] p-2 -mx-2 text-left transition-colors hover:bg-[#202123] cursor-pointer"
    >
      <div className="mt-0.5 flex h-[42px] w-[42px] shrink-0 items-center justify-center">
        <img src={idea.icon} alt="" className="h-[40px] w-[40px] object-contain" />
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <span className="text-[15.5px] font-semibold leading-[21px] text-white group-hover:text-white">
          {idea.title}
        </span>
        <span className="text-[13.5px] leading-[20px] text-[#93969B]">
          {idea.description}
        </span>
      </div>
      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#93969B] group-hover:bg-[#28292B] group-hover:text-white">
        <DotsHIcon size={15} />
      </div>
    </button>
  );

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col items-center overflow-y-auto bg-[#181819] px-6 pt-[42px] pb-16">
      <button
        type="button"
        onClick={onToggleSidebar}
        className="absolute top-5 left-[22px] text-[#8C8E92] hover:text-white cursor-pointer"
        title="Toggle sidebar"
      >
        <SidebarToggleIcon size={18} />
      </button>

      <div className="flex w-full max-w-[720px] flex-col gap-7">
        <div className="mb-2 flex items-center justify-between">
          <h1 className="text-[34px] font-bold leading-[40px] tracking-[-0.02em] text-white">
            Ideas
          </h1>
          <button
            type="button"
            onClick={onRefreshIdeas}
            disabled={refreshing}
            className="h-[34px] rounded-full border border-[#343436] bg-[#28292B] px-4 text-[12.5px] font-medium text-[#E8E8EA] hover:bg-[#343638] disabled:opacity-50 cursor-pointer"
          >
            {refreshing ? "Scanning MEMORY.md..." : "Generate idea"}
          </button>
        </div>

        {mainIdeas.length === 0 && shoppingIdeas.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-[18px] border border-[#2B2B2D] bg-[#1D1E20] px-6 py-12 text-center">
            <span className="text-[15px] font-semibold text-white">No proactive ideas yet</span>
            <span className="max-w-[420px] text-[13px] leading-[19px] text-[#93969B]">
              As you add Goals, chat, or connect Composio tools, your companion will surface
              actionable suggestions here. Click Generate idea anytime to run a sweep.
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-6">{mainIdeas.map(renderRow)}</div>
        )}

        {shoppingIdeas.length > 0 && (
          <div className="mt-4 flex flex-col gap-5">
            <h2 className="text-[18px] font-semibold text-white">Shopping</h2>
            <div className="flex flex-col gap-5">{shoppingIdeas.map(renderRow)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
