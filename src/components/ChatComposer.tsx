"use client";

import React, { useRef, useState } from "react";
import { MicIcon, PlusIcon } from "./icons";

interface ChatComposerProps {
  placeholder?: string;
  disabled?: boolean;
  onSend: (text: string, opts?: { viaVoice?: boolean }) => void;
  onQuickAction?: (action: "memory" | "shell" | "composio") => void;
}

export function ChatComposer({
  placeholder = "Message",
  disabled = false,
  onSend,
  onQuickAction,
}: ChatComposerProps) {
  const [value, setValue] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [showAttach, setShowAttach] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    setValue("");
    onSend(trimmed, { viaVoice: false });
  };

  const startRecording = async () => {
    if (recording || transcribing || disabled) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size < 400) return;
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("file", blob, "voice.webm");
          const res = await fetch("/api/voice/stt", { method: "POST", body: fd });
          if (res.ok) {
            const data = (await res.json()) as { text?: string };
            if (data.text?.trim()) {
              onSend(data.text.trim(), { viaVoice: true });
            }
          } else {
            setValue((prev) =>
              prev || "Voice note captured (download an offline STT voice pack in Settings → Offline Voice)."
            );
          }
        } catch {
          setValue((prev) => prev || "Voice capture failed — check Settings → Offline Voice, or type your message.");
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      // Fallback to Web Speech API if available
      const SR =
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
      if (typeof SR === "function") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recog = new (SR as any)();
        recog.lang = "en-US";
        setRecording(true);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recog.onresult = (evt: any) => {
          const text = evt?.results?.[0]?.[0]?.transcript;
          if (text) onSend(text, { viaVoice: true });
        };
        recog.onend = () => setRecording(false);
        recog.start();
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  return (
    <div className="relative w-full max-w-[660px]">
      {showAttach && (
        <div className="absolute bottom-[58px] left-0 z-30 w-[240px] rounded-[16px] border border-[#3C3D40] bg-[#28292B] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setValue("Remember that ");
              onQuickAction?.("memory");
            }}
            className="flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[13px] text-white hover:bg-[#343638] cursor-pointer"
          >
            <span>Save to MEMORY.md</span>
            <span className="text-[11px] text-[#93969B]">OpenMomo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setValue("Run local shell: ");
              onQuickAction?.("shell");
            }}
            className="flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[13px] text-white hover:bg-[#343638] cursor-pointer"
          >
            <span>Run local workspace shell</span>
            <span className="text-[11px] text-[#93969B]">Shell</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setValue("Add to Notion via Composio: ");
              onQuickAction?.("composio");
            }}
            className="flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[13px] text-white hover:bg-[#343638] cursor-pointer"
          >
            <span>Trigger Composio Action</span>
            <span className="text-[11px] text-[#93969B]">MCP</span>
          </button>
        </div>
      )}

      <div
        className={`flex h-[48px] w-full items-center justify-between rounded-full border bg-[#323232] pl-4 pr-3 transition-colors ${
          recording
            ? "border-[#4591F7]/70"
            : "border-white/[0.06] focus-within:border-white/[0.16]"
        }`}
      >
        <div className="flex flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAttach((s) => !s)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#A1A4AA] hover:text-white cursor-pointer"
            title="Tools & quick actions"
          >
            <PlusIcon size={17} />
          </button>

          {recording ? (
            <div className="flex items-center gap-2.5">
              <span className="animate-pulse-dot h-2 w-2 rounded-full bg-[#4591F7]" />
              <span className="text-[14px] font-medium text-white">
                Listening — release or click mic to send...
              </span>
            </div>
          ) : transcribing ? (
            <span className="text-[14px] text-[#93969B]">Transcribing offline (local STT)...</span>
          ) : (
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={placeholder}
              disabled={disabled}
              className="w-full bg-transparent text-[14px] text-white placeholder-[#8C8E92] outline-none"
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => (recording ? stopRecording() : startRecording())}
          title={recording ? "Stop & send voice message" : "Record voice message (offline local STT)"}
          className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
            recording
              ? "bg-[#4591F7] text-white"
              : "text-[#D4D4D8] hover:bg-white/10 hover:text-white"
          }`}
        >
          <MicIcon size={17} />
        </button>
      </div>
    </div>
  );
}
