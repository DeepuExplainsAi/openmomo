/**
 * Structured-JSON generation helper (used by feed / ideas / podcasts / spaces).
 * Provider-agnostic: resolves through the unified ProviderManager (spec §3).
 */
import type { OpenMuseState } from "@/lib/types";
import { resolveChatConfig, createChatClient } from "@/core/providers/provider-manager";

export async function generateStructuredJson<T>(
  state: OpenMuseState,
  systemPrompt: string,
  userPrompt: string
): Promise<T | null> {
  const cfg = resolveChatConfig(state.settings);
  if (!cfg) return null;
  const client = createChatClient(cfg);
  const res = await client.chat.completions.create({
    model: cfg.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.5,
  });
  const text = res.choices[0]?.message?.content || "";
  const match = text.match(/```json\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]) as T;
  } catch {
    return null;
  }
}
