export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, readWorkspaceFiles, saveState } from "@/lib/store";
import { generateStructuredJson } from "@/core/chat/structured";
import { sanitizeErrorMessage } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "dismiss" | "refresh" | "run_in_chat";
      ideaId?: string;
    };
    const state = loadState();

    if (body.action === "dismiss" && body.ideaId) {
      state.ideas = state.ideas.filter((i) => i.id !== body.ideaId);
      saveState(state);
      return NextResponse.json({ ideas: state.ideas });
    }

    if (body.action === "run_in_chat" && body.ideaId) {
      const idea = state.ideas.find((i) => i.id === body.ideaId);
      if (!idea) return NextResponse.json({ error: "Idea not found" }, { status: 404 });
      const threadId = `side-idea-${Date.now()}`;
      const newThread = {
        id: threadId,
        title: idea.title.slice(0, 28),
        kind: "side" as const,
        updatedAt: "Just now",
        messages: [
          {
            id: `im-1-${Date.now()}`,
            role: "user" as const,
            content: `Go ahead with this idea: ${idea.title}\n\n${idea.description}`,
            timestamp: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
          },
          {
            id: `im-2-${Date.now()}`,
            role: "assistant" as const,
            content: `Started a dedicated side chat for "${idea.title}". Here's the execution plan:\n${idea.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nReady whenever you want me to kick off step 1.`,
            timestamp: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
          },
        ],
      };
      state.threads.push(newThread);
      saveState(state);
      return NextResponse.json({ thread: newThread, threads: state.threads });
    }

    if (body.action === "refresh") {
      const ws = readWorkspaceFiles();
      const generated = await generateStructuredJson<
        { title: string; description: string; steps: string[]; toolsRequired: string[] }[]
      >(
        state,
        `Generate 1 high-value proactive idea for the user based on their OpenMomo MEMORY.md and open Goals. Return a JSON array with title, description, steps (array of 3 strings), toolsRequired (array of 2-3 strings).`,
        `MEMORY:\n${ws.memory}\nGOALS:\n${state.goals.map((g) => g.title).join(", ")}`
      );
      if (generated && generated[0]) {
        state.ideas.unshift({
          id: `id-${Date.now()}`,
          section: "main",
          icon: "/assets/design/icon-3d-postcard.svg",
          title: generated[0].title,
          description: generated[0].description,
          steps: generated[0].steps || ["Review context", "Execute via Composio"],
          toolsRequired: generated[0].toolsRequired || ["OpenMomo", "Composio"],
        });
        saveState(state);
      }
      return NextResponse.json({ ideas: state.ideas });
    }

    return NextResponse.json({ error: "Unknown ideas action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
