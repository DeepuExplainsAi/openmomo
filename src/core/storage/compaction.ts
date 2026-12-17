/**
 * Context Compaction & Bounded Memory (spec §5.3).
 *
 * - Never store raw giant DOM dumps / base64 images inside chat rows:
 *   `storeLargePayload` routes them through the content-addressed blob store.
 * - Long conversation histories compact into structured summaries + durable
 *   MEMORY.md facts once a thread exceeds token thresholds.
 */
import { putBlob, getBlob, releaseBlob } from "./blob-store";
import { appendMemoryFact } from "./state-store";

/** Rough token estimate (chars/4 — good enough for thresholding). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export const COMPACT_THRESHOLD_TOKENS = 8_000;
export const KEEP_RECENT_MESSAGES = 8;

export interface CompactionResult {
  compacted: boolean;
  summary: string;
  removedMessages: number;
  tokensBefore: number;
  tokensAfter: number;
}

/**
 * Stores an oversized payload as a blob and returns the compact reference
 * string that is safe to keep inside a chat row.
 */
export function storeLargePayload(payload: string, contentType?: string): string {
  const res = putBlob(payload, { contentType, ttlMs: 30 * 24 * 60 * 60 * 1000 });
  return `blob:${res.sha256}#${res.sizeBytes}B`;
}

export function resolvePayloadReference(ref: string): string | null {
  const m = /^blob:([a-f0-9]{64})/.exec(ref);
  if (!m) return null;
  const buf = getBlob(m[1]);
  return buf ? buf.toString("utf8") : null;
}

export function releasePayloadReference(ref: string): void {
  const m = /^blob:([a-f0-9]{64})/.exec(ref);
  if (m) releaseBlob(m[1]);
}

export interface CompactableMessage {
  role: string;
  content: string;
}

/**
 * Deterministic history compaction: keeps the most recent messages verbatim,
 * folds older ones into a structured summary block, and extracts durable facts
 * (lines starting with "remember:" or bullet facts) into MEMORY.md.
 */
export function compactHistory(messages: CompactableMessage[]): CompactionResult {
  const tokensBefore = messages.reduce((s, m) => s + estimateTokens(m.content), 0);
  if (tokensBefore <= COMPACT_THRESHOLD_TOKENS || messages.length <= KEEP_RECENT_MESSAGES) {
    return {
      compacted: false,
      summary: "",
      removedMessages: 0,
      tokensBefore,
      tokensAfter: tokensBefore,
    };
  }

  const keepFrom = messages.length - KEEP_RECENT_MESSAGES;
  const older = messages.slice(0, keepFrom);
  const recent = messages.slice(keepFrom);

  // Extract durable facts before folding (spec §5.3 → MEMORY.md).
  for (const m of older) {
    for (const line of m.content.split("\n")) {
      const factMatch = /^\s*(?:[-*]\s*)?(?:remember:?\s*)?(.+)$/i.exec(line.trim());
      if (!factMatch) continue;
      const text = factMatch[1].trim();
      if (/^remember[:\s]/i.test(line.trim()) && text.length > 8 && text.length < 400) {
        try {
          appendMemoryFact(text.replace(/^remember:?\s*/i, ""));
        } catch {
          /* memory persistence is best-effort */
        }
      }
    }
  }

  const speakers = new Set(older.map((m) => m.role));
  const summary = [
    "[Conversation summary — compacted to save context]",
    `Covered ${older.length} earlier messages between ${[...speakers].join(", ")}.`,
    ...older.slice(-6).map((m) => `- (${m.role}) ${m.content.slice(0, 160).replace(/\s+/g, " ")}`),
  ].join("\n");

  const tokensAfter = estimateTokens(summary) + recent.reduce((s, m) => s + estimateTokens(m.content), 0);
  return {
    compacted: true,
    summary,
    removedMessages: older.length,
    tokensBefore,
    tokensAfter,
  };
}

/** Wrap a compacted history into the message array actually sent to the model. */
export function applyCompaction(messages: CompactableMessage[]): CompactableMessage[] {
  const result = compactHistory(messages);
  if (!result.compacted) return messages;
  return [
    { role: "system", content: result.summary },
    ...messages.slice(messages.length - KEEP_RECENT_MESSAGES),
  ];
}
