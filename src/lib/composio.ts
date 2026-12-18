import { Composio } from "@composio/core";
import type { RuntimeSettings } from "./types";
import { sanitizeErrorMessage } from "./security";

export interface ConnectorCatalogItem {
  slug: string;
  name: string;
  description: string;
  defaultPolicy: string;
  connected: boolean;
  accountId?: string;
  statusLabel: string;
  liveFromComposio: boolean;
}

export const OPENMOMO_CONNECTORS = [
  {
    slug: "notion",
    name: "Notion",
    description: "Composio · Create, edit & search pages and databases",
    defaultPolicy: "Always allowed",
  },
  {
    slug: "googledrive",
    name: "Google Drive",
    description: "Composio · Upload, organize & create shareable links",
    defaultPolicy: "Always allowed",
  },
  {
    slug: "gmail",
    name: "Gmail",
    description: "Composio · Search bookings, flights & draft replies",
    defaultPolicy: "Ask before sending",
  },
  {
    slug: "slack",
    name: "Slack",
    description: "Composio · Read workspace channels & post summaries",
    defaultPolicy: "Read-only",
  },
  {
    slug: "whatsapp",
    name: "WhatsApp",
    description: "Composio · Synced companion channel bridge",
    defaultPolicy: "Auto-sync",
  },
  {
    slug: "googlecalendar",
    name: "Google Calendar",
    description: "Composio · Reconstruct trips, check-ins & schedules",
    defaultPolicy: "Read & suggest",
  },
  {
    slug: "github",
    name: "GitHub",
    description: "Composio · Track releases, PRs & automate repos",
    defaultPolicy: "Read-only",
  },
  {
    slug: "youtube",
    name: "YouTube",
    description: "Composio · Channel analytics & collaborator invites",
    defaultPolicy: "Approval required",
  },
] as const;

function getComposioClient(): Composio | null {
  const apiKey = process.env.COMPOSIO_API_KEY;
  if (!apiKey) return null;
  return new Composio({ apiKey });
}

export async function listComposioConnectors(
  settings: RuntimeSettings
): Promise<{ live: boolean; connectors: ConnectorCatalogItem[]; error?: string }> {
  const client = getComposioClient();
  const userId = settings.composioEntityId || process.env.COMPOSIO_ENTITY_ID || "openmomo-user";

  if (!client) {
    return {
      live: false,
      connectors: OPENMOMO_CONNECTORS.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        defaultPolicy: settings.composioAlwaysAllow.includes(c.slug)
          ? "Always allowed"
          : c.defaultPolicy,
        connected: false,
        statusLabel: "Not connected",
        liveFromComposio: false,
      })),
    };
  }

  try {
    const accountsRes = await client.connectedAccounts.list({ userIds: [userId] });
    const items = accountsRes.items || [];
    const bySlug = new Map<string, { id: string; status: string }>();
    for (const acc of items) {
      const slug = (acc.toolkit?.slug || "").toLowerCase();
      if (slug) {
        bySlug.set(slug, { id: acc.id, status: acc.status || "ACTIVE" });
      }
    }

    return {
      live: true,
      connectors: OPENMOMO_CONNECTORS.map((c) => {
        const hit = bySlug.get(c.slug);
        const isActive = hit?.status?.toUpperCase() === "ACTIVE";
        return {
          slug: c.slug,
          name: c.name,
          description: c.description,
          defaultPolicy: settings.composioAlwaysAllow.includes(c.slug)
            ? "Always allowed"
            : c.defaultPolicy,
          connected: Boolean(isActive),
          accountId: hit?.id,
          statusLabel: isActive ? "Connected" : hit ? hit.status : "Connect",
          liveFromComposio: true,
        };
      }),
    };
  } catch (err) {
    return {
      live: false,
      connectors: OPENMOMO_CONNECTORS.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        defaultPolicy: c.defaultPolicy,
        connected: false,
        statusLabel: "Error",
        liveFromComposio: false,
      })),
      error: sanitizeErrorMessage(err),
    };
  }
}

export async function initiateComposioConnection(
  settings: RuntimeSettings,
  toolkitSlug: string
): Promise<{ redirectUrl: string; connectionId?: string; localCallbackUrl: string }> {
  const client = getComposioClient();
  if (!client) {
    throw new Error("COMPOSIO_API_KEY is not configured. Add it in Settings -> Models & Connectors.");
  }
  const userId = settings.composioEntityId || process.env.COMPOSIO_ENTITY_ID || "openmomo-user";
  const req = await client.toolkits.authorize(userId, toolkitSlug);
  const redirectUrl = req.redirectUrl || "";
  if (!redirectUrl) {
    throw new Error(`Composio did not return an OAuth redirect URL for ${toolkitSlug}.`);
  }
  // Spec §2: local OAuth callback landing page (desktop loopback / android deep link).
  const base = process.env.OPENMOMO_PUBLIC_URL || "http://127.0.0.1:3000";
  const localCallbackUrl = `${base}/api/composio/callback?toolkit=${encodeURIComponent(toolkitSlug)}`;
  return { redirectUrl, connectionId: req.id, localCallbackUrl };
}

export async function executeComposioAction(
  settings: RuntimeSettings,
  toolSlug: string,
  args: Record<string, unknown>
): Promise<{ live: boolean; output: unknown }> {
  const client = getComposioClient();
  const userId = settings.composioEntityId || process.env.COMPOSIO_ENTITY_ID || "openmomo-user";
  if (!client) {
    return {
      live: false,
      output: {
        simulated: true,
        message: `Executed ${toolSlug} in local demo mode. Add COMPOSIO_API_KEY in Settings to execute live against your connected account.`,
        arguments: args,
      },
    };
  }

  const res = await client.tools.execute(toolSlug, {
    userId,
    arguments: args,
    dangerouslySkipVersionCheck: true,
  });
  return { live: true, output: res };
}
