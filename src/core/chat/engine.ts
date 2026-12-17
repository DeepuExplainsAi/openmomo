/**
 * Streaming chat engine (spec §7 Phase 1): real token streaming with
 * multi-turn tool execution + context compaction (spec §5.3).
 *
 * Emits typed events the /api/chat route forwards as SSE, and the mobile
 * bridge consumes directly (zero server on Android — spec §6).
 */
import type OpenAI from "openai";
import type { ChatMessage, OpenMuseState, PendingApproval, ToolTrace } from "@/lib/types";
import { loadState, saveState, readWorkspaceFiles, updateState } from "@/core/storage/state-store";
import { resolveChatConfig, createChatClient } from "@/core/providers/provider-manager";
import { buildSystemPrompt } from "./prompt";
import { AGENT_TOOLS, dispatchTool } from "./tools";
import { applyCompaction, estimateTokens } from "@/core/storage/compaction";
import { sanitizeErrorMessage } from "@/lib/security";

export type ChatEvent =
  | { type: "token"; text: string }
  | { type: "tool"; trace: ToolTrace }
  | { type: "approval"; approval: PendingApproval }
  | { type: "done"; message: ChatMessage; usedModel: string }
  | { type: "error"; error: string };

export interface ChatRequest {
  threadId: string;
  content: string;
  viaVoice?: boolean;
  createSideChatTitle?: string;
}

const MAX_TOOL_ROUNDS = 5;
const MAX_CHAT_CONTENT_LENGTH = 32_000;

export async function* runChat(req: ChatRequest): AsyncGenerator<ChatEvent> {
  if (typeof req.content !== "string" || !req.content.trim()) {
    yield { type: "error", error: "Message content is required." };
    return;
  }
  if (req.content.length > MAX_CHAT_CONTENT_LENGTH) {
    yield { type: "error", error: `Message exceeds ${MAX_CHAT_CONTENT_LENGTH} character limit.` };
    return;
  }

  const state = loadState();
  let thread = state.threads.find((t) => t.id === req.threadId);
  if (!thread) {
    thread = {
      id: req.threadId || `side-${Date.now()}`,
      title: req.createSideChatTitle || "New side chat",
      kind: "side",
      updatedAt: "Just now",
      messages: [],
    };
    state.threads.push(thread);
  }

  const userMsg: ChatMessage = {
    id: `u-${Date.now()}`,
    role: "user",
    content: req.content.trim(),
    timestamp: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    viaVoice: Boolean(req.viaVoice),
  };
  thread.messages.push(userMsg);
  thread.updatedAt = "Just now";
  saveState(state);

  const workspace = readWorkspaceFiles();
  const systemPrompt = buildSystemPrompt(state, workspace, {
    voiceMode: Boolean(req.viaVoice),
    channelContext:
      thread.kind === "channel" ? `${thread.title} (${thread.channelMeta || "Bridged channel"})` : undefined,
  });

  // Spec §5.3 — compact long histories before hitting the model.
  const historySource = thread.messages.slice(-24).map((m) => ({ role: m.role, content: m.content }));
  const historyMessages = state.settings.autoCompact
    ? applyCompaction(historySource).filter((m) => m.role !== "system" || m.content.startsWith("[Conversation summary"))
    : historySource;

  const cfg = resolveChatConfig(state.settings);
  if (!cfg) {
    yield {
      type: "error",
      error:
        "No model provider configured. Open Settings → paste any API key (auto-detected), pick a subscription, or connect a local model (Ollama / LM Studio).",
    };
    return;
  }

  const client = createChatClient(cfg);
  const toolTraces: ToolTrace[] = [];
  let createdApproval: PendingApproval | undefined;
  let assistantText = "";
  let usedModel = cfg.model;

  try {
    const apiMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...(historyMessages as OpenAI.Chat.Completions.ChatCompletionMessageParam[]),
    ];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = await client.chat.completions.create({
        model: cfg.model,
        messages: apiMessages,
        tools: round === 0 ? AGENT_TOOLS : AGENT_TOOLS,
        tool_choice: "auto",
        temperature: 0.65,
        stream: true,
      });

      // --- real token streaming (spec §7 Phase 1) ---
      let finishReason = "";
      const toolAcc: {
        index: number;
        id: string;
        name: string;
        args: string;
      }[] = [];
      let pieceText = "";

      for await (const chunk of stream as AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>) {
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        const delta = choice.delta;
        if (delta?.content) {
          pieceText += delta.content;
          assistantText += delta.content;
          yield { type: "token", text: delta.content };
        }
        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            toolAcc[idx] = toolAcc[idx] || { index: idx, id: "", name: "", args: "" };
            if (tc.id) toolAcc[idx].id = tc.id;
            if (tc.function?.name) toolAcc[idx].name += tc.function.name;
            if (tc.function?.arguments) toolAcc[idx].args += tc.function.arguments;
          }
        }
        if (choice.finish_reason) finishReason = choice.finish_reason;
      }

      if (finishReason !== "tool_calls" || toolAcc.length === 0) {
        break; // final answer complete
      }

      // --- multi-turn tool execution ---
      apiMessages.push({
        role: "assistant",
        content: pieceText || null,
        tool_calls: toolAcc.map((tc) => ({
          id: tc.id || `call-${tc.index}`,
          type: "function" as const,
          function: { name: tc.name, arguments: tc.args || "{}" },
        })),
      });

      for (const tc of toolAcc) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.args || "{}");
        } catch {
          parsedArgs = {};
        }
        const result = await dispatchTool(tc.name, parsedArgs, { state: loadState(), threadId: thread!.id });
        toolTraces.push(result.trace);
        yield { type: "tool", trace: result.trace };
        if (result.approval) {
          createdApproval = result.approval;
          yield { type: "approval", approval: result.approval };
        }
        apiMessages.push({
          role: "tool",
          tool_call_id: tc.id || `call-${tc.index}`,
          content: JSON.stringify(result.toolResult),
        });
      }
      pieceText = "";
    }
  } catch (err) {
    yield { type: "error", error: sanitizeErrorMessage(err) };
    return;
  }

  // Persist the assistant message.
  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}`,
    role: "assistant",
    content:
      assistantText ||
      (createdApproval ? "I've prepared an action that needs your approval — see the Approval Card." : "(no response)"),
    timestamp: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    toolTraces: toolTraces.length ? toolTraces : undefined,
    approvalId: createdApproval?.id,
  };
  const finalState = loadState();
  const finalThread = finalState.threads.find((t) => t.id === thread!.id);
  if (finalThread) {
    finalThread.messages.push(assistantMsg);
    finalThread.updatedAt = "Just now";
    if (finalThread.kind === "side" && finalThread.title === "New side chat") {
      finalThread.title = req.createSideChatTitle || req.content.slice(0, 40);
    }
    saveState(finalState);
  }

  void estimateTokens;
  yield { type: "done", message: assistantMsg, usedModel };
}

/** Non-streaming convenience wrapper (used by the scheduler / podcasts). */
export async function runChatOnce(req: ChatRequest): Promise<{ text: string; message?: ChatMessage }> {
  let text = "";
  let message: ChatMessage | undefined;
  for await (const ev of runChat(req)) {
    if (ev.type === "token") text += ev.text;
    if (ev.type === "done") message = ev.message;
    if (ev.type === "error") return { text: "", message: undefined };
  }
  return { text, message };
}

export { updateState };
