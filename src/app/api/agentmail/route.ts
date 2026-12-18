export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import {
  ensureAgentMailInbox,
  fetchAgentMailInbox,
  sendAgentMailMessage,
} from "@/lib/agentmail";
import {
  sanitizeErrorMessage,
  validateEmailAddress,
  validateSlugOrId,
} from "@/lib/security";

export async function GET() {
  const state = loadState();
  const summary = await fetchAgentMailInbox(state.settings, state.emails);
  if (summary.live && summary.inboxId && summary.inboxId !== state.settings.agentMailInboxId) {
    state.settings.agentMailInboxId = summary.inboxId;
    saveState(state);
  }
  return NextResponse.json(summary);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "create_inbox" | "send";
      username?: string;
      to?: string;
      subject?: string;
      text?: string;
      replyToMessageId?: string;
    };

    const state = loadState();

    if (body.action === "create_inbox") {
      const rawUsername =
        body.username || state.companion.name.toLowerCase().replace(/[^a-z0-9]/g, "") || "openmomo";
      const safeUsername = validateSlugOrId(rawUsername.toLowerCase(), "AgentMail username", 48);
      const res = await ensureAgentMailInbox(state.settings, safeUsername);
      state.settings.agentMailInboxId = res.inboxId;
      saveState(state);
      return NextResponse.json(res);
    }

    if (!body.to || !body.text) {
      return NextResponse.json({ error: "Missing recipient or message text" }, { status: 400 });
    }

    const to = validateEmailAddress(body.to);
    const subject = (body.subject || `Message from ${state.companion.name}`)
      .replace(/[\r\n\0]/g, " ")
      .slice(0, 240);
    const text = String(body.text).slice(0, 20_000);

    const sent = await sendAgentMailMessage(state.settings, {
      to,
      subject,
      text,
      replyToMessageId: body.replyToMessageId,
    });

    const emailRecord = {
      id: sent.messageId,
      from: sent.inboxId,
      to,
      subject,
      snippet: text.slice(0, 120),
      body: text,
      dateLabel: "Just now",
      direction: "outbound" as const,
      verified: true,
    };
    state.emails.unshift(emailRecord);
    saveState(state);

    return NextResponse.json({ ok: true, live: sent.live, email: emailRecord, inboxId: sent.inboxId });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
