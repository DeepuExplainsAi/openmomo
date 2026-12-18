export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/voice/stt — offline speech-to-text (spec §4.2).
 * Replaces ElevenLabs Scribe: transcribes recorded audio locally via
 * Sherpa-ONNX / Whisper (downloadable voice packs).
 */
import { NextResponse } from "next/server";
import { transcribeAudio, listVoicePacks } from "@/core/voice/manager";
import { sanitizeErrorMessage } from "@/lib/security";

const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Audio file is required." }, { status: 400 });
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "Audio exceeds 12 MB limit." }, { status: 400 });
    }

    const packs = listVoicePacks().filter((p) => p.kind === "stt" && p.installed);
    const requested = form.get("packId");
    const packId = (typeof requested === "string" && packs.find((p) => p.id === requested)?.id) || packs[0]?.id;
    if (!packId) {
      return NextResponse.json(
        { error: "No offline STT pack installed. Open Settings → Offline Voice and download one." },
        { status: 409 }
      );
    }

    const audioBuffer = Buffer.from(await file.arrayBuffer());
    const text = await transcribeAudio(audioBuffer, packId, file.type || "audio/wav");
    return NextResponse.json({ text, packId });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
