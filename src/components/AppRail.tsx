"use client";

import React from "react";
import type { CompanionProfile, NavView, SpaceItem } from "@/lib/types";
import {
  ChatIcon,
  CreateSpaceIcon,
  FeedIcon,
  GoalsIcon,
  IdeasIcon,
  LibraryIcon,
  MenuEqIcon,
  SearchIcon,
} from "./icons";

interface AppRailProps {
  companion: CompanionProfile;
  activeNav: NavView;
  activeSpaceId: string | null;
  spaces: SpaceItem[];
  onSelectNav: (nav: NavView) => void;
  onOpenSearch: () => void;
  onToggleInspector: () => void;
  onSelectSpace: (spaceId: string) => void;
  onOpenCreateSpace: () => void;
}

export function AppRail({
  companion,
  activeNav,
  activeSpaceId,
  spaces,
  onSelectNav,
  onOpenSearch,
  onToggleInspector,
  onSelectSpace,
  onOpenCreateSpace,
}: AppRailProps) {
  const navItems: { id: NavView | "search"; label: string; icon: React.ReactNode; onClick: () => void }[] = [
    { id: "chat", label: "Chat", icon: <ChatIcon size={20} />, onClick: () => onSelectNav("chat") },
    { id: "search", label: "Search (⌘K)", icon: <SearchIcon size={20} />, onClick: onOpenSearch },
    { id: "feed", label: "Feed", icon: <FeedIcon size={20} />, onClick: () => onSelectNav("feed") },
    { id: "ideas", label: "Ideas", icon: <IdeasIcon size={20} />, onClick: () => onSelectNav("ideas") },
    { id: "goals", label: "Goals", icon: <GoalsIcon size={20} />, onClick: () => onSelectNav("goals") },
    { id: "library", label: "Library", icon: <LibraryIcon size={20} />, onClick: () => onSelectNav("library") },
  ];

  const pinnedSpaces = spaces.filter((s) => s.pinned);

  return (
    <aside
      aria-label="Primary navigation"
      className="relative z-20 flex h-full w-[60px] shrink-0 flex-col items-center justify-between border-r border-[#2B2B2D] bg-[#181819] pt-4 pb-4 select-none"
    >
      <div className="flex w-full flex-col items-center">
        {/* Companion Avatar with exact hover tooltip */}
        <div className="group relative mb-10">
          <button
            type="button"
            onClick={onToggleInspector}
            title={companion.name}
            className="h-[36px] w-[36px] overflow-hidden rounded-full border border-white/10 bg-black transition-transform hover:scale-105 cursor-pointer"
          >
            <img
              src={companion.avatarUrl}
              alt={companion.name}
              className="h-full w-full object-cover"
            />
          </button>
          <div className="pointer-events-none absolute top-1 left-[48px] z-50 whitespace-nowrap rounded-[8px] border border-[#3A3A3D] bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-opacity group-hover:opacity-100">
            {companion.name}
          </div>
        </div>

        {/* Core 6 Nav Icons */}
        <nav className="flex flex-col items-center gap-[14px]">
          {navItems.map((item) => {
            const isActive = item.id !== "search" && activeNav === item.id;
            return (
              <div key={item.id} className="group relative">
                <button
                  type="button"
                  onClick={item.onClick}
                  className={`flex h-[38px] w-[38px] items-center justify-center rounded-full transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#28292B] text-white"
                      : "text-[#D4D4D8] hover:bg-[#222325] hover:text-white"
                  }`}
                >
                  {item.icon}
                </button>
                <div className="pointer-events-none absolute top-1.5 left-[48px] z-50 whitespace-nowrap rounded-[8px] border border-[#3A3A3D] bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-opacity group-hover:opacity-100">
                  {item.label}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="my-[18px] h-px w-[22px] bg-[#2B2B2D]" />

        {/* Pinned Spaces + Create a Space */}
        <div className="flex flex-col items-center gap-[14px]">
          {pinnedSpaces.map((sp) => {
            const isActive = activeNav === "space" && activeSpaceId === sp.id;
            return (
              <div key={sp.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelectSpace(sp.id)}
                  className={`flex h-[38px] w-[38px] items-center justify-center rounded-full transition-colors cursor-pointer ${
                    isActive ? "bg-[#28292B]" : "hover:bg-[#222325]"
                  }`}
                >
                  <img
                    src={sp.icon}
                    alt={sp.name}
                    className="h-[24px] w-[24px] object-contain"
                  />
                </button>
                <div className="pointer-events-none absolute top-1.5 left-[48px] z-50 whitespace-nowrap rounded-[8px] border border-[#3A3A3D] bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-opacity group-hover:opacity-100">
                  {sp.name}
                </div>
              </div>
            );
          })}

          <div className="group relative">
            <button
              type="button"
              onClick={onOpenCreateSpace}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-[#E4E4E7] transition-colors hover:bg-[#28292B] hover:text-white cursor-pointer"
            >
              <CreateSpaceIcon size={20} />
            </button>
            <div className="pointer-events-none absolute top-1 left-[48px] z-50 whitespace-nowrap rounded-[10px] border border-[#3A3A3D] bg-[#2C2C2E] px-3 py-1.5 text-[13px] font-normal text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-opacity group-hover:opacity-100">
              Create a space
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Settings '=' Button */}
      <div className="group relative">
        <button
          type="button"
          onClick={() => onSelectNav("settings")}
          className={`flex h-[36px] w-[36px] items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeNav === "settings"
              ? "bg-[#28292B] text-white"
              : "text-[#D4D4D8] hover:bg-[#222325] hover:text-white"
          }`}
        >
          <MenuEqIcon size={18} />
        </button>
        <div className="pointer-events-none absolute bottom-1 left-[48px] z-50 whitespace-nowrap rounded-[8px] border border-[#3A3A3D] bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-opacity group-hover:opacity-100">
          Settings &amp; Runtime
        </div>
      </div>
    </aside>
  );
}
