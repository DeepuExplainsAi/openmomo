export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import { generateStructuredJson } from "@/core/chat/structured";
import { sanitizeErrorMessage, validateSafeAssetUrl } from "@/lib/security";
import type { SpaceItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "create" | "refresh" | "edit_prompt";
      spaceId?: string;
      name?: string;
      icon?: string;
      prompt?: string;
      pinned?: boolean;
    };
    const state = loadState();

    if (body.action === "create" && body.name?.trim()) {
      const id = `space-${Date.now()}`;
      const newSpace: SpaceItem = {
        id,
        name: body.name.trim(),
        icon: body.icon
          ? validateSafeAssetUrl(body.icon)
          : "/assets/design/icon-space-monitor.svg",
        pinned: body.pinned !== false,
        badgeText: "Live Space",
        badgeTone: "blue",
        description: body.prompt?.trim() || "Custom interactive Space maintained by your companion.",
        meta: "Created just now · OpenMomo Space",
        prompt: body.prompt?.trim() || "",
        refreshSchedule: "Daily at 7:00 AM",
        refreshedLabel: "Refreshed just now · Synced with OpenMomo workspace",
        kpis: [
          { label: "OPEN GOALS", value: String(state.goals.filter((g) => !g.completed).length), note: "Tracked live", accent: "blue" },
          { label: "ACTIVE IDEAS", value: String(state.ideas.length), note: "Ready to execute", accent: "green" },
          { label: "CRON JOBS", value: String(state.scheduledTasks.length), note: "HEARTBEAT.md active", accent: "default" },
        ],
        needsInput: state.goals.slice(0, 3).map((g, i) => ({
          id: `ni-${i}-${Date.now()}`,
          title: g.title,
          subtitle: g.description,
          actionLabel: "Open in Chat",
          accent: i === 0 ? "blue" : "default",
        })),
        radar: [
          { title: "OpenMomo HEARTBEAT.md", subtitle: "Every 30 min autonomous tick", badge: "Active", tone: "blue" },
        ],
      };
      state.spaces.push(newSpace);
      saveState(state);
      return NextResponse.json({ space: newSpace, spaces: state.spaces });
    }

    if ((body.action === "refresh" || body.action === "edit_prompt") && body.spaceId) {
      const sp = state.spaces.find((s) => s.id === body.spaceId);
      if (!sp) return NextResponse.json({ error: "Space not found" }, { status: 404 });
      if (body.prompt) sp.prompt = body.prompt;

      const updated = await generateStructuredJson<{
        kpis?: SpaceItem["kpis"];
        needsInput?: SpaceItem["needsInput"];
        radar?: SpaceItem["radar"];
      }>(
        state,
        `Update this OpenMomo Space JSON based on the user's goals and instructions. Return JSON with optional arrays: kpis (3 items), needsInput (3 items), radar (3 items).`,
        `Space: ${sp.name}\nInstruction: ${body.prompt || sp.prompt}\nOpen Goals:\n${state.goals
          .filter((g) => !g.completed)
          .map((g) => `- ${g.title}: ${g.description}`)
          .join("\n")}`
      );

      if (updated?.kpis?.length) sp.kpis = updated.kpis.slice(0, 3);
      if (updated?.needsInput?.length) sp.needsInput = updated.needsInput.slice(0, 4);
      if (updated?.radar?.length) sp.radar = updated.radar.slice(0, 4);
      sp.refreshedLabel = `Refreshed ${new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })} · Synced with OpenMomo`;

      state.activityLog.unshift({
        id: `al-${Date.now()}`,
        title: `Refreshed Space: ${sp.name}`,
        summary: body.prompt ? `Applied edit: ${body.prompt.slice(0, 80)}` : "Updated widgets from Goals & Memory",
        timeLabel: "Just now",
        status: "completed",
      });

      saveState(state);
      return NextResponse.json({ space: sp, spaces: state.spaces, activityLog: state.activityLog });
    }

    return NextResponse.json({ error: "Invalid space action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
