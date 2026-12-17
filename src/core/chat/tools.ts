/**
 * Agent tool definitions + local-first dispatch (spec §4.3, §5).
 * `run_local_shell` / `read_local_file` / `write_local_file` replace the old
 * local shell tool — permission-gated, workspace-scoped.
 */
import type OpenAI from "openai";
import type { OpenMuseState, PendingApproval, ToolTrace } from "@/lib/types";
import { appendMemoryFact, updateState } from "@/core/storage/state-store";
import { runLocalShell, isDestructiveCommand } from "@/core/tools/shell";
import { readWorkspaceFile, writeWorkspaceFileScoped } from "@/core/tools/shell";
import { executeComposioAction } from "@/lib/composio";
import { sendAgentMailMessage } from "@/lib/agentmail";
import { getPolicy } from "@/core/tools/approvals";
import { callMcpTool } from "@/core/tools/mcp";
import { sanitizeErrorMessage, validateEmailAddress } from "@/lib/security";

export const AGENT_TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "save_memory",
      description: "Persist an important durable fact, preference, date, or project update into MEMORY.md.",
      parameters: {
        type: "object",
        properties: { fact: { type: "string", description: "Concise factual memory entry." } },
        required: ["fact"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_goal",
      description: "Add a tracked Goal item to the user's Goals list.",
      parameters: {
        type: "object",
        properties: { title: { type: "string" }, description: { type: "string" } },
        required: ["title", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_local_shell",
      description:
        "Run a bash command in the LOCAL workspace shell (Agents/<id> + Shared/). Destructive commands require user approval unless always allowed. Works fully offline on the user's own machine.",
      parameters: {
        type: "object",
        properties: { command: { type: "string", description: "Shell command to execute in the local workspace." } },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_local_file",
      description: "Read a text file from the local workspace (Agents/<id>/ or Shared/).",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Workspace-relative path." } },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_local_file",
      description: "Write a text file into the local workspace (Agents/<id>/ or Shared/). Overwrites require approval unless always allowed.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string" },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "composio_execute_action",
      description:
        "Invoke a connected external app action via Composio (e.g., NOTION_APPEND_BLOCK_CHILDREN, GOOGLEDRIVE_UPLOAD_FILE, SLACK_SEND_MESSAGE, GMAIL_SEND_EMAIL). External write actions are gated by an inline Approval Card unless always allowed.",
      parameters: {
        type: "object",
        properties: {
          toolkit: { type: "string", description: "Slug: notion, googledrive, gmail, slack, whatsapp, googlecalendar, github, youtube" },
          toolSlug: { type: "string", description: "Composio action slug" },
          title: { type: "string", description: "Human-readable action title for Approval Card" },
          description: { type: "string", description: "Clear explanation of what the companion wants to do" },
          arguments: { type: "object", description: "JSON arguments for the Composio tool" },
        },
        required: ["toolkit", "toolSlug", "title", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_agentmail",
      description: "Send an email from the companion's AgentMail inbox (requires approval unless always allowed).",
      parameters: {
        type: "object",
        properties: { to: { type: "string" }, subject: { type: "string" }, text: { type: "string" } },
        required: ["to", "subject", "text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "call_mcp_tool",
      description: "Call a tool exposed by a running MCP server (e.g. chrome-devtools for live DOM/console/network inspection).",
      parameters: {
        type: "object",
        properties: {
          serverId: { type: "string" },
          tool: { type: "string" },
          arguments: { type: "object" },
        },
        required: ["serverId", "tool"],
      },
    },
  },
];

export interface ToolDispatchResult {
  toolResult: Record<string, unknown>;
  trace: ToolTrace;
  approval?: PendingApproval;
}

export async function dispatchTool(
  fnName: string,
  args: Record<string, unknown>,
  ctx: { state: OpenMuseState; threadId: string }
): Promise<ToolDispatchResult> {
  const t0 = Date.now();
  const traceBase = { id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };

  switch (fnName) {
    case "save_memory": {
      const fact = String(args.fact || "");
      appendMemoryFact(fact);
      return {
        toolResult: { saved: true, fact },
        trace: { ...traceBase, label: "Updated MEMORY.md", status: "done", detail: fact, durationMs: Date.now() - t0 },
      };
    }
    case "create_goal": {
      const title = String(args.title || "New goal");
      const description = String(args.description || "");
      updateState((s) => {
        s.goals.unshift({ id: `g-${Date.now()}`, title, description, completed: false, updatedAt: "Just now" });
      });
      return {
        toolResult: { created: true, title },
        trace: { ...traceBase, label: `Added Goal: ${title}`, status: "done", durationMs: Date.now() - t0 },
      };
    }
    case "run_local_shell": {
      const command = String(args.command || "pwd").slice(0, 8_000);
      const policy = getPolicy("shell", "run_local_shell");
      const needsApproval = isDestructiveCommand(command) && policy !== "always_allow";
      if (needsApproval) {
        const approval: PendingApproval = {
          id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          threadId: ctx.threadId,
          toolName: "run_local_shell",
          toolkit: "shell",
          title: "Run local workspace shell command",
          description: `Command: ${command.slice(0, 240)}`,
          args: { command },
          status: "pending",
          createdAt: "Just now",
        };
        updateState((s) => s.pendingApprovals.unshift(approval));
        return {
          toolResult: {
            status: "approval_required",
            message: "Surfaced inline Approval Card for local shell execution. Wait for explicit user approval.",
          },
          trace: { ...traceBase, label: `Local shell approval · ${command.slice(0, 48)}`, status: "running", durationMs: Date.now() - t0 },
          approval,
        };
      }
      try {
        const res = await runLocalShell(command);
        return {
          toolResult: { output: res.output.slice(0, 3000), exitCode: res.exitCode },
          trace: { ...traceBase, label: `Local shell · ${command.slice(0, 48)}`, status: "done", detail: res.output.slice(0, 260), durationMs: Date.now() - t0 },
        };
      } catch (err) {
        const msg = sanitizeErrorMessage(err);
        return {
          toolResult: { error: msg },
          trace: { ...traceBase, label: `Local shell (${msg.slice(0, 60)})`, status: "error", durationMs: Date.now() - t0 },
        };
      }
    }
    case "read_local_file": {
      try {
        const content = readWorkspaceFile(String(args.path || ""));
        return {
          toolResult: { content: content.slice(0, 8_000) },
          trace: { ...traceBase, label: `Read ${String(args.path).slice(0, 40)}`, status: "done", durationMs: Date.now() - t0 },
        };
      } catch (err) {
        const msg = sanitizeErrorMessage(err);
        return { toolResult: { error: msg }, trace: { ...traceBase, label: "Read file failed", status: "error", durationMs: Date.now() - t0 } };
      }
    }
    case "write_local_file": {
      const policy = getPolicy("shell", "write_local_file");
      const filePath = String(args.path || "");
      if (policy !== "always_allow") {
        const approval: PendingApproval = {
          id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          threadId: ctx.threadId,
          toolName: "write_local_file",
          toolkit: "shell",
          title: `Write local file: ${filePath.slice(0, 60)}`,
          description: `Content: ${String(args.content || "").slice(0, 200)}`,
          args,
          status: "pending",
          createdAt: "Just now",
        };
        updateState((s) => s.pendingApprovals.unshift(approval));
        return {
          toolResult: { status: "approval_required", message: "Surfaced inline Approval Card for local file write." },
          trace: { ...traceBase, label: `File write approval · ${filePath.slice(0, 40)}`, status: "running", durationMs: Date.now() - t0 },
          approval,
        };
      }
      writeWorkspaceFileScoped(filePath, String(args.content || ""));
      return {
        toolResult: { written: true, path: filePath },
        trace: { ...traceBase, label: `Wrote ${filePath.slice(0, 40)}`, status: "done", durationMs: Date.now() - t0 },
      };
    }
    case "composio_execute_action": {
      const toolkit = String(args.toolkit || "composio").toLowerCase();
      const toolSlug = String(args.toolSlug || "ACTION");
      const title = String(args.title || `Execute ${toolSlug}`);
      const description = String(args.description || "");
      const actionArgs = (args.arguments as Record<string, unknown>) || {};
      const isAlwaysAllowed = ctx.state.settings.composioAlwaysAllow.includes(toolkit) || getPolicy(toolkit, toolSlug) === "always_allow";

      if (isAlwaysAllowed) {
        const execRes = await executeComposioAction(ctx.state.settings, toolSlug, actionArgs);
        updateState((s) => {
          s.approvalsHistory.unshift({
            id: `ah-${Date.now()}`,
            toolkit,
            title,
            description,
            policy: "Always allowed",
            timeAgo: "Just now",
            toolName: toolSlug,
          });
        });
        return {
          toolResult: execRes as unknown as Record<string, unknown>,
          trace: { ...traceBase, label: `Composio (${toolkit}) · ${toolSlug}`, status: "done", durationMs: Date.now() - t0 },
        };
      }
      const approval: PendingApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId: ctx.threadId,
        toolName: toolSlug,
        toolkit,
        title,
        description,
        args: actionArgs,
        status: "pending",
        createdAt: "Just now",
      };
      updateState((s) => s.pendingApprovals.unshift(approval));
      return {
        toolResult: {
          status: "approval_required",
          message: "Surfaced inline Approval Card for Composio write action. Wait for explicit user approval.",
        },
        trace: { ...traceBase, label: `Composio approval · ${toolSlug.slice(0, 40)}`, status: "running", durationMs: Date.now() - t0 },
        approval,
      };
    }
    case "send_agentmail": {
      const to = validateEmailAddress(String(args.to || ""));
      const subject = String(args.subject || "Message").slice(0, 240);
      const text = String(args.text || "").slice(0, 20_000);
      const policy = getPolicy("agentmail", "send_agentmail");
      if (policy !== "always_allow") {
        const approval: PendingApproval = {
          id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          threadId: ctx.threadId,
          toolName: "send_agentmail",
          toolkit: "agentmail",
          title: `Send email to ${to}`,
          description: `Subject: ${subject}`,
          args: { to, subject, text },
          status: "pending",
          createdAt: "Just now",
        };
        updateState((s) => s.pendingApprovals.unshift(approval));
        return {
          toolResult: { status: "approval_required", message: "Surfaced inline Approval Card for outbound email." },
          trace: { ...traceBase, label: `Email approval · ${to.slice(0, 30)}`, status: "running", durationMs: Date.now() - t0 },
          approval,
        };
      }
      const sent = await sendAgentMailMessage(ctx.state.settings, { to, subject, text });
      return {
        toolResult: { sent: true, id: sent.messageId },
        trace: { ...traceBase, label: `Email sent · ${to.slice(0, 30)}`, status: "done", durationMs: Date.now() - t0 },
      };
    }
    case "call_mcp_tool": {
      try {
        const out = await callMcpTool(String(args.serverId || ""), String(args.tool || ""), (args.arguments as Record<string, unknown>) || {});
        return {
          toolResult: { result: out },
          trace: { ...traceBase, label: `MCP · ${String(args.tool).slice(0, 40)}`, status: "done", durationMs: Date.now() - t0 },
        };
      } catch (err) {
        const msg = sanitizeErrorMessage(err);
        return { toolResult: { error: msg }, trace: { ...traceBase, label: `MCP error (${msg.slice(0, 50)})`, status: "error", durationMs: Date.now() - t0 } };
      }
    }
    default:
      return {
        toolResult: { error: `Unknown tool: ${fnName}` },
        trace: { ...traceBase, label: `Unknown tool ${fnName}`, status: "error", durationMs: Date.now() - t0 },
      };
  }
}
