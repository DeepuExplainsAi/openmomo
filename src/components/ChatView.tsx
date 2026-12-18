"use client";

import React, { useEffect, useRef, useState } from "react";
import type {
  ChatThread,
  CompanionProfile,
  PendingApproval,
} from "@/lib/types";
import {
  DotsHIcon,
  PlusIcon,
  SearchIcon,
  ToolkitIconBadge,
  ChannelBridgeIcon,
} from "./icons";
import { TopActionPills } from "./TopActionPills";
import { ChatComposer } from "./ChatComposer";
import { VoiceCallPiP } from "./VoiceCallPiP";

interface ChatViewProps {
  companion: CompanionProfile;
  threads: ChatThread[];
  activeThreadId: string;
  pendingApprovals: PendingApproval[];
  sidebarOpen: boolean;
  sending: boolean;
  callActive: boolean;
  callTimer: string;
  showInviteDot: boolean;
  onSelectThread: (id: string) => void;
  onCreateSideChat: () => void;
  onSendMessage: (threadId: string, content: string, opts?: { viaVoice?: boolean }) => void;
  onApproveAction: (approvalId: string, decision: "deny" | "allow_once" | "always_allow") => void;
  onToggleInspector: () => void;
  onToggleCall: () => void;
  onOpenInvite: () => void;
  onOpenSearch: () => void;
  onVoiceTurnSync: (userText: string, aiText: string) => void;
}

export function ChatView({
  companion,
  threads,
  activeThreadId,
  pendingApprovals,
  sidebarOpen,
  sending,
  callActive,
  callTimer,
  showInviteDot,
  onSelectThread,
  onCreateSideChat,
  onSendMessage,
  onApproveAction,
  onToggleInspector,
  onToggleCall,
  onOpenInvite,
  onOpenSearch,
  onVoiceTurnSync,
}: ChatViewProps) {
  const [sidebarFilter, setSidebarFilter] = useState("");
  const [mobileThreads, setMobileThreads] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeThread?.id, activeThread?.messages.length, sending]);

  const filterLower = sidebarFilter.trim().toLowerCase();
  const mainThread = threads.find((t) => t.kind === "main");
  const channels = threads.filter(
    (t) => t.kind === "channel" && (!filterLower || t.title.toLowerCase().includes(filterLower))
  );
  const sideChats = threads.filter(
    (t) => t.kind === "side" && (!filterLower || t.title.toLowerCase().includes(filterLower))
  );

  const isChannel = activeThread?.kind === "channel";

  return (
    <div className="flex h-full min-w-0 flex-1 bg-[#181819]">
      {/* Chat Secondary Sidebar — desktop: 216px column; mobile: slide-over drawer */}
      {(sidebarOpen || mobileThreads) && (
        <div
          className={`${mobileThreads ? "fixed inset-y-0 left-0 z-40 w-[248px] shadow-2xl" : "hidden"} md:relative md:z-auto md:flex md:w-[216px] md:shadow-none h-full shrink-0 flex-col gap-4 border-r border-[#2B2B2D] bg-[#181819] px-3 pt-3`}
        >
          {/* Mobile drawer close */}
          <button
            type="button"
            onClick={() => setMobileThreads(false)}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-[#93969B] hover:bg-[#262627] md:hidden"
            aria-label="Close threads"
          >
            ✕
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-[34px] flex-1 items-center gap-2 rounded-full bg-[#323232] px-3">
              <SearchIcon size={14} color="#8C8E92" />
              <input
                type="text"
                value={sidebarFilter}
                onChange={(e) => setSidebarFilter(e.target.value)}
                onFocus={() => {
                  if (!sidebarFilter) {
                    // keep inline filter fast; Cmd+K opens global modal
                  }
                }}
                placeholder="Search"
                className="w-full bg-transparent text-[13px] text-white placeholder-[#8C8E92] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={onOpenSearch}
              title="Open Global Search (⌘K)"
              className="flex h-[26px] w-[26px] items-center justify-center rounded-full text-[#93969B] hover:bg-[#262627] hover:text-white cursor-pointer"
            >
              <DotsHIcon size={15} />
            </button>
          </div>

          {mainThread && (
            <button
              type="button"
              onClick={() => onSelectThread(mainThread.id)}
              className={`flex h-[36px] w-full items-center rounded-[10px] px-2.5 text-left text-[14px] transition-colors cursor-pointer ${
                activeThread?.id === mainThread.id
                  ? "bg-[#262627] font-medium text-white"
                  : "font-normal text-[#D4D4D8] hover:bg-[#222224]"
              }`}
            >
              {mainThread.title}
            </button>
          )}

          {/* Channels */}
          <div className="flex flex-col gap-1.5">
            <span className="px-2.5 text-[12px] font-medium text-[#6E7176]">Channels</span>
            {channels.map((ch) => {
              const act = activeThread?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectThread(ch.id)}
                  className={`flex h-[36px] w-full items-center gap-[9px] rounded-[10px] px-2.5 text-left text-[14px] transition-colors cursor-pointer ${
                    act
                      ? "bg-[#262627] font-medium text-white"
                      : "text-[#D4D4D8] hover:bg-[#222224]"
                  }`}
                >
                  <ChannelBridgeIcon size={16} color={act ? "#FFFFFF" : "#D4D4D8"} />
                  <span className="truncate">{ch.title}</span>
                </button>
              );
            })}
          </div>

          {/* Side Chats */}
          <div className="flex flex-1 flex-col gap-1 overflow-y-auto pb-4">
            <div className="flex items-center justify-between px-2.5 pb-0.5">
              <span className="text-[12px] font-medium text-[#6E7176]">Side chats</span>
              <button
                type="button"
                onClick={onCreateSideChat}
                title="New side chat"
                className="flex h-5 w-5 items-center justify-center rounded text-[#93969B] hover:bg-[#262627] hover:text-white cursor-pointer"
              >
                <PlusIcon size={14} />
              </button>
            </div>
            {sideChats.length === 0 ? (
              <span className="px-2.5 py-1.5 text-[12.5px] text-[#6E7176]">
                No side chats yet
              </span>
            ) : (
              sideChats.map((sc) => {
                const act = activeThread?.id === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSelectThread(sc.id)}
                    className={`flex h-[36px] w-full items-center rounded-[10px] px-2.5 text-left text-[14px] transition-colors cursor-pointer ${
                      act
                        ? "bg-[#262627] font-medium text-white"
                        : "text-[#D4D4D8] hover:bg-[#222224]"
                    }`}
                  >
                    <span className="truncate">{sc.title}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Main Chat Canvas */}
      {mobileThreads && (
        <button
          type="button"
          aria-label="Close threads"
          onClick={() => setMobileThreads(false)}
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />
      )}
      <div className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-between bg-[#181819]">
        {/* Mobile: open thread drawer */}
        <button
          type="button"
          onClick={() => setMobileThreads(true)}
          className="absolute left-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#2E2F31] bg-[#222224] text-[#D4D4D8] md:hidden"
          aria-label="Open threads"
        >
          ☰
        </button>
        {/* Channel Header vs Floating Companion Header */}
        {isChannel ? (
          <div className="flex h-[60px] w-full shrink-0 items-center justify-between border-b border-[#2B2B2D] px-6">
            <div className="flex items-center gap-3">
              <div className="hidden h-[34px] w-[34px] items-center justify-center rounded-full border border-[#50AE3D]/35 bg-[#1E3A28] md:flex">
                <ChannelBridgeIcon size={18} color="#50AE3D" />
              </div>
              <div className="flex flex-col">
                <span className="text-[15px] font-semibold text-white">{activeThread.title}</span>
                <span className="text-[12px] text-[#50AE3D]">
                  {activeThread.channelMeta || "Synced live via Composio"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="rounded-full border border-[#343436] bg-[#28292B] px-3.5 py-1.5 text-[12px] font-medium text-[#E8E8EA]">
                Shared memory: On
              </span>
              <TopActionPills
                callActive={callActive}
                callTimer={callTimer}
                showInviteDot={showInviteDot}
                onToggleCall={onToggleCall}
                onOpenInvite={onOpenInvite}
              />
            </div>
          </div>
        ) : (
          <>
            {/* Top-right floating Call & Invite pills */}
            <div className="absolute top-3 right-[18px] z-20">
              <TopActionPills
                callActive={callActive}
                callTimer={callTimer}
                showInviteDot={showInviteDot}
                onToggleCall={onToggleCall}
                onOpenInvite={onOpenInvite}
              />
            </div>

            {/* Top-center floating Companion Avatar + Pill over scroll fade */}
            <div
              className="pointer-events-none absolute top-0 right-0 left-0 z-10 hidden h-[84px] flex-col items-center pt-2.5 md:flex"
              style={{
                background:
                  "linear-gradient(180deg, rgba(24,24,25,0.92) 0%, rgba(24,24,25,0.58) 68%, rgba(24,24,25,0) 100%)",
              }}
            >
              <button
                type="button"
                onClick={onToggleInspector}
                className="pointer-events-auto flex flex-col items-center cursor-pointer group"
                title={`Inspect ${companion.name}`}
              >
                <div className="h-[42px] w-[42px] overflow-hidden rounded-full border-[1.5px] border-white/10 bg-black transition-transform group-hover:scale-105">
                  <img
                    src={companion.avatarUrl}
                    alt={companion.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="-mt-1.5 rounded-full border border-white/[0.08] bg-[#2A2A2C] px-2.5 py-[2px] text-[11px] font-medium leading-[14px] text-white">
                  {companion.name}
                </span>
              </button>
            </div>
          </>
        )}

        {/* Floating Live Voice Call PiP (Exact 1:1 position beneath Invite pill) */}
        {callActive && (
          <div className="absolute top-[64px] right-[18px] z-30">
            <VoiceCallPiP
              companion={companion}
              threadId={activeThread?.id || "main-chat"}
              onHangup={onToggleCall}
              onTranscriptTurn={onVoiceTurnSync}
            />
          </div>
        )}

        {/* Message Stream */}
        <div
          ref={scrollRef}
          className="flex w-full flex-1 flex-col items-center overflow-y-auto px-5 pb-4"
        >
          <div
            className={`flex w-full max-w-[680px] flex-col gap-[11px] ${
              isChannel ? "pt-6" : "pt-[74px]"
            }`}
          >
            {isChannel && (
              <div className="mb-2 self-center rounded-full border border-[#2B2B2D] bg-[#1F1F20] px-3.5 py-1.5 text-[12px] text-[#93969B]">
                Messages sent from your phone on WhatsApp sync into OpenClaw MEMORY.md automatically.
              </div>
            )}

            {activeThread && activeThread.messages.length === 0 && !sending && (
              <div className="my-auto flex flex-col items-center justify-center gap-4 pt-24 text-center">
                <div className="h-[72px] w-[72px] overflow-hidden rounded-full border border-white/10 bg-black">
                  <img
                    src={companion.avatarUrl}
                    alt={companion.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[19px] font-semibold text-white">
                    {isChannel ? `${activeThread.title} Channel` : `Start chatting with ${companion.name}`}
                  </span>
                  <span className="max-w-[420px] text-[13.5px] leading-[20px] text-[#93969B]">
                    {isChannel
                      ? "Connect WhatsApp via Composio in Settings (=) to bridge phone messages into your OpenClaw workspace."
                      : "Local-first workspace ready. Type a message, click the mic for offline voice input, or press Call for a live offline voice session."}
                  </span>
                </div>
                {!isChannel && (
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    {[
                      "Hey — introduce yourself and what you can do",
                      "Remember that I prefer concise, direct answers",
                      "Create a goal to set up my local workspace and connectors",
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => onSendMessage(activeThread.id, starter)}
                        className="rounded-full border border-[#2B2B2D] bg-[#222325] px-3.5 py-1.5 text-[12.5px] text-[#D4D4D8] transition-colors hover:border-[#3A3B3E] hover:bg-[#2A2B2E] hover:text-white cursor-pointer"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeThread?.messages.map((msg, idx) => {
              const prev = activeThread.messages[idx - 1];
              const showTime = idx === 1 || (idx > 0 && prev?.timestamp !== msg.timestamp && idx % 4 === 0);
              const approval = msg.approvalId
                ? pendingApprovals.find((a) => a.id === msg.approvalId)
                : undefined;

              return (
                <React.Fragment key={msg.id}>
                  {showTime && (
                    <div className="flex w-full justify-center py-1">
                      <span className="text-[11px] font-medium text-[#6E7176]">
                        {msg.timestamp}
                      </span>
                    </div>
                  )}

                  {msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="flex flex-col items-start gap-1.5">
                      {msg.toolTraces.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center gap-2 rounded-full border border-[#2B2B2D] bg-[#1F1F20] px-3 py-1 text-[12px] font-medium text-[#93969B]"
                        >
                          <span
                            className={`h-[7px] w-[7px] rounded-full ${
                              tr.status === "error" ? "bg-[#C9363E]" : "bg-[#50AE3D]"
                            }`}
                          />
                          <span>{tr.label}</span>
                          {tr.durationMs !== undefined && (
                            <span className="text-[#6E7176]">
                              · {(tr.durationMs / 1000).toFixed(1)}s
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.role === "user" ? (
                    <div className="flex w-full justify-end">
                      <div className="max-w-[448px] rounded-[18px] bg-[#3172E0] px-4 py-2.5 text-[14px] leading-[20px] text-white whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex w-full justify-start">
                      <div className="max-w-[492px] rounded-[18px] bg-[#1F1F20] px-4 py-2.5 text-[14px] leading-[20px] text-[#E8E8EA] whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  )}

                  {/* Inline Composio Tool Approval Card */}
                  {approval && (
                    <div className="my-1 w-full max-w-[500px] rounded-[18px] border border-[#343436] bg-[#28292B] p-[18px]">
                      <div className="flex items-start gap-3.5">
                        <ToolkitIconBadge toolkit={approval.toolkit} />
                        <div className="flex flex-1 flex-col gap-1">
                          <span className="text-[14px] font-semibold leading-[19px] text-white">
                            {approval.title}
                          </span>
                          <span className="text-[13px] leading-[19px] text-[#93969B]">
                            {approval.description}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between border-t border-[#2B2B2D] pt-2.5">
                        <span
                          className="text-[11px] text-[#6E7176]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          Action · {approval.toolName}
                        </span>

                        {approval.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onApproveAction(approval.id, "deny")}
                              className="h-[32px] rounded-full border border-[#343436] bg-[#202123] px-3.5 text-[12px] font-medium text-[#D4D4D8] hover:bg-[#2C2D30] cursor-pointer"
                            >
                              Deny
                            </button>
                            <button
                              type="button"
                              onClick={() => onApproveAction(approval.id, "allow_once")}
                              className="h-[32px] rounded-full bg-[#424345] px-3.5 text-[12px] font-medium text-white hover:bg-[#505154] cursor-pointer"
                            >
                              Allow once
                            </button>
                            <button
                              type="button"
                              onClick={() => onApproveAction(approval.id, "always_allow")}
                              className="h-[32px] rounded-full bg-[#4591F7] px-3.5 text-[12px] font-semibold text-white hover:bg-[#599DF8] cursor-pointer"
                            >
                              Always allow
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${
                              approval.status === "denied"
                                ? "bg-[#C9363E]/15 text-[#F08C92]"
                                : "bg-[#50AE3D]/15 text-[#7EE06B]"
                            }`}
                          >
                            {approval.status === "always_allowed"
                              ? "Always allowed"
                              : approval.status === "allowed_once"
                                ? "Allowed once"
                                : "Denied"}
                          </span>
                        )}
                      </div>
                      {approval.result && (
                        <p className="mt-2 text-[12px] text-[#93969B]">{approval.result}</p>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            {sending && (
              <div className="flex w-full justify-start">
                <div className="flex items-center gap-2 rounded-[18px] bg-[#1F1F20] px-4 py-3 text-[13px] text-[#93969B]">
                  <span className="animate-pulse-dot h-2 w-2 rounded-full bg-[#4591F7]" />
                  <span>{companion.name} is thinking with Meta Spark 1.3...</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Floating Composer */}
        <div className="flex w-full justify-center px-6 pt-2 pb-[18px]">
          <ChatComposer
            placeholder={isChannel ? `Reply on ${activeThread.title}...` : "Message"}
            disabled={sending}
            onSend={(txt, opts) => onSendMessage(activeThread.id, txt, opts)}
          />
        </div>
      </div>
    </div>
  );
}
