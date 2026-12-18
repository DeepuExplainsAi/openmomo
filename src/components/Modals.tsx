"use client";

import React, { useState } from "react";
import { GrainGradient } from "@paper-design/shaders-react";
import type { CompanionProfile, IdeaItem } from "@/lib/types";
// Offline voice presets (spec §4.2) — installed voice packs from Settings → Offline Voice.
const OFFLINE_VOICE_PRESETS = [
  { id: "local-piper-en-us-amy", name: "Amy (Local)", vibe: "Warm, calm offline TTS" },
  { id: "local-piper-en-us-ryan", name: "Ryan (Local)", vibe: "Clear co-host offline TTS" },
  { id: "local-sherpa-en", name: "Sherpa EN (Local)", vibe: "Compact offline voice" },
  { id: "local-whisper-base-en", name: "Whisper STT (Local)", vibe: "Offline transcription pack" },
] as const;
import { CloseIcon } from "./icons";

/* ==========================================================================
   1. OpenClaw Workspace Editor Modal (SOUL.md / MEMORY.md / HEARTBEAT.md)
   ========================================================================== */
export function WorkspaceEditorModal({
  kind,
  initialContent,
  updatedAt,
  onClose,
  onSave,
}: {
  kind: "soul" | "memory" | "heartbeat";
  initialContent: string;
  updatedAt: string;
  onClose: () => void;
  onSave: (content: string) => Promise<void>;
}) {
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);

  const isSoul = kind === "soul";
  const isMemory = kind === "memory";
  const colors = isSoul
    ? ["#B83742", "#7E1B24", "#C4535B", "#541118"]
    : isMemory
      ? ["#3641B3", "#7BB4D4", "#262E8C", "#4D6BC2"]
      : ["#236B3F", "#50AE3D", "#153D26", "#2E8A57"];
  const colorBack = isSoul ? "#5C141C" : isMemory ? "#1E2578" : "#122B1C";

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(content);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[680px] w-full max-w-[620px] flex-col overflow-hidden rounded-[22px] border border-[#343436] bg-[#181819] shadow-2xl"
      >
        <div
          className="relative flex h-[116px] shrink-0 items-end justify-between overflow-hidden p-6"
          style={{ backgroundColor: colorBack }}
        >
          <div className="pointer-events-none absolute inset-0">
            <GrainGradient
              width={620}
              height={116}
              colors={colors}
              colorBack={colorBack}
              shape={isSoul ? "wave" : "sphere"}
              softness={0.72}
              intensity={0.62}
              noise={0.34}
              scale={1.15}
              speed={0.15}
              style={{ width: "100%", height: "100%" }}
            />
          </div>
          <div className="relative z-10 flex flex-col gap-1">
            <span className="text-[10px] font-semibold tracking-[0.08em] text-white/80">
              ACCESS WITH CARE · UPDATED {updatedAt}
            </span>
            <h2 className="text-[26px] font-bold leading-[30px] text-white">
              {kind.toUpperCase()}.md
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55 cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 p-6">
          <div
            className={`rounded-[12px] border p-3.5 text-[12.5px] leading-[18px] ${
              isSoul
                ? "border-[#AA303A]/40 bg-[#AA303A]/15 text-[#F3B4B9]"
                : isMemory
                  ? "border-[#4591F7]/40 bg-[#4591F7]/12 text-[#B7D5FF]"
                  : "border-[#50AE3D]/40 bg-[#50AE3D]/12 text-[#A8EB9B]"
            }`}
          >
            {isSoul
              ? "Edits to SOUL.md directly shape your companion's voice, autonomy boundaries, and proactive initiative across Chat, Ideas, Feed, and Voice Calls. Stored locally in your private workspace on this device."
              : isMemory
                ? "MEMORY.md stores durable facts, projects, and preferences injected into OpenClaw on every session. Edit freely or let your companion append facts automatically."
                : "HEARTBEAT.md drives the proactive autonomous loop on every scheduled tick — fully local, no cloud VM."}
          </div>

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="flex-1 resize-none rounded-[14px] border border-[#2B2B2D] bg-[#131314] p-4 text-[13px] leading-[20px] text-[#E8E8EA] outline-none focus:border-[#4591F7]/60"
            style={{ fontFamily: "var(--font-mono)" }}
          />

          <div className="flex items-center justify-between">
            <span
              className="text-[11px] text-[#6E7176]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              ~/.openclaw/workspace/{kind.toUpperCase()}.md
            </span>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-[36px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#D4D4D8] hover:bg-[#343638] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-[36px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white hover:bg-[#599DF8] cursor-pointer"
              >
                {saving ? "Saving & Syncing..." : `Save ${kind.toUpperCase()}.md`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. Idea Action Preview Modal
   ========================================================================== */
export function IdeaActionModal({
  idea,
  onClose,
  onDismiss,
  onRunInChat,
}: {
  idea: IdeaItem;
  onClose: () => void;
  onDismiss: (id: string) => void;
  onRunInChat: (id: string) => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[580px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-7 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <span
            className="text-[11px] tracking-[0.06em] text-[#4591F7]"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            PROACTIVE IDEA · OPENCLAW ACTION PLAN
          </span>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] bg-[#28292B]">
            <img src={idea.icon} alt="" className="h-9 w-9 object-contain" />
          </div>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-[19px] font-semibold leading-[25px] text-white">{idea.title}</h3>
            {idea.linkedGoal && (
              <span className="text-[13px] text-[#93969B]">Linked to Goal · {idea.linkedGoal}</span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-[16px] bg-[#28292B] p-[18px]">
          <span className="text-[12px] font-semibold tracking-[0.05em] text-[#93969B]">
            PROPOSED PLAN
          </span>
          {idea.steps.map((step, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <span
                className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#343638] text-[11px] text-white"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {i + 1}
              </span>
              <span className="text-[14px] text-[#E8E8EA]">{step}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold tracking-[0.05em] text-[#6E7176]">
            TOOLS REQUIRED
          </span>
          <div className="flex flex-wrap gap-2">
            {idea.toolsRequired.map((t, i) => (
              <span
                key={i}
                className="rounded-full border border-[#343436] bg-[#28292B] px-3 py-1.5 text-[12px] text-[#E8E8EA]"
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#2B2B2D] pt-5">
          <button
            type="button"
            onClick={() => {
              onDismiss(idea.id);
              onClose();
            }}
            className="h-[38px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#93969B] hover:text-white cursor-pointer"
          >
            Dismiss idea
          </button>
          <button
            type="button"
            onClick={() => {
              onRunInChat(idea.id);
              onClose();
            }}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white hover:bg-[#599DF8] cursor-pointer"
          >
            Run in Side Chat
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   3. Feed Prompt Editor Modal
   ========================================================================== */
export function FeedPromptModal({
  initialPrompt,
  syncPodcast,
  onClose,
  onSaveAndGenerate,
}: {
  initialPrompt: string;
  syncPodcast: boolean;
  onClose: () => void;
  onSaveAndGenerate: (prompt: string, sync: boolean) => Promise<void>;
}) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [sync, setSync] = useState(syncPodcast);
  const [busy, setBusy] = useState(false);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[560px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-7 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[22px] font-semibold text-white">Customize Your Feed</h3>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold tracking-[0.06em] text-[#93969B]">
            FEED INSTRUCTIONS
          </span>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="resize-none rounded-[16px] border border-[#4591F7]/55 bg-[#343638] p-4 text-[14.5px] leading-[22px] text-white outline-none"
          />
        </div>

        <div className="flex items-center justify-between rounded-[14px] bg-[#28292B] p-3.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-[14px] font-medium text-white">
              Auto-sync with Daily Podcast
            </span>
            <span className="text-[12px] text-[#93969B]">
              Use top ranked Feed items when generating new podcast episodes
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSync((v) => !v)}
            className={`flex h-6 w-[42px] items-center rounded-full p-[3px] transition-colors cursor-pointer ${
              sync ? "justify-end bg-[#4591F7]" : "justify-start bg-[#424345]"
            }`}
          >
            <span className="h-[18px] w-[18px] rounded-full bg-white" />
          </button>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#2B2B2D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#D4D4D8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveAndGenerate(prompt, sync);
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white cursor-pointer"
          >
            {busy ? "Generating..." : "Save & Generate"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. Create Space Modal
   ========================================================================== */
export function CreateSpaceModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: { name: string; icon: string; prompt: string; pinned: boolean }) => Promise<void>;
}) {
  const iconChoices = [
    "/assets/design/icon-space-monitor.svg",
    "/assets/design/icon-space-notebook.svg",
    "/assets/design/icon-space-ring.svg",
    "/assets/design/icon-3d-camera.svg",
    "/assets/design/icon-3d-ticket.svg",
  ];
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(iconChoices[0]);
  const [prompt, setPrompt] = useState("");
  const [pinned, setPinned] = useState(true);
  const [busy, setBusy] = useState(false);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[460px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[20px] font-semibold text-white">Create a space</h3>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-medium text-[#93969B]">Icon &amp; Name</span>
          <div className="flex items-center gap-2">
            {iconChoices.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setIcon(ic)}
                className={`flex h-10 w-10 items-center justify-center rounded-[10px] border cursor-pointer ${
                  icon === ic
                    ? "border-[#4591F7] bg-[#28292B]"
                    : "border-[#2B2B2D] bg-[#202123]"
                }`}
              >
                <img src={ic} alt="" className="h-6 w-6 object-contain" />
              </button>
            ))}
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Space name (e.g. Startup Metrics)"
            className="mt-1 h-[42px] rounded-[12px] bg-[#323232] px-3.5 text-[14px] text-white placeholder-[#8C8E92] outline-none"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-medium text-[#93969B]">What should your companion build?</span>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the dashboard, tracker, or daily digest..."
            className="resize-none rounded-[14px] bg-[#323232] p-3.5 text-[13.5px] leading-[20px] text-[#E8E8EA] placeholder-[#8C8E92] outline-none"
          />
        </div>

        <div className="flex items-center justify-between rounded-[14px] bg-[#28292B] p-3.5">
          <div className="flex flex-col">
            <span className="text-[13.5px] font-medium text-white">Pin to left icon rail</span>
            <span className="text-[12px] text-[#93969B]">Auto-refresh daily via OpenClaw</span>
          </div>
          <button
            type="button"
            onClick={() => setPinned((p) => !p)}
            className={`flex h-[22px] w-[40px] items-center rounded-full p-0.5 cursor-pointer ${
              pinned ? "justify-end bg-[#4591F7]" : "justify-start bg-[#424345]"
            }`}
          >
            <span className="h-[18px] w-[18px] rounded-full bg-white" />
          </button>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#2B2B2D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#D4D4D8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onCreate({ name: name.trim(), icon, prompt: prompt.trim(), pinned });
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Creating..." : "Create Space"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5. Create Podcast Modal
   ========================================================================== */
export function CreatePodcastModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: { showName: string; topic: string }) => Promise<void>;
}) {
  const [showName, setShowName] = useState("Daily Briefing");
  const [topic, setTopic] = useState(
    "Top stories from my Feed and topics of interest."
  );
  const [busy, setBusy] = useState(false);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[460px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[20px] font-semibold text-white">Create a podcast</h3>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[#93969B]">Show Name</span>
          <input
            type="text"
            value={showName}
            onChange={(e) => setShowName(e.target.value)}
            className="h-[42px] rounded-[12px] bg-[#323232] px-3.5 text-[14px] text-white outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[12px] border border-[#4591F7]/50 bg-[#28292B] p-3">
            <span className="text-[13px] font-semibold text-white">Two Hosts</span>
            <div className="mt-0.5 text-[11.5px] text-[#93969B]">Companion + Co-Host (Offline Voice)</div>
          </div>
          <div className="rounded-[12px] bg-[#28292B] p-3">
            <span className="text-[13px] font-semibold text-white">Model + RSS</span>
            <div className="mt-0.5 text-[11.5px] text-[#93969B]">Spark 1.3 · /api/podcasts/rss</div>
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[#93969B]">Episode Focus &amp; Sources</span>
          <textarea
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="resize-none rounded-[14px] bg-[#323232] p-3.5 text-[13px] leading-[19px] text-[#E8E8EA] outline-none"
          />
        </label>

        <div className="flex justify-end gap-2.5 border-t border-[#2B2B2D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#D4D4D8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onCreate({ showName, topic });
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {busy ? "Synthesizing..." : "Create & Generate"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   6. Invite & Share Companion Modal
   ========================================================================== */
export function InviteShareModal({
  companion,
  invitesRemaining,
  onClose,
}: {
  companion: CompanionProfile;
  invitesRemaining: number;
  onClose: () => void;
}) {
  const [stripMemory, setStripMemory] = useState(true);
  const [copied, setCopied] = useState(false);

  const shareLink = `openmomo.app/c/${companion.name.toLowerCase().replace(/\s+/g, "-")}-calm`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[440px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[20px] font-semibold text-white">Invite &amp; Share</h3>
            <span className="rounded-full bg-[#4591F7]/18 px-2.5 py-0.5 text-[11px] font-semibold text-[#4591F7]">
              {invitesRemaining} left
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex items-center gap-3.5 rounded-[16px] bg-[#28292B] p-4">
          <div className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-full bg-black">
            <img src={companion.avatarUrl} alt={companion.name} className="h-full w-full object-cover" />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold text-white">
              Share {companion.name} Companion
            </span>
            <span className="text-[12.5px] leading-[17px] text-[#93969B]">
              Exports avatar, voice &amp; SOUL.md template — never your private MEMORY.
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[#93969B]">Shareable Link</span>
          <div className="flex h-[42px] items-center justify-between rounded-[12px] bg-[#323232] pr-2 pl-3.5">
            <span className="text-[12px] text-[#D4D4D8]" style={{ fontFamily: "var(--font-mono)" }}>
              {shareLink}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`https://${shareLink}`).catch(() => null);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="rounded-full bg-[#424345] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#525356] cursor-pointer"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-[14px] bg-[#28292B] p-3.5">
          <span className="text-[13px] text-[#E8E8EA]">Strip MEMORY.md &amp; approvals</span>
          <button
            type="button"
            onClick={() => setStripMemory((v) => !v)}
            className={`flex h-[22px] w-[40px] items-center rounded-full p-0.5 cursor-pointer ${
              stripMemory ? "justify-end bg-[#50AE3D]" : "justify-start bg-[#424345]"
            }`}
          >
            <span className="h-[18px] w-[18px] rounded-full bg-white" />
          </button>
        </div>

        <div className="flex justify-end border-t border-[#2B2B2D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   7. Edit Companion Profile / Voice Modal (from Avatar Pencil Menu)
   ========================================================================== */
export function EditCompanionModal({
  companion,
  initialFocus,
  onClose,
  onSave,
}: {
  companion: CompanionProfile;
  initialFocus: "avatar" | "name" | "voice";
  onClose: () => void;
  onSave: (patch: Partial<CompanionProfile>) => Promise<void>;
}) {
  const [name, setName] = useState(companion.name);
  const [vibe, setVibe] = useState(companion.vibe);
  const [voiceId, setVoiceId] = useState(companion.voiceId);
  const [saving, setSaving] = useState(false);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[460px] flex-col gap-5 rounded-[22px] border border-[#343436] bg-[#181819] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[20px] font-semibold text-white">
            {initialFocus === "voice"
              ? "Change Offline Voice"
              : initialFocus === "avatar"
                ? "Companion Avatar"
                : "Edit Companion"}
          </h3>
          <button type="button" onClick={onClose} className="text-[#93969B] hover:text-white cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[#93969B]">Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-[40px] rounded-[12px] bg-[#323232] px-3.5 text-[14px] text-white outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[#93969B]">Vibe</span>
            <input
              type="text"
              value={vibe}
              onChange={(e) => setVibe(e.target.value)}
              className="h-[40px] rounded-[12px] bg-[#323232] px-3.5 text-[14px] text-white outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[#93969B]">Offline Voice</span>
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="h-[40px] rounded-[12px] bg-[#323232] px-3 text-[13.5px] text-white outline-none"
            >
              {OFFLINE_VOICE_PRESETS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.vibe}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#2B2B2D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-full bg-[#28292B] px-4 text-[13px] text-[#D4D4D8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                const picked = OFFLINE_VOICE_PRESETS.find((v) => v.id === voiceId);
                await onSave({
                  name: name.trim() || companion.name,
                  vibe: vibe.trim() || companion.vibe,
                  voiceId,
                  voiceName: picked ? `${picked.name} (${picked.vibe})` : companion.voiceName,
                });
                onClose();
              } finally {
                setSaving(false);
              }
            }}
            className="h-[38px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white cursor-pointer"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
