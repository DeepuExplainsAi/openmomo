export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/voice/tts — offline ONNX text-to-speech (spec §4.2).
 * Replaces the paid ElevenLabs API: synthesizes WAV locally via the
 * downloaded Piper / Sherpa-ONNX voice pack. Zero API cost, 100% offline.
 */
import { NextResponse } from "next/server";
import { synthesizeSpeech, listVoicePacks } from "@/core/voice/manager";
import { sanitizeErrorMessage } from "@/lib/security";

const MAX_TTS_CHARS = 4_000;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { text: string; voiceId?: string };
    const text = String(body.text || "").trim();
    if (!text) return NextResponse.json({ error: "Text is required." }, { status: 400 });
    if (text.length > MAX_TTS_CHARS) {
      return NextResponse.json({ error: `Text exceeds ${MAX_TTS_CHARS} character limit.` }, { status: 400 });
    }

    const packs = listVoicePacks().filter((p) => p.kind === "tts" && p.installed);
    const packId = (body.voiceId && packs.find((p) => p.id === body.voiceId)?.id) || packs[0]?.id;
    if (!packId) {
      return NextResponse.json(
        { error: "No offline voice pack installed. Open Settings → Offline Voice and download a voice pack (~30–80 MB)." },
        { status: 409 }
      );
    }

    const wav = await synthesizeSpeech(text, packId);
    return new NextResponse(new Uint8Array(wav), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(wav.length),
        "X-Voice-Pack": packId,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
