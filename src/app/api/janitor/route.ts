export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/janitor — Storage janitor controls (spec §5.2).
 *   GET  → current storage usage vs. soft (200 MB) / hard (300 MB) budget
 *   POST → run a sweep immediately (startup + 24 h daemon also runs it)
 */
import { NextResponse } from "next/server";
import { runJanitor, getStorageUsage } from "@/core/storage/janitor";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET() {
  return NextResponse.json({ usage: getStorageUsage() });
}

export async function POST() {
  try {
    const report = await runJanitor();
    return NextResponse.json({ report, usage: getStorageUsage() });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
