export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, readWorkspaceFiles, saveState } from "@/lib/store";
import { generateStructuredJson } from "@/core/chat/structured";
import { sanitizeErrorMessage } from "@/lib/security";
import type { FeedItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "save_prompt" | "generate" | "toggle_like";
      prompt?: string;
      syncPodcast?: boolean;
      itemId?: string;
    };
    const state = loadState();

    if (body.action === "save_prompt") {
      if (body.prompt !== undefined) state.settings.feedPrompt = body.prompt;
      if (body.syncPodcast !== undefined) state.settings.feedSyncPodcast = body.syncPodcast;
      saveState(state);
      return NextResponse.json({ settings: state.settings });
    }

    if (body.action === "toggle_like" && body.itemId) {
      const it = state.feedItems.find((f) => f.id === body.itemId);
      if (it) it.liked = !it.liked;
      saveState(state);
      return NextResponse.json({ feedItems: state.feedItems });
    }

    if (body.action === "generate") {
      if (body.prompt) state.settings.feedPrompt = body.prompt;
      const ws = readWorkspaceFiles();
      const generated = await generateStructuredJson<
        { title: string; linkLabel: string; bodyAfterLink: string; codeSnippet?: string }[]
      >(
        state,
        `You curate a crisp, zero-clickbait AI & builder news feed for OpenMomo. Return a JSON array of 2 fresh items with keys: title, linkLabel, bodyAfterLink, and optional codeSnippet.`,
        `Feed prompt: ${state.settings.feedPrompt}\nUser memory context:\n${ws.memory}`
      );

      const icons = ["/assets/design/icon-3d-mic.svg", "/assets/design/icon-3d-sync.svg"];
      if (generated && Array.isArray(generated) && generated.length > 0) {
        const newItems: FeedItem[] = generated.slice(0, 2).map((g, i) => ({
          id: `f-${Date.now()}-${i}`,
          icon: icons[i % icons.length],
          title: g.title,
          timeAgo: "Just now",
          linkLabel: g.linkLabel || g.title.split(" ").slice(0, 2).join(" "),
          linkUrl: "#",
          bodyAfterLink: ` ${g.bodyAfterLink}`,
          codeSnippet: g.codeSnippet,
          liked: false,
        }));
        state.feedItems = [...newItems, ...state.feedItems].slice(0, 12);
      } else {
        const fallbackItem: FeedItem = {
          id: `f-${Date.now()}`,
          icon: "/assets/design/icon-3d-sync.svg",
          title: "OpenMomo Native 1.3 opens 1M-context agent routing via Vercel AI Gateway",
          timeAgo: "Just now",
          linkLabel: "openmomo-native-1.3",
          linkUrl: "https://vercel.com/ai-gateway",
          bodyAfterLink:
            " brings long-context reasoning and native multimodal tool calls to OpenMomo harnesses. Configure your key in Settings to generate live web-aware digests.",
          liked: false,
        };
        state.feedItems = [fallbackItem, ...state.feedItems].slice(0, 12);
      }

      saveState(state);
      return NextResponse.json({ feedItems: state.feedItems });
    }

    return NextResponse.json({ error: "Unknown feed action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
