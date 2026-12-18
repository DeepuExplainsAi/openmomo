export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/chat — real token streaming (SSE) with multi-turn tool execution.
 * Events: token | tool | approval | done | error.
 */
import { runChat } from "@/core/chat/engine";
import { ensureBackboneStarted } from "@/core/bootstrap";
import type { ChatEvent } from "@/core/chat/engine";
import { sanitizeErrorMessage } from "@/lib/security";

export async function POST(req: Request) {
  ensureBackboneStarted();
  let body: { threadId: string; content: string; viaVoice?: boolean; createSideChatTitle?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body." }), { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (ev: ChatEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
      };
      try {
        for await (const ev of runChat(body)) {
          send(ev);
        }
      } catch (err) {
        send({ type: "error", error: sanitizeErrorMessage(err) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
