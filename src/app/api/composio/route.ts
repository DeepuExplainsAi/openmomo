export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import {
  OPENMOMO_CONNECTORS,
  executeComposioAction,
  initiateComposioConnection,
  listComposioConnectors,
} from "@/lib/composio";
import { sanitizeErrorMessage, validateSlugOrId } from "@/lib/security";

const ALLOWED_TOOLKITS = new Set<string>(OPENMOMO_CONNECTORS.map((c) => c.slug));
const ALLOWED_POLICY_SLUGS = new Set<string>([...ALLOWED_TOOLKITS, "shell", "agentmail"]);

export async function GET() {
  const state = loadState();
  const data = await listComposioConnectors(state.settings);
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "connect" | "execute" | "toggle_always_allow";
      toolkit?: string;
      toolSlug?: string;
      arguments?: Record<string, unknown>;
    };
    const state = loadState();

    if (body.action === "connect" && body.toolkit) {
      const slug = body.toolkit.trim().toLowerCase();
      if (!ALLOWED_TOOLKITS.has(slug)) {
        return NextResponse.json({ error: "Unsupported Composio toolkit." }, { status: 400 });
      }
      const res = await initiateComposioConnection(state.settings, slug);
      return NextResponse.json(res);
    }

    if (body.action === "execute" && body.toolSlug) {
      const toolkit = (body.toolkit || "").trim().toLowerCase();
      if (!toolkit || !ALLOWED_TOOLKITS.has(toolkit)) {
        return NextResponse.json(
          { error: "Toolkit slug is required for Composio action execution." },
          { status: 400 }
        );
      }
      if (!state.settings.composioAlwaysAllow.includes(toolkit)) {
        return NextResponse.json(
          {
            error: `Direct execution for "${toolkit}" is blocked unless explicitly marked Always Allowed. Use the Approval Card flow.`,
          },
          { status: 403 }
        );
      }
      const safeSlug = validateSlugOrId(body.toolSlug, "Composio toolSlug", 128);
      const res = await executeComposioAction(
        state.settings,
        safeSlug,
        body.arguments || {}
      );
      return NextResponse.json(res);
    }

    if (body.action === "toggle_always_allow" && body.toolkit) {
      const slug = body.toolkit.trim().toLowerCase();
      if (!ALLOWED_POLICY_SLUGS.has(slug)) {
        return NextResponse.json({ error: "Unsupported toolkit policy slug." }, { status: 400 });
      }
      const set = new Set(state.settings.composioAlwaysAllow);
      if (set.has(slug)) set.delete(slug);
      else set.add(slug);
      state.settings.composioAlwaysAllow = Array.from(set);
      saveState(state);
      return NextResponse.json({ alwaysAllow: state.settings.composioAlwaysAllow });
    }

    return NextResponse.json({ error: "Invalid Composio request" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
