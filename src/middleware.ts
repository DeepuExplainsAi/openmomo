import { NextRequest, NextResponse } from "next/server";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractHost(headerVal: string | null): string {
  if (!headerVal) return "";
  const trimmed = headerVal.trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end > 0 ? trimmed.slice(0, end + 1) : trimmed;
  }
  const colonIdx = trimmed.indexOf(":");
  return colonIdx > 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

function getAllowedHosts(): Set<string> {
  const allowed = new Set<string>(LOOPBACK_HOSTS);
  const extra = process.env.OPENMUSE_ALLOWED_HOSTS || "";
  for (const raw of extra.split(",")) {
    const h = extractHost(raw);
    if (h) allowed.add(h);
  }
  return allowed;
}

function constantTimeEquals(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function getProvidedApiToken(req: NextRequest): string {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (req.headers.get("x-openmuse-token") || "").trim();
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hostHeader = req.headers.get("host");
  const reqHost = extractHost(hostHeader);
  const allowedHosts = getAllowedHosts();

  // 1. DNS-rebinding & unexpected Host header defense
  if (!reqHost || !allowedHosts.has(reqHost)) {
    return NextResponse.json(
      { error: "Forbidden host header." },
      { status: 403 }
    );
  }

  const isLocalHost = LOOPBACK_HOSTS.has(reqHost);
  const configuredToken = (process.env.OPENMUSE_API_TOKEN || "").trim();
  const isPublicPodcastRead =
    req.method === "GET" &&
    process.env.OPENMUSE_PUBLIC_PODCAST_RSS === "true" &&
    (pathname === "/api/podcasts/rss" || pathname.startsWith("/api/podcasts/audio/"));

  // 2. Fail-closed authentication for non-loopback deployments or when OPENMUSE_API_TOKEN is set
  if (!isPublicPodcastRead) {
    if (!isLocalHost && !configuredToken) {
      return NextResponse.json(
        {
          error:
            "Non-localhost access requires OPENMUSE_API_TOKEN to be configured on the server.",
        },
        { status: 403 }
      );
    }

    if (configuredToken) {
      const provided = getProvidedApiToken(req);
      if (!provided || !constantTimeEquals(provided, configuredToken)) {
        return NextResponse.json(
          { error: "Unauthorized. Provide Authorization: Bearer <OPENMUSE_API_TOKEN>." },
          { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="OpenMuse"' } }
        );
      }
    }
  }

  // 3. Cross-Site Request Forgery (CSRF) defense via Sec-Fetch-Site and Origin/Referer
  const fetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (fetchSite === "cross-site" && !isPublicPodcastRead) {
    return NextResponse.json(
      { error: "Cross-site API requests are blocked." },
      { status: 403 }
    );
  }

  if (MUTATING_METHODS.has(req.method)) {
    const normalizedHostWithPort = (hostHeader || "").trim().toLowerCase();
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        const originHost = extractHost(originUrl.host);
        const originHostWithPort = originUrl.host.toLowerCase();
        if (!allowedHosts.has(originHost) || originHostWithPort !== normalizedHostWithPort) {
          return NextResponse.json(
            { error: "Cross-origin mutation request blocked." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Malformed Origin header." },
          { status: 403 }
        );
      }
    } else {
      const referer = req.headers.get("referer");
      if (referer) {
        try {
          const refUrl = new URL(referer);
          const refHost = extractHost(refUrl.host);
          const refHostWithPort = refUrl.host.toLowerCase();
          if (!allowedHosts.has(refHost) || refHostWithPort !== normalizedHostWithPort) {
            return NextResponse.json(
              { error: "Cross-origin referer blocked." },
              { status: 403 }
            );
          }
        } catch {
          return NextResponse.json(
            { error: "Malformed Referer header." },
            { status: 403 }
          );
        }
      }
    }

    // Reject simple HTML form CSRF content types on JSON endpoints
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    const isMultipartRoute = pathname === "/api/voice/stt";
    if (!isMultipartRoute && contentType && !contentType.includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type must be application/json." },
        { status: 415 }
      );
    }
  }

  const res = NextResponse.next();
  if (!pathname.startsWith("/api/podcasts/audio/") && pathname !== "/api/podcasts/rss") {
    res.headers.set("Cache-Control", "no-store");
  }
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
