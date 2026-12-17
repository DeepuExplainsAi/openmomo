"use client";

import React, { useState } from "react";
import type {
  ActivityLogItem,
  ApprovalHistoryItem,
  CompanionProfile,
  EmailMessage,
  InspectorTab,
  OpenClawWorkspaceFiles,
  ScheduledTask,
} from "@/lib/types";
import {
  ArrowNEIcon,
  BoltGreenIcon,
  CalendarClockBadge,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  FingerprintIcon,
  GearIcon,
  ListTabIcon,
  MailIcon,
  PencilIcon,
  PersonCircleIcon,
  ShareUpIcon,
  ShieldCheckIcon,
  CompanionVibeBadge,
  ToolkitIconBadge,
  WaveformIcon,
} from "./icons";
import { SoulMemoryCard } from "./SoulMemoryCard";

interface InspectorDrawerProps {
  companion: CompanionProfile;
  activeTab: InspectorTab;
  workspace: OpenClawWorkspaceFiles;
  scheduledTasks: ScheduledTask[];
  activityLog: ActivityLogItem[];
  approvalsHistory: ApprovalHistoryItem[];
  emails: EmailMessage[];
  agentMailInboxId: string;
  localShellReady: boolean;
  onSelectTab: (tab: InspectorTab) => void;
  onClose: () => void;
  onOpenEditor: (kind: "soul" | "memory" | "heartbeat") => void;
  onOpenAvatarAction: (action: "avatar" | "name" | "voice" | "share") => void;
  onRunTask: (taskId?: string) => void;
  onOpenSettings: () => void;
  onSendEmail: (to: string, subject: string, text: string) => Promise<void>;
  onRefreshEmails: () => Promise<void>;
}

export function InspectorDrawer({
  companion,
  activeTab,
  workspace,
  scheduledTasks,
  activityLog,
  approvalsHistory,
  emails,
  agentMailInboxId,
  localShellReady,
  onSelectTab,
  onClose,
  onOpenEditor,
  onOpenAvatarAction,
  onRunTask,
  onOpenSettings,
  onSendEmail,
  onRefreshEmails,
}: InspectorDrawerProps) {
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [tasksExpanded, setTasksExpanded] = useState(true);
  const [todayExpanded, setTodayExpanded] = useState(true);
  const [expandedApprovalId, setExpandedApprovalId] = useState<string | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<EmailMessage | null>(null);
  const [composing, setComposing] = useState(false);
  const [mailTo, setMailTo] = useState("");
  const [mailSubject, setMailSubject] = useState("");
  const [mailText, setMailText] = useState("");
  const [sendingMail, setSendingMail] = useState(false);

  const visibleTasks = showAllTasks ? scheduledTasks : scheduledTasks.slice(0, 3);

  const handleComposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailTo.trim() || !mailText.trim()) return;
    setSendingMail(true);
    try {
      await onSendEmail(mailTo.trim(), mailSubject.trim() || `From ${companion.name}`, mailText.trim());
      setMailSubject("");
      setMailText("");
      setComposing(false);
    } finally {
      setSendingMail(false);
    }
  };

  return (
    <aside className="relative flex h-full w-[364px] shrink-0 flex-col border-l border-[#2B2B2D] bg-[#181819]">
      {/* Exact Inspector Header (Cb4) */}
      <div className="flex flex-col items-center px-[18px] pt-3.5">
        <div className="mb-1 flex w-full justify-end">
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#A1A4AA] hover:bg-[#262627] hover:text-white cursor-pointer"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* 112px Circular Avatar + Edit Pencil Badge */}
        <div className="relative mb-3.5 h-[112px] w-[112px]">
          <div className="h-full w-full overflow-hidden rounded-full bg-black">
            <img
              src={companion.avatarUrl}
              alt={companion.name}
              className="h-full w-full object-cover"
            />
          </div>
          <button
            type="button"
            onClick={() => setAvatarMenuOpen((o) => !o)}
            title="Edit companion"
            className="absolute -right-0.5 -bottom-0.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#181819] bg-[#2A2B2D] text-white transition-colors hover:bg-[#3A3B3E] cursor-pointer"
          >
            <PencilIcon size={14} />
          </button>

          {/* Avatar Edit Popover */}
          {avatarMenuOpen && (
            <div className="absolute top-[118px] -left-[96px] z-40 flex w-[274px] flex-col gap-0.5 rounded-[18px] border border-[#3C3D40] bg-[#2A2B2D] px-2 py-2.5 shadow-[0_22px_54px_rgba(0,0,0,0.72)]">
              {[
                { key: "avatar" as const, label: "Change avatar", icon: <PersonCircleIcon size={19} /> },
                { key: "name" as const, label: "Edit name", icon: <PencilIcon size={17} /> },
                { key: "voice" as const, label: "Change voice", icon: <WaveformIcon size={18} /> },
                { key: "share" as const, label: "Share avatar", icon: <ShareUpIcon size={18} /> },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setAvatarMenuOpen(false);
                    onOpenAvatarAction(item.key);
                  }}
                  className="flex h-[46px] w-full items-center gap-3.5 rounded-[11px] px-3.5 text-left text-[16px] text-white hover:bg-[#36373A] cursor-pointer"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <h2 className="mb-1 text-[21px] font-semibold leading-[26px] tracking-[-0.015em] text-white">
          {companion.name}
        </h2>

        <div className="mb-6 flex items-center gap-1.5">
          <BoltGreenIcon size={15} />
          <span className="text-[14px] text-[#93969B]">
            {localShellReady ? "Connected · Local shell" : "Connected"}
          </span>
        </div>

        {/* Exact 4-Tab Segmented Control */}
        <div className="flex h-[38px] w-full items-center rounded-full bg-[#28292B] p-[3px]">
          {(
            [
              { id: "tasks", icon: <ListTabIcon size={17} />, label: "Scheduled Tasks" },
              { id: "approvals", icon: <ShieldCheckIcon size={17} />, label: "Approvals History" },
              { id: "identity", icon: <FingerprintIcon size={17} />, label: "Identity, SOUL & MEMORY" },
              { id: "inbox", icon: <MailIcon size={17} />, label: "AgentMail Inbox" },
            ] as const
          ).map((tab, i, arr) => {
            const act = activeTab === tab.id;
            const nextAct = arr[i + 1]?.id === activeTab;
            const showSep = i < arr.length - 1 && !act && !nextAct;
            return (
              <React.Fragment key={tab.id}>
                <button
                  type="button"
                  title={tab.label}
                  onClick={() => onSelectTab(tab.id)}
                  className={`flex h-[32px] flex-1 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    act ? "bg-[#424345] text-white" : "text-[#D4D4D8] hover:text-white"
                  }`}
                >
                  {tab.icon}
                </button>
                {i < arr.length - 1 && (
                  <div
                    className={`h-[14px] w-px shrink-0 ${
                      showSep ? "bg-white/[0.12]" : "bg-transparent"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Tab Body Content */}
      <div className="flex-1 overflow-y-auto px-[18px] pt-5 pb-6">
        {/* TAB 1: TASKS & ACTIVITY */}
        {activeTab === "tasks" && (
          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => setTasksExpanded((v) => !v)}
              className="flex w-full items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[16px] font-semibold text-white">
                {scheduledTasks.length} scheduled tasks
              </span>
              <ChevronDownIcon
                size={16}
                color="#93969B"
                className={`transition-transform ${tasksExpanded ? "" : "-rotate-90"}`}
              />
            </button>

            {tasksExpanded && (
              <div className="flex flex-col gap-4">
                {visibleTasks.length === 0 ? (
                  <p className="text-[13px] leading-[19px] text-[#6E7176]">
                    No scheduled tasks yet. Configure recurring checks in HEARTBEAT.md or Settings.
                  </p>
                ) : (
                  visibleTasks.map((task) => (
                    <div key={task.id} className="group flex items-start gap-3">
                      <CalendarClockBadge />
                      <div className="flex flex-1 flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium leading-[19px] text-white">
                            {task.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRunTask(task.id)}
                            className="rounded-full bg-[#28292B] px-2 py-0.5 text-[11px] font-medium text-[#93969B] opacity-0 transition-opacity hover:bg-[#424345] hover:text-white group-hover:opacity-100 cursor-pointer"
                          >
                            Run
                          </button>
                        </div>
                        <span className="text-[13px] leading-[18px] text-[#D4D4D8]">
                          {task.nextRunLabel}
                        </span>
                        <span className="text-[12px] leading-[16px] text-[#6E7176]">
                          {task.cadence}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                {scheduledTasks.length > 3 && (
                  <div className="flex items-center justify-center gap-3 py-1">
                    <button
                      type="button"
                      onClick={() => setShowAllTasks((v) => !v)}
                      className="text-[14px] font-medium text-white hover:text-[#4591F7] cursor-pointer"
                    >
                      {showAllTasks ? "Show fewer tasks" : "See all scheduled tasks"}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="mt-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setTodayExpanded((v) => !v)}
                className="flex flex-1 items-center justify-between text-left cursor-pointer"
              >
                <span className="text-[16px] font-semibold text-white">Today</span>
                <ChevronDownIcon
                  size={16}
                  color="#93969B"
                  className={`transition-transform ${todayExpanded ? "" : "-rotate-90"}`}
                />
              </button>
            </div>

            {todayExpanded && (
              <div className="flex flex-col gap-3.5">
                {activityLog.length === 0 ? (
                  <p className="text-[13px] leading-[19px] text-[#6E7176]">
                    No completed actions yet today.
                  </p>
                ) : (
                  activityLog.map((item) => (
                    <div key={item.id} className="flex items-start gap-3">
                      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-[#28292B]">
                        <CheckCircleIcon size={18} color="#D4D4D8" />
                      </div>
                      <div className="flex flex-1 flex-col gap-0.5">
                        <span className="text-[14px] font-medium leading-[19px] text-white">
                          {item.title}
                        </span>
                        <span className="text-[13px] leading-[18px] text-[#93969B]">
                          {item.summary}
                        </span>
                        <span className="text-[12px] leading-[16px] text-[#6E7176]">
                          {item.timeLabel}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                <button
                  type="button"
                  onClick={() => onRunTask(undefined)}
                  className="mt-1 flex h-[36px] w-full items-center justify-center rounded-full border border-[#343436] bg-[#28292B] text-[12.5px] font-medium text-[#E8E8EA] hover:bg-[#343638] cursor-pointer"
                >
                  Trigger OpenClaw HEARTBEAT.md tick now
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: APPROVALS HISTORY */}
        {activeTab === "approvals" && (
          <div className="flex flex-col gap-4">
            <span className="text-[16px] font-semibold text-white">Approvals history</span>
            {approvalsHistory.length === 0 ? (
              <p className="text-[13px] leading-[19px] text-[#6E7176]">
                No tool approvals yet. When your companion requests an external write via Composio,
                your decisions will be logged here.
              </p>
            ) : (
              <div className="flex flex-col gap-[18px]">
                {approvalsHistory.map((item) => {
                  const open = expandedApprovalId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExpandedApprovalId(open ? null : item.id)}
                      className="flex w-full items-start gap-3 text-left cursor-pointer"
                    >
                      <ToolkitIconBadge toolkit={item.toolkit} />
                      <div className="flex flex-1 flex-col gap-1">
                        <span className="text-[14px] font-semibold leading-[19px] text-white">
                          {item.title}
                        </span>
                        <span className="text-[12.5px] leading-[18px] text-[#93969B]">
                          {item.description}
                        </span>
                        <span className="mt-0.5 text-[12px] leading-[16px] text-[#6E7176]">
                          {item.policy} · {item.timeAgo}
                        </span>
                        {open && item.result && (
                          <div className="mt-1.5 rounded-[10px] bg-[#28292B] p-2.5 text-[11.5px] text-[#D4D4D8]">
                            {item.result}
                          </div>
                        )}
                      </div>
                      <ChevronDownIcon
                        size={15}
                        color="#7A7D82"
                        className={`mt-0.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: IDENTITY, SOUL & MEMORY */}
        {activeTab === "identity" && (
          <div className="flex flex-col gap-4">
            <div className="flex w-full flex-col gap-4 rounded-[20px] bg-[#28292B] p-[18px]">
              <div className="flex items-center justify-between">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[18px] font-semibold leading-[22px] text-white">
                    {companion.name}
                  </span>
                  <span className="text-[14px] leading-[19px] text-[#93969B]">
                    {companion.vibe}
                  </span>
                </div>
                <CompanionVibeBadge />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold tracking-[0.06em] text-[#93969B]">
                  VIBE
                </span>
                <span className="text-[15px] leading-[21px] text-white">
                  {companion.vibe}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenAvatarAction("name")}
                className="flex h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#424345] text-[14px] font-medium text-white transition-colors hover:bg-[#4F5053] cursor-pointer"
              >
                <PencilIcon size={14} />
                <span>Edit</span>
              </button>
            </div>

            {/* Live Paper GrainGradient Shader Cards */}
            <div className="flex items-center justify-between gap-3">
              <SoulMemoryCard
                variant="soul"
                title="SOUL"
                subtitle="ACCESS WITH CARE"
                dateLabel={workspace.soulUpdatedAt}
                onClick={() => onOpenEditor("soul")}
              />
              <SoulMemoryCard
                variant="memory"
                title="MEMORY"
                subtitle="ACCESS WITH CARE"
                dateLabel={workspace.memoryUpdatedAt}
                onClick={() => onOpenEditor("memory")}
              />
            </div>

            {/* OpenClaw HEARTBEAT.md direct access card */}
            <button
              type="button"
              onClick={() => onOpenEditor("heartbeat")}
              className="flex w-full items-center justify-between rounded-[16px] border border-[#2B2B2D] bg-[#202123] px-4 py-3 text-left transition-colors hover:border-[#3A3B3E] hover:bg-[#26272A] cursor-pointer"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-semibold text-white">HEARTBEAT.md</span>
                <span className="text-[11.5px] text-[#93969B]">
                  OpenClaw autonomous tick · Updated {workspace.heartbeatUpdatedAt}
                </span>
              </div>
              <span className="rounded-full bg-[#28292B] px-2.5 py-1 text-[11px] font-medium text-[#50AE3D]">
                Edit
              </span>
            </button>
          </div>
        )}

        {/* TAB 4: INBOX / AGENTMAIL */}
        {activeTab === "inbox" && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-white">Inbox</span>
                <span
                  className="text-[11px] text-[#6E7176]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {agentMailInboxId || "No AgentMail inbox connected"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setComposing((v) => !v)}
                  className="rounded-full bg-[#28292B] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#38393C] cursor-pointer"
                >
                  {composing ? "Cancel" : "Compose"}
                </button>
                <button
                  type="button"
                  onClick={onRefreshEmails}
                  title="Sync AgentMail"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-[#28292B] cursor-pointer"
                >
                  <GearIcon size={16} />
                </button>
              </div>
            </div>

            {composing && (
              <form
                onSubmit={handleComposeSubmit}
                className="flex flex-col gap-2.5 rounded-[16px] border border-[#343436] bg-[#222325] p-3.5"
              >
                <input
                  type="email"
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="To (recipient@example.com)"
                  className="rounded-[10px] bg-[#323232] px-3 py-2 text-[13px] text-white placeholder-[#8C8E92] outline-none"
                />
                <input
                  type="text"
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  placeholder="Subject"
                  className="rounded-[10px] bg-[#323232] px-3 py-2 text-[13px] text-white placeholder-[#8C8E92] outline-none"
                />
                <textarea
                  rows={3}
                  value={mailText}
                  onChange={(e) => setMailText(e.target.value)}
                  placeholder="Write an email via AgentMail..."
                  className="resize-none rounded-[10px] bg-[#323232] px-3 py-2 text-[13px] text-white placeholder-[#8C8E92] outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingMail}
                  className="h-[34px] rounded-full bg-[#4591F7] text-[13px] font-semibold text-white hover:bg-[#599DF8] disabled:opacity-50 cursor-pointer"
                >
                  {sendingMail ? "Sending..." : "Send via AgentMail"}
                </button>
              </form>
            )}

            {selectedEmail ? (
              <div className="flex flex-col gap-3 rounded-[16px] border border-[#2B2B2D] bg-[#202123] p-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedEmail(null)}
                    className="text-[12px] font-medium text-[#4591F7] cursor-pointer"
                  >
                    ← Back to Inbox
                  </button>
                  <span className="text-[12px] text-[#93969B]">{selectedEmail.dateLabel}</span>
                </div>
                <span className="text-[15px] font-semibold text-white">
                  {selectedEmail.subject}
                </span>
                <span className="text-[12px] text-[#93969B]">
                  From {selectedEmail.from} → {selectedEmail.to}
                </span>
                <p className="whitespace-pre-wrap text-[13px] leading-[19px] text-[#E8E8EA]">
                  {selectedEmail.body}
                </p>
              </div>
            ) : emails.length === 0 ? (
              <p className="text-[13px] leading-[19px] text-[#6E7176]">
                Inbox is empty. Connect AgentMail in Settings to provision a companion email address
                and exchange emails here.
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                {emails.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => setSelectedEmail(em)}
                    className="flex w-full flex-col gap-1 rounded-[12px] p-1 text-left transition-colors hover:bg-[#222325] cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <ArrowNEIcon size={13} color="#93969B" />
                        <span className="text-[14px] font-medium text-white">{em.from}</span>
                      </div>
                      <span className="text-[13px] text-[#D4D4D8]">{em.dateLabel}</span>
                    </div>
                    <span className="text-[14px] font-medium leading-[20px] text-white">
                      {em.subject}
                    </span>
                    <span className="line-clamp-2 text-[13px] leading-[19px] text-[#93969B]">
                      {em.snippet}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              className="text-left text-[12px] text-[#6E7176] hover:text-[#93969B] cursor-pointer"
            >
              Configure AgentMail API key &amp; inbox →
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
