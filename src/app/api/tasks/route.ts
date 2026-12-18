export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, readWorkspaceFiles, saveState } from "@/lib/store";
import { createChatClient, resolveChatConfig } from "@/core/providers/provider-manager";
import { buildSystemPrompt } from "@/core/chat/prompt";
import { sanitizeErrorMessage } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "run_now" | "run_heartbeat" | "toggle" | "create";
      taskId?: string;
      title?: string;
      cadence?: "Daily" | "Weekly" | "Hourly" | "Heartbeat";
      nextRunLabel?: string;
      prompt?: string;
    };
    const state = loadState();

    if (body.action === "toggle" && body.taskId) {
      const t = state.scheduledTasks.find((x) => x.id === body.taskId);
      if (t) t.enabled = !t.enabled;
      saveState(state);
      return NextResponse.json({ scheduledTasks: state.scheduledTasks });
    }

    if (body.action === "create" && body.title?.trim()) {
      state.scheduledTasks.unshift({
        id: `st-${Date.now()}`,
        title: body.title.trim(),
        cadence: body.cadence || "Daily",
        nextRunLabel: body.nextRunLabel || "Tomorrow 8:00 AM",
        cronExpr: "0 8 * * *",
        prompt: body.prompt || body.title.trim(),
        enabled: true,
      });
      saveState(state);
      return NextResponse.json({ scheduledTasks: state.scheduledTasks });
    }

    if (body.action === "run_now" || body.action === "run_heartbeat") {
      const task = body.taskId
        ? state.scheduledTasks.find((x) => x.id === body.taskId)
        : undefined;
      const ws = readWorkspaceFiles();
      const promptToRun =
        body.action === "run_heartbeat"
          ? `Evaluate HEARTBEAT.md right now. Return a single concise status sentence summarizing what needs attention or confirming everything is clear.\n\n${ws.heartbeat}`
          : `Execute scheduled task "${task?.title}": ${task?.prompt}. Return a 1-sentence summary of the result.`;

      let summary = "Evaluated HEARTBEAT.md — all open items tracked cleanly.";
      const cfg = resolveChatConfig(state.settings);
      if (cfg) {
        const client = createChatClient(cfg);
        const res = await client.chat.completions.create({
          model: cfg.model,
          messages: [
            { role: "system", content: buildSystemPrompt(state, ws) },
            { role: "user", content: promptToRun },
          ],
          temperature: 0.4,
        });
        summary = (res.choices[0]?.message?.content || summary).slice(0, 180);
      } else {
        summary = task
          ? `Ran "${task.title}" locally against OpenMomo workspace (connect Meta Spark 1.3 key for live AI evaluation).`
          : `Evaluated HEARTBEAT.md (${state.goals.filter((g) => !g.completed).length} open goals, ${state.pendingApprovals.filter((a) => a.status === "pending").length} pending approval).`;
      }

      if (task) task.lastRunAt = "Just now";
      state.activityLog.unshift({
        id: `al-${Date.now()}`,
        title: task ? task.title : "OpenMomo HEARTBEAT.md tick",
        summary,
        timeLabel: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase(),
        status: "completed",
      });
      saveState(state);
      return NextResponse.json({
        summary,
        activityLog: state.activityLog,
        scheduledTasks: state.scheduledTasks,
      });
    }

    return NextResponse.json({ error: "Unknown tasks action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
