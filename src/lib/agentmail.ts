import { AgentMailClient } from "agentmail";
import type { EmailMessage, RuntimeSettings } from "./types";
import { sanitizeErrorMessage } from "./security";

function getClient(): AgentMailClient | null {
  const apiKey = process.env.AGENTMAIL_API_KEY;
  if (!apiKey) return null;
  return new AgentMailClient({ apiKey });
}

export interface AgentMailInboxSummary {
  live: boolean;
  inboxId: string;
  inboxes: { inboxId: string; displayName?: string }[];
  messages: EmailMessage[];
  error?: string;
}

function formatDateLabel(iso?: string | Date): string {
  if (!iso) return "Today";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "Today";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export async function ensureAgentMailInbox(
  settings: RuntimeSettings,
  username = "openmuse-companion"
): Promise<{ inboxId: string; created: boolean }> {
  const client = getClient();
  if (!client) {
    throw new Error("AGENTMAIL_API_KEY is not configured.");
  }

  const list = await client.inboxes.list();
  const inboxes = list.inboxes || [];
  const existingId = settings.agentMailInboxId || process.env.AGENTMAIL_INBOX_ID;
  if (existingId && inboxes.some((i) => i.inboxId === existingId)) {
    return { inboxId: existingId, created: false };
  }
  const created = await client.inboxes.create({ username });
  return { inboxId: created.inboxId, created: true };
}

export async function fetchAgentMailInbox(
  settings: RuntimeSettings,
  fallbackEmails: EmailMessage[]
): Promise<AgentMailInboxSummary> {
  const client = getClient();
  if (!client) {
    return {
      live: false,
      inboxId: settings.agentMailInboxId || "",
      inboxes: [],
      messages: fallbackEmails,
    };
  }

  try {
    const targetInboxId = settings.agentMailInboxId || process.env.AGENTMAIL_INBOX_ID || "";
    if (!targetInboxId) {
      return {
        live: true,
        inboxId: "",
        inboxes: [],
        messages: fallbackEmails,
        error: "No AgentMail inbox assigned yet. Provision or enter an inbox address in Settings -> AgentMail.",
      };
    }

    const res = await client.inboxes.messages.list(targetInboxId, { limit: 25 });
    const rawMessages = res.messages || [];
    const messages: EmailMessage[] = rawMessages.map((m) => {
      const fromStr = typeof m.from === "string" ? m.from : String(m.from || "unknown");
      const toStr = Array.isArray(m.to) ? m.to.join(", ") : String(m.to || targetInboxId);
      const preview = m.preview || "";
      return {
        id: m.messageId,
        threadId: m.threadId,
        from: fromStr,
        to: toStr,
        subject: m.subject || "(No subject)",
        snippet: preview.slice(0, 140),
        body: preview || "(Open message in AgentMail to inspect full HTML body)",
        dateLabel: formatDateLabel(m.timestamp || m.createdAt),
        direction: fromStr.toLowerCase().includes(targetInboxId.toLowerCase())
          ? "outbound"
          : "inbound",
        verified: true,
      };
    });

    return {
      live: true,
      inboxId: targetInboxId,
      inboxes: [{ inboxId: targetInboxId }],
      messages: messages.length > 0 ? messages : fallbackEmails,
    };
  } catch (err) {
    return {
      live: false,
      inboxId: settings.agentMailInboxId || "",
      inboxes: [],
      messages: fallbackEmails,
      error: sanitizeErrorMessage(err),
    };
  }
}

export async function sendAgentMailMessage(
  settings: RuntimeSettings,
  params: { to: string; subject: string; text: string; replyToMessageId?: string }
): Promise<{ live: boolean; messageId: string; inboxId: string }> {
  const client = getClient();
  if (!client) {
    return {
      live: false,
      messageId: `local-${Date.now()}`,
      inboxId: settings.agentMailInboxId || "companion@agentmail.to",
    };
  }

  const { inboxId } = await ensureAgentMailInbox(settings);
  if (params.replyToMessageId) {
    const replied = await client.inboxes.messages.reply(inboxId, params.replyToMessageId, {
      text: params.text,
    });
    return { live: true, messageId: replied.messageId, inboxId };
  }

  const sent = await client.inboxes.messages.send(inboxId, {
    to: [params.to],
    subject: params.subject,
    text: params.text,
  });
  return { live: true, messageId: sent.messageId, inboxId };
}
