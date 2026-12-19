export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/runtimes — Desktop Managed CLI Runtime Manager (spec §3.1).
 *   GET                       → runtime statuses + update-check results
 *   POST { action: "install",  runtimeId }   → download + SHA-256 pin + install
 *   POST { action: "login",    runtimeId }   → native personal-account login
 *   POST { action: "remove",   runtimeId }
 *   POST { action: "check_updates" }
 */
import { NextResponse } from "next/server";
import fs from "node:fs";
import { listRuntimes, installRuntime, triggerNativeLogin, checkRuntimeUpdates, RUNTIME_CATALOG } from "@/core/providers/runtime-manager";
import { listSubscriptionSessions, exchangePastedCode, signOutSubscription, SUBSCRIPTION_PROVIDERS } from "@/core/providers/subscription";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET() {
  return NextResponse.json({
    runtimes: listRuntimes(),
    catalog: RUNTIME_CATALOG.map((d) => ({ id: d.id, displayName: d.displayName, freeTier: d.freeTier })),
    subscription: {
      providers: SUBSCRIPTION_PROVIDERS.map((p) => ({ id: p.id, name: p.name, oauthUrl: p.oauthUrl, supportsDeviceCode: p.supportsDeviceCode, freeTier: p.freeTier })),
      sessions: listSubscriptionSessions(),
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "install" | "login" | "remove" | "check_updates" | "exchange_code";
      runtimeId?: string;
      providerId?: string;
      code?: string;
    };

    if (body.action === "install") {
      const status = await installRuntime(String(body.runtimeId || ""));
      return NextResponse.json({ ok: true, runtime: status });
    }
    if (body.action === "login") {
      const origin = new URL(req.headers.get('origin') || 'https://invalid');
      if(!['127.0.0.1','localhost','[::1]'].includes(origin.hostname)||origin.host!==req.headers.get('host'))return NextResponse.json({error:'Sign in from the laptop app.'},{status:403});
      return NextResponse.json(await triggerNativeLogin(String(body.runtimeId || "")));
    }
    if (body.action === "remove") {
      const status = listRuntimes().find((r) => r.id === body.runtimeId);
      if (status && fs.existsSync(status.installPath)) {
        try {
          fs.rmSync(status.installPath, { force: true });
        } catch {
          /* ignore */
        }
      }
      return NextResponse.json({ ok: true });
    }
    if (body.action === "check_updates") {
      return NextResponse.json({ results: await checkRuntimeUpdates() });
    }
    if (body.action === "exchange_code") {
      // Android OAuth / Device-Code paste flow (spec §3.1).
      const res = await exchangePastedCode(String(body.providerId || ""), String(body.code || ""));
      return NextResponse.json(res);
    }
    if (body.action === "signout_subscription") {
      signOutSubscription(String(body.providerId || ""));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
