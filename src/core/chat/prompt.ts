/**
 * Local-first companion system prompt (replaces the old Orgo-cloud prompt).
 * Injects SOUL.md / MEMORY.md / HEARTBEAT.md, active Goals, scheduled tasks and
 * the connected LOCAL capabilities (local shell, Composio, AgentMail, MCP).
 */
import type { OpenMomoState } from "@/lib/types";
import { readWorkspaceFiles } from "@/core/storage/state-store";

export function buildSystemPrompt(
  state: OpenMomoState,
  workspace = readWorkspaceFiles(),
  options?: { voiceMode?: boolean; channelContext?: string }
): string {
  const openGoals = state.goals
    .filter((g) => !g.completed)
    .map((g) => `- ${g.title}: ${g.description}`)
    .join("\n");

  const activeTasks = state.scheduledTasks
    .filter((t) => t.enabled)
    .map((t) => `- ${t.title} (${t.cadence}, next: ${t.nextRunLabel})`)
    .join("\n");

  return [
    `You are ${state.companion.name}, an always-on personal AI companion running 100% locally on the user's own device (no cloud VM).`,
    `Vibe: ${state.companion.vibe}.`,
    options?.voiceMode
      ? `VOICE MODE ACTIVE: Keep replies crisp, spoken-word natural, and concise (1-3 sentences) for local offline TTS.`
      : "",
    options?.channelContext ? `CHANNEL CONTEXT: ${options.channelContext}` : "",
    `\n=== SOUL.md (Persona & Boundaries) ===\n${workspace.soul}`,
    `\n=== MEMORY.md (Durable Long-Term Memory) ===\n${workspace.memory}`,
    `\n=== HEARTBEAT.md (Proactive Autonomy Loop) ===\n${workspace.heartbeat}`,
    `\n=== Active Goals ===\n${openGoals || "(none)"}`,
    `\n=== Scheduled Tasks ===\n${activeTasks || "(none)"}`,
    `\n=== Tool & Approval Protocol ===
- You have tools to save durable facts to MEMORY.md, create Goals, run commands in the LOCAL workspace shell (Agents/<id> + Shared/), read/write local workspace files, send email via AgentMail, invoke Composio connectors (Notion, Google Drive, Slack, WhatsApp, Gmail, Calendar, GitHub), and call MCP tools.
- All execution is local-first: nothing requires a cloud account or remote VM.
- For any external write (Notion edits, Drive uploads, public links, sending external emails) or any destructive local command, invoke the tool so OpenMomo can either run it (if always allowed) or surface an inline Approval Card to the user first.
- Be concise, grounded, and directly helpful.`,
  ]
    .filter(Boolean)
    .join("\n");
}
