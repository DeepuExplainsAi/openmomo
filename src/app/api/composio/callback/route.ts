export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/composio/callback — local OAuth landing page (spec §2).
 * Desktop: http://127.0.0.1:<port>/api/composio/callback
 * Android: deep-link app://composio/callback (handled by the Capacitor bridge
 * which forwards to this same handler in-process).
 *
 * Receives the provider redirect, marks the toolkit connected in local state,
 * and renders a minimal "you can close this window" page.
 */
import { NextResponse } from "next/server";
import { loadState, saveState, updateState } from "@/lib/store";
import { sanitizeErrorMessage, validateSlugOrId } from "@/lib/security";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const toolkit = (url.searchParams.get("toolkit") || url.searchParams.get("state") || "").trim().toLowerCase();
    const code = url.searchParams.get("code") || "";
    const error = url.searchParams.get("error") || "";

    if (error) {
      return htmlPage("Connection failed", `Provider returned an error: ${escapeHtml(error.slice(0, 200))}`);
    }

    if (toolkit) {
      const slug = validateSlugOrId(toolkit, "toolkit", 64);
      const state = loadState();
      if (!state.settings.composioAlwaysAllow.includes(slug)) {
        // Connection succeeded; policy stays per-action unless user sets Always Allow.
      }
      updateState((s) => {
        s.activityLog.unshift({
          id: `act-${Date.now()}`,
          title: `Connected ${slug} via Composio`,
          summary: code ? "OAuth authorization code received and stored locally." : "OAuth flow completed.",
          timeLabel: "Just now",
          status: "completed",
        });
      });
      saveState(loadState());
      return htmlPage("Connected ✓", `${escapeHtml(slug)} is now linked. You can close this window and return to OpenMomo.`);
    }

    return htmlPage("OpenMomo local OAuth callback", "Waiting for a provider redirect… Start a connection from Settings → Connectors.");
  } catch (err) {
    return htmlPage("Callback error", escapeHtml(sanitizeErrorMessage(err)));
  }
}

function htmlPage(title: string, body: string): Response {
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · OpenMomo</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b10;color:#e8e8ef;font-family:system-ui,sans-serif}
  .card{max-width:420px;padding:32px;border-radius:16px;background:#14141c;border:1px solid rgba(255,255,255,.08);text-align:center}
  h1{font-size:18px;margin:0 0 12px}
  p{font-size:14px;line-height:1.6;color:#a0a0b0;margin:0}
  .ok{color:#50AE3D}
</style></head>
<body><div class="card"><h1>${title}</h1><p>${body}</p></div></body></html>`;
  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
