export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { loadState } from "@/lib/store";
import { extractHostname, getAllowedHosts } from "@/lib/security";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getSafeOrigin(req: Request): string {
  try {
    const parsed = new URL(req.url);
    const host = extractHostname(parsed.host);
    if (getAllowedHosts().has(host) && (parsed.protocol === "http:" || parsed.protocol === "https:")) {
      return parsed.origin;
    }
  } catch {
    // fallback below
  }
  return "http://127.0.0.1:3000";
}

export async function GET(req: Request) {
  const state = loadState();
  const origin = getSafeOrigin(req);

  const itemsXml = state.podcasts
    .map((ep) => {
      const safeAudioPath =
        ep.audioUrl && ep.audioUrl.startsWith("/api/podcasts/audio/") ? ep.audioUrl : "";
      return `    <item>
      <title>${escXml(ep.title)}</title>
      <description>${escXml(ep.description)}</description>
      <guid>${escXml(ep.id)}</guid>
      <pubDate>${new Date(ep.publishedAt).toUTCString()}</pubDate>
      ${
        safeAudioPath
          ? `<enclosure url="${escXml(origin + safeAudioPath)}" type="audio/mpeg" length="1024000" />`
          : ""
      }
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>OpenMomo — Personal Podcasts</title>
    <link>${escXml(origin)}</link>
    <description>Personal AI daily podcasts hosted by ${escXml(state.companion.name)} and Alex, powered by fully local offline voice synthesis.</description>
    <language>en-us</language>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
