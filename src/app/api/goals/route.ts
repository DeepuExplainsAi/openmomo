export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "toggle" | "create" | "delete";
      goalId?: string;
      title?: string;
      description?: string;
    };
    const state = loadState();

    if (body.action === "toggle" && body.goalId) {
      const g = state.goals.find((item) => item.id === body.goalId);
      if (g) {
        g.completed = !g.completed;
        g.updatedAt = "Just now";
      }
      saveState(state);
      return NextResponse.json({ goals: state.goals });
    }

    if (body.action === "create" && body.title?.trim()) {
      state.goals.unshift({
        id: `g-${Date.now()}`,
        title: body.title.trim(),
        description: body.description?.trim() || "Tracked in OpenMomo HEARTBEAT.md",
        completed: false,
        updatedAt: "Just now",
      });
      saveState(state);
      return NextResponse.json({ goals: state.goals });
    }

    if (body.action === "delete" && body.goalId) {
      state.goals = state.goals.filter((item) => item.id !== body.goalId);
      saveState(state);
      return NextResponse.json({ goals: state.goals });
    }

    return NextResponse.json({ error: "Invalid goal action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
