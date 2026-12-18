export const dynamic = 'force-dynamic';
export const revalidate = 0;
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { loadState, saveState } from "@/lib/store";
import { generateStructuredJson } from "@/core/chat/structured";
import { synthesizeSpeech, listVoicePacks, wavToFloat, floatToWav } from "@/core/voice/manager";
import { sanitizeErrorMessage } from "@/lib/security";
import type { PodcastEpisode } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      showName?: string;
      topic?: string;
      cadence?: string;
      synthesizeAudio?: boolean;
    };
    const state = loadState();
    const showName = body.showName?.trim() || "Daily Briefing";
    const dateStr = new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    const feedSummary = state.feedItems
      .slice(0, 4)
      .map((f) => `- ${f.title}: ${f.linkLabel}${f.bodyAfterLink}`)
      .join("\n");

    const scriptObj = await generateStructuredJson<{
      title: string;
      summary: string;
      lines: { speaker: "Host" | "Alex"; text: string }[];
    }>(
      state,
      `Write a punchy two-host podcast episode between ${state.companion.name} and Alex (6-8 short conversational lines total). Return JSON: { "title": string, "summary": string, "lines": [{ "speaker": "Host" | "Alex", "text": string }] }.`,
      `Show: ${showName} (${dateStr})\nFocus: ${body.topic || state.settings.feedPrompt}\nRecent Feed:\n${feedSummary}`
    );

    const lines = scriptObj?.lines?.length
      ? scriptObj.lines
      : [
          {
            speaker: "Host" as const,
            text: `Welcome to ${showName} for ${dateStr}. I'm ${state.companion.name}, here with Alex.`,
          },
          {
            speaker: "Alex" as const,
            text: `Today we're covering ${body.topic || "your latest Feed highlights and topics of interest"}.`,
          },
          {
            speaker: "Host" as const,
            text: `Connect a model in Settings and download an offline voice pack to generate fully custom narrated episodes automatically.`,
          },
        ];

    const id = `pod-${Date.now()}`;
    let audioUrl: string | undefined;

    if (body.synthesizeAudio !== false && listVoicePacks().some((p) => p.kind === "tts" && p.installed)) {
      // Offline two-host synthesis (spec §4.2): Host = companion voice pack,
      // Alex = co-host voice pack. WAV segments are merged into one episode.
      const packs = listVoicePacks().filter((p) => p.kind === "tts" && p.installed);
      const hostPack = packs.find((p) => p.id.includes("amy"))?.id || packs[0]?.id;
      const cohostPack = packs.find((p) => p.id.includes("ryan"))?.id || hostPack;
      const segments: { samples: Float32Array; sampleRate: number }[] = [];
      for (const line of lines.slice(0, 8)) {
        const packId = line.speaker === "Alex" ? cohostPack : hostPack;
        if (!packId) continue;
        const buf = await synthesizeSpeech(line.text, packId);
        segments.push(wavToFloat(buf));
      }
      if (segments.length > 0) {
        const sampleRate = segments[0].sampleRate;
        const merged: number[] = [];
        for (const seg of segments) {
          const ratio = seg.sampleRate / sampleRate;
          for (let i = 0; i < seg.samples.length; i += Math.max(1, Math.round(ratio))) {
            merged.push(seg.samples[Math.min(seg.samples.length - 1, Math.round(i * ratio))]);
          }
          // ~250ms inter-turn pause
          for (let p = 0; p < sampleRate / 4; p++) merged.push(0);
        }
        const combined = floatToWav(Float32Array.from(merged), sampleRate);
        const audioPath = path.join(process.cwd(), "data", "podcasts", `${id}.wav`);
        fs.mkdirSync(path.dirname(audioPath), { recursive: true });
        fs.writeFileSync(audioPath, combined, { mode: 0o600 });
        audioUrl = `/api/podcasts/audio/${id}`;
      }
    }

    const nextNum = (state.podcasts[0]?.number || 0) + 1;
    const episode: PodcastEpisode = {
      id,
      number: nextNum,
      title: scriptObj?.title || `${showName}: ${dateStr}`,
      description:
        scriptObj?.summary ||
        `${state.companion.name} and Alex cover ${body.topic || "today's curated stories from your Feed"}.`,
      durationLabel: audioUrl ? "2 min" : "5 min",
      durationSeconds: audioUrl ? 120 : 300,
      coverImage: "/assets/design/podcast-cover-1.svg",
      audioUrl,
      script: lines
        .map((l) => `${l.speaker === "Alex" ? "Alex" : state.companion.name}: ${l.text}`)
        .join("\n"),
      publishedAt: new Date().toISOString(),
    };

    state.podcasts.unshift(episode);
    state.activityLog.unshift({
      id: `al-${Date.now()}`,
      title: `Generated podcast: ${episode.title}`,
      summary: audioUrl
        ? "Synthesized two-host offline voice audio & updated RSS feed"
        : "Drafted two-host script (download an offline TTS voice pack for audio synthesis)",
      timeLabel: "Just now",
      status: "completed",
    });
    saveState(state);

    return NextResponse.json({ episode, podcasts: state.podcasts });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(err) },
      { status: 500 }
    );
  }
}
