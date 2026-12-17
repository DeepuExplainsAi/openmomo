"use client";

import React, { useEffect, useRef, useState } from "react";
import type { CompanionProfile } from "@/lib/types";
import { HangupIcon, MicIcon, SpeakerIcon } from "./icons";

interface VoiceCallPiPProps {
  companion: CompanionProfile;
  threadId: string;
  onHangup: () => void;
  onTranscriptTurn: (userText: string, aiText: string) => void;
}

/**
 * Exact 1:1 floating #000000 portrait PiP widget with full-body standing companion
 * and frosted glass pill bar [Speaker | Mic | Red Hangup].
 *
 * Local-first offline voice pipeline (spec §4.2):
 *   mic (MediaRecorder) → /api/voice/stt (Sherpa/Whisper, offline)
 *   → /api/chat (token streaming) → /api/voice/tts (Piper/Sherpa ONNX, offline)
 *   → playback. Zero cloud voice APIs, zero per-minute cost.
 */
export function VoiceCallPiP({ companion, threadId, onHangup, onTranscriptTurn }: VoiceCallPiPProps) {
  const [speakerOn, setSpeakerOn] = useState(true);
  const [muted, setMuted] = useState(false);
  const [modeLabel, setModeLabel] = useState("Voice PiP · Connecting local engines...");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/voice/packs");
        const data = (await res.json()) as {
          packs: { kind: string; installed: boolean }[];
          engines: { id: string; installed: boolean }[];
        };
        if (!active) return;
        const ttsReady = data.packs.some((p) => p.kind === "tts" && p.installed);
        const sttReady = data.packs.some((p) => p.kind === "stt" && p.installed);
        if (ttsReady && sttReady) setModeLabel("Offline voice ready · Click mic to speak");
        else setModeLabel("Download voice packs in Settings → Offline Voice");
      } catch {
        if (active) setModeLabel("Voice PiP ready");
      }
    })();
    return () => {
      active = false;
      audioRef.current?.pause();
    };
  }, []);

  const playTtsReply = async (text: string) => {
    if (!speakerOn) return;
    setIsSpeaking(true);
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voiceId: companion.voiceId }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          setIsSpeaking(false);
          URL.revokeObjectURL(url);
        };
        await audio.play();
        return;
      }
    } catch {
      // fall through to browser synthesis
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.onend = () => setIsSpeaking(false);
      window.speechSynthesis.speak(u);
    } else {
      setIsSpeaking(false);
    }
  };

  /** Streams a chat reply over SSE and returns the full text. */
  const streamChatReply = async (spoken: string): Promise<string> => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId, content: spoken, viaVoice: true }),
    });
    if (!res.ok || !res.body) return "All systems calm and steady.";
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) >= 0) {
        const chunk = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 2);
        if (!chunk.startsWith("data: ")) continue;
        try {
          const ev = JSON.parse(chunk.slice(6)) as { type: string; text?: string; message?: { content: string } };
          if (ev.type === "token" && ev.text) text += ev.text;
          if (ev.type === "done" && ev.message?.content) text = ev.message.content;
        } catch {
          /* skip */
        }
      }
    }
    return text || "All systems calm and steady.";
  };

  const handleMicPress = async () => {
    if (isListening && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        setModeLabel("Transcribing offline...");
        const fd = new FormData();
        fd.append("file", blob, "call.webm");
        let spoken = "";
        try {
          const sttRes = await fetch("/api/voice/stt", { method: "POST", body: fd });
          if (sttRes.ok) {
            const sttData = (await sttRes.json()) as { text?: string };
            spoken = sttData.text?.trim() || "";
          } else {
            const err = (await sttRes.json().catch(() => ({}))) as { error?: string };
            setModeLabel(err.error?.slice(0, 46) || "STT pack not installed");
          }
        } catch {
          spoken = "";
        }
        if (!spoken) {
          setModeLabel("Offline voice ready · Click mic to speak");
          return;
        }
        setModeLabel("Thinking locally...");
        const reply = await streamChatReply(spoken);
        onTranscriptTurn(spoken, reply);
        setModeLabel(`${companion.name} speaking...`);
        await playTtsReply(reply);
        setModeLabel("Offline voice ready · Click mic to speak");
      };
      mediaRecRef.current = mr;
      mr.start();
      setIsListening(true);
      setModeLabel("Listening... click mic to finish");
    } catch {
      setMuted((m) => !m);
    }
  };

  const handleHangup = () => {
    audioRef.current?.pause();
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      mediaRecRef.current.stop();
    }
    onHangup();
  };

  return (
    <div className="relative flex h-[368px] w-[224px] flex-col items-center justify-end overflow-hidden rounded-[28px] border border-white/[0.08] bg-black shadow-[0_20px_50px_rgba(0,0,0,0.68)]">
      {/* Subtle live status pill at top */}
      <div className="absolute top-3 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 backdrop-blur-sm">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            isListening
              ? "animate-pulse-dot bg-[#4591F7]"
              : isSpeaking
                ? "animate-pulse-dot bg-[#50AE3D]"
                : "bg-[#50AE3D]"
          }`}
        />
        <span className="max-w-[164px] truncate text-[10.5px] font-medium text-white/80">{modeLabel}</span>
      </div>

      {/* Standing Companion Full-Body Portrait */}
      <img
        src={companion.standingAvatarUrl}
        alt={companion.name}
        className={`pointer-events-none absolute top-[18px] left-0 h-[332px] w-[224px] object-contain transition-transform duration-300 ${
          isSpeaking ? "scale-[1.03]" : "scale-100"
        }`}
      />

      {/* Exact Frosted Glass Control Pill */}
      <div
        className="relative z-20 mb-4 flex h-[46px] w-[152px] items-center justify-evenly rounded-full border border-white/30 px-2 backdrop-blur-md"
        style={{ backgroundColor: "rgba(150, 152, 156, 0.88)" }}
      >
        <button
          type="button"
          onClick={() => setSpeakerOn((s) => !s)}
          title={speakerOn ? "Mute speaker" : "Unmute speaker"}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-opacity cursor-pointer ${
            speakerOn ? "opacity-100" : "opacity-40"
          }`}
        >
          <SpeakerIcon size={18} color="#141415" />
        </button>

        <button
          type="button"
          onClick={handleMicPress}
          title={isListening ? "Stop speaking" : "Tap to speak"}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-all cursor-pointer ${
            isListening
              ? "bg-[#4591F7] text-white"
              : muted
                ? "opacity-40"
                : "opacity-100 hover:bg-black/10"
          }`}
        >
          <MicIcon size={18} color={isListening ? "#FFFFFF" : "#141415"} />
        </button>

        <button
          type="button"
          onClick={handleHangup}
          title="End call"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/10 cursor-pointer"
        >
          <HangupIcon size={22} color="#C9363E" />
        </button>
      </div>
    </div>
  );
}
