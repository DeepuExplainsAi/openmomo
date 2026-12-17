"use client";

import React from "react";
import { GiftIcon, PhoneIcon } from "./icons";

interface TopActionPillsProps {
  callActive: boolean;
  callTimer: string;
  showInviteDot: boolean;
  onToggleCall: () => void;
  onOpenInvite: () => void;
}

export function TopActionPills({
  callActive,
  callTimer,
  showInviteDot,
  onToggleCall,
  onOpenInvite,
}: TopActionPillsProps) {
  return (
    <div className="flex items-center gap-[10px]">
      <button
        type="button"
        onClick={onToggleCall}
        className={`flex h-[38px] items-center gap-[7px] rounded-full border px-4 text-[13px] font-medium text-white transition-colors cursor-pointer ${
          callActive
            ? "border-[#50AE3D]/50 bg-[#223A27] hover:bg-[#294730]"
            : "border-white/[0.06] bg-[#323232] hover:bg-[#3B3B3D]"
        }`}
      >
        <PhoneIcon size={14} color="#FFFFFF" />
        <span>{callActive ? callTimer : "Call"}</span>
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={onOpenInvite}
          className="flex h-[38px] items-center gap-[7px] rounded-full border border-white/[0.06] bg-[#323232] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#3B3B3D] cursor-pointer"
        >
          <GiftIcon size={15} color="#FFFFFF" />
          <span>Invite</span>
        </button>
        {showInviteDot && (
          <span className="pointer-events-none absolute -top-[1px] right-[2px] h-[8px] w-[8px] rounded-full border-[1.5px] border-[#181819] bg-[#4591F7]" />
        )}
      </div>
    </div>
  );
}
