export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/settings — companion profile + runtime settings + encrypted vault
 * secrets (spec §3.2: secrets go into the AES-256-GCM vault / Android Keystore,
 * never plaintext .env files).
 */
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import { sealSecret, deleteSecret, hasSecret } from "@/core/providers/vault";
import { sanitizeErrorMessage, validateSafeAssetUrl, validateExternalUrl, validateSlugOrId, sanitizeEnvValue } from "@/lib/security";
import type { CompanionProfile, RuntimeSettings } from "@/lib/types";

export async function GET() {
  const state = loadState();
  return NextResponse.json({
    companion: state.companion,
    settings: state.settings,
    // Never expose secret values — only presence flags.
    secrets: {
      COMPOSIO_API_KEY: hasSecret("composio") || Boolean(process.env.COMPOSIO_API_KEY),
      AGENTMAIL_API_KEY: hasSecret("agentmail") || Boolean(process.env.AGENTMAIL_API_KEY),
      OPENMOMO_GATEWAY_TOKEN: hasSecret("openmomo") || Boolean(process.env.OPENMOMO_GATEWAY_TOKEN),
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      companion?: Partial<CompanionProfile>;
      settings?: Partial<RuntimeSettings>;
      secrets?: Record<string, string>;
    };

    const state = loadState();

    if (body.companion && typeof body.companion === "object") {
      const c = body.companion;
      const companion = state.companion;
      if (typeof c.name === "string" && c.name.trim()) companion.name = c.name.trim().slice(0, 64);
      if (typeof c.vibe === "string" && c.vibe.trim()) companion.vibe = c.vibe.trim().slice(0, 120);
      if (typeof c.emoji === "string" && c.emoji.trim()) companion.emoji = c.emoji.trim().slice(0, 8);
      if (typeof c.avatarUrl === "string") companion.avatarUrl = validateSafeAssetUrl(c.avatarUrl);
      if (typeof c.standingAvatarUrl === "string") companion.standingAvatarUrl = validateSafeAssetUrl(c.standingAvatarUrl);
      if (typeof c.voiceId === "string" && c.voiceId.trim()) companion.voiceId = sanitizeEnvValue(c.voiceId).slice(0, 128);
      if (typeof c.voiceName === "string" && c.voiceName.trim()) companion.voiceName = c.voiceName.trim().slice(0, 64);
      if (typeof c.cohostVoiceId === "string" && c.cohostVoiceId.trim()) companion.cohostVoiceId = sanitizeEnvValue(c.cohostVoiceId).slice(0, 128);
    }

    if (body.settings && typeof body.settings === "object") {
      const s = body.settings;
      const settings = state.settings;
      if (typeof s.llmProvider === "string") settings.llmProvider = sanitizeEnvValue(s.llmProvider).slice(0, 128);
      if (typeof s.llmModel === "string") settings.llmModel = sanitizeEnvValue(s.llmModel).slice(0, 256);
      if (typeof s.customBaseUrl === "string") {
        settings.customBaseUrl = s.customBaseUrl.trim()
          ? validateExternalUrl(s.customBaseUrl, { allowLoopbackHttp: true, fieldName: "Custom LLM Base URL" })
          : "";
      }
      if (typeof s.openmomoGatewayUrl === "string") {
        settings.openmomoGatewayUrl = s.openmomoGatewayUrl.trim()
          ? validateExternalUrl(s.openmomoGatewayUrl, { allowLoopbackHttp: true, fieldName: "OpenMomo Gateway URL" })
          : "";
      }
      if (typeof s.composioEntityId === "string" && s.composioEntityId.trim()) {
        settings.composioEntityId = validateSlugOrId(s.composioEntityId, "Composio entity ID", 128);
      }
      if (Array.isArray(s.composioAlwaysAllow)) {
        settings.composioAlwaysAllow = s.composioAlwaysAllow
          .filter((x): x is string => typeof x === "string")
          .map((x) => validateSlugOrId(x, "Toolkit slug", 64))
          .slice(0, 64);
      }
      if (typeof s.agentMailInboxId === "string") {
        settings.agentMailInboxId = sanitizeEnvValue(s.agentMailInboxId).slice(0, 254);
      }
      if (typeof s.feedPrompt === "string") settings.feedPrompt = s.feedPrompt.slice(0, 2000);
      if (typeof s.feedSyncPodcast === "boolean") settings.feedSyncPodcast = s.feedSyncPodcast;
      if (typeof s.invitesRemaining === "number" && Number.isFinite(s.invitesRemaining)) {
        settings.invitesRemaining = Math.max(0, Math.min(99, Math.floor(s.invitesRemaining)));
      }
      if (typeof s.mobileShellEnabled === "boolean") settings.mobileShellEnabled = s.mobileShellEnabled;
      if (typeof s.storageBudgetMb === "number" && Number.isFinite(s.storageBudgetMb)) {
        settings.storageBudgetMb = Math.max(100, Math.min(2048, Math.floor(s.storageBudgetMb)));
      }
      if (typeof s.activeSubscription === "string") settings.activeSubscription = sanitizeEnvValue(s.activeSubscription).slice(0, 64);
      if (typeof s.autoCompact === "boolean") settings.autoCompact = s.autoCompact;
    }

    // Secrets → encrypted vault (spec §3.2). Keys map to stable vault refs.
    if (body.secrets && typeof body.secrets === "object") {
      const VAULT_MAP: Record<string, string> = {
        COMPOSIO_API_KEY: "composio",
        AGENTMAIL_API_KEY: "agentmail",
        OPENMOMO_GATEWAY_TOKEN: "openmomo",
      };
      for (const [k, v] of Object.entries(body.secrets)) {
        const ref = VAULT_MAP[k];
        if (!ref) continue;
        if (typeof v === "string" && v.trim()) {
          sealSecret(sanitizeEnvValue(v), ref);
        } else if (v === "") {
          deleteSecret(ref);
        }
      }
    }

    saveState(state);
    return NextResponse.json({ companion: state.companion, settings: state.settings });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
