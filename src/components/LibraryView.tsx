"use client";

import React, { useEffect, useRef, useState } from "react";
import type {
  DocumentItem,
  LibrarySection,
  MediaAssetItem,
  PodcastEpisode,
  SpaceItem,
} from "@/lib/types";
import {
  AudioPlayerBadge,
  DocIcon,
  DotsVIcon,
  GlobeIcon,
  ImageIcon,
  PlusIcon,
  PodcastRssBadge,
  QrBadge,
  SearchIcon,
  SkipBack15Icon,
  SkipForward15Icon,
  SpeakerIcon,
  VideoIcon,
  WaveformIcon,
} from "./icons";

interface LibraryViewProps {
  section: LibrarySection;
  podcasts: PodcastEpisode[];
  spaces: SpaceItem[];
  documents: DocumentItem[];
  media: MediaAssetItem[];
  onSelectSection: (s: LibrarySection) => void;
  onOpenCreatePodcast: () => void;
  onOpenCreateSpace: () => void;
  onOpenSpace: (spaceId: string) => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function LibraryView({
  section,
  podcasts,
  spaces,
  documents,
  media,
  onSelectSection,
  onOpenCreatePodcast,
  onOpenCreateSpace,
  onOpenSpace,
}: LibraryViewProps) {
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [epSearch, setEpSearch] = useState("");
  const [activePodId, setActivePodId] = useState<string>(podcasts[0]?.id || "");
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(podcasts[0]?.durationSeconds || 685);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [rssCopied, setRssCopied] = useState(false);
  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);
  const [mediaFilter, setMediaFilter] = useState("All");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activePod = podcasts.find((p) => p.id === activePodId) || podcasts[0];

  useEffect(() => {
    if (activePod) {
      setDuration(activePod.durationSeconds || 685);
      setCurrentTime(0);
      setPlaying(false);
    }
  }, [activePod?.id]);

  // Simulated timer fallback when playing an episode without a synthesized MP3 file
  useEffect(() => {
    if (!playing || activePod?.audioUrl) return;
    const t = setInterval(() => {
      setCurrentTime((prev) => (prev + 1 >= duration ? 0 : prev + 1));
    }, 1000 / playbackRate);
    return () => clearInterval(t);
  }, [playing, activePod?.audioUrl, duration, playbackRate]);

  const togglePlay = () => {
    if (activePod?.audioUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = playbackRate;
        audioRef.current.play().catch(() => null);
        setPlaying(true);
      }
      return;
    }

    // Play script via browser speech preview if no MP3 yet
    if (!playing && activePod?.script && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(activePod.script);
      u.rate = playbackRate;
      u.onend = () => setPlaying(false);
      window.speechSynthesis.speak(u);
      setPlaying(true);
    } else {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setPlaying((p) => !p);
    }
  };

  const skipBy = (delta: number) => {
    const next = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(next);
    if (audioRef.current) audioRef.current.currentTime = next;
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const copyRss = () => {
    const url = `${window.location.origin}/api/podcasts/rss`;
    navigator.clipboard?.writeText(url).catch(() => null);
    setRssCopied(true);
    setTimeout(() => setRssCopied(false), 2000);
  };

  const filteredEpisodes = podcasts.filter(
    (ep) =>
      !epSearch.trim() ||
      ep.title.toLowerCase().includes(epSearch.toLowerCase()) ||
      ep.description.toLowerCase().includes(epSearch.toLowerCase())
  );

  const navBtn = (id: LibrarySection, label: string, ic: React.ReactNode) => {
    const act = section === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectSection(id)}
        className={`flex h-[36px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14px] transition-colors cursor-pointer ${
          act
            ? "bg-[#262627] font-medium text-white"
            : "text-[#D4D4D8] hover:bg-[#222224]"
        }`}
      >
        <span className={act ? "text-white" : "text-[#B4B6BC]"}>{ic}</span>
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-1 bg-[#181819]">
      {/* Library Secondary Sidebar (216px) */}
      <div className="flex h-full w-[216px] shrink-0 flex-col gap-5 border-r border-[#2B2B2D] bg-[#181819] px-3 pt-3">
        <div className="flex h-[34px] w-full items-center gap-2 rounded-full bg-[#323232] px-3">
          <SearchIcon size={14} color="#8C8E92" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-[13px] text-white placeholder-[#8C8E92] outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="px-2.5 pb-1 text-[12px] font-medium text-[#6E7176]">Files</span>
          {navBtn("spaces", "Spaces", <GlobeIcon size={16} />)}
          {navBtn("documents", "Documents", <DocIcon size={16} />)}
        </div>

        <div className="flex flex-col gap-1">
          <span className="px-2.5 pb-1 text-[12px] font-medium text-[#6E7176]">Media</span>
          {navBtn("images", "Images", <ImageIcon size={16} />)}
          {navBtn("videos", "Videos", <VideoIcon size={16} />)}
          {navBtn("podcasts", "Podcasts", <WaveformIcon size={16} />)}
        </div>
      </div>

      {/* Main Library Canvas */}
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto px-12 py-8">
        {/* PODCASTS */}
        {section === "podcasts" && (
          <div className="flex w-full max-w-[1120px] flex-col gap-6">
            {activePod?.audioUrl && (
              <audio
                ref={audioRef}
                src={activePod.audioUrl}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) =>
                  setDuration(e.currentTarget.duration || activePod.durationSeconds)
                }
                onEnded={() => setPlaying(false)}
              />
            )}

            <div className="flex items-center justify-between">
              <h1 className="text-[30px] font-bold tracking-[-0.02em] text-white">Podcasts</h1>
              <button
                type="button"
                onClick={onOpenCreatePodcast}
                className="flex h-[38px] items-center gap-[7px] rounded-full bg-[#4591F7] px-[18px] text-[13.5px] font-semibold text-white hover:bg-[#599DF8] cursor-pointer"
              >
                <PlusIcon size={15} />
                <span>Create a podcast</span>
              </button>
            </div>

            {/* Hero 2-Column Row: Blue Audio Player + Subscribe Card */}
            <div className="flex flex-col gap-[18px] lg:flex-row">
              {activePod ? (
                <div className="flex min-w-0 flex-1 items-center gap-5 rounded-[20px] bg-[#4591F7] p-3.5">
                  <img
                    src={activePod.coverImage}
                    alt={activePod.title}
                    className="h-[184px] w-[184px] shrink-0 rounded-[14px] object-cover"
                  />
                  <div className="flex h-[184px] min-w-0 flex-1 flex-col justify-between py-2 pr-2.5">
                    <h2 className="truncate text-[21px] font-semibold tracking-[-0.01em] text-white">
                      {activePod.title}
                    </h2>

                    <div className="flex w-full items-center gap-3">
                      <span className="text-[12px] text-white/85">{fmtSec(currentTime)}</span>
                      <input
                        type="range"
                        min={0}
                        max={duration || 100}
                        value={currentTime}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCurrentTime(v);
                          if (audioRef.current) audioRef.current.currentTime = v;
                        }}
                        className="h-[3px] flex-1 cursor-pointer appearance-none rounded-full bg-white/35 accent-white"
                      />
                      <span className="text-[12px] text-white/85">{fmtSec(duration)}</span>
                    </div>

                    <div className="flex w-full items-center justify-center gap-[22px] pb-1">
                      <button
                        type="button"
                        onClick={cycleRate}
                        className="rounded-full bg-white/22 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-white/30 cursor-pointer"
                      >
                        {playbackRate}x
                      </button>
                      <button
                        type="button"
                        onClick={() => skipBy(-15)}
                        className="opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <SkipBack15Icon />
                      </button>
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="flex h-[48px] w-[48px] items-center justify-center rounded-full bg-white transition-transform hover:scale-105 cursor-pointer"
                      >
                        {playing ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="#4591F7">
                            <rect x="6" y="5" width="4" height="14" rx="1" />
                            <rect x="14" y="5" width="4" height="14" rx="1" />
                          </svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="#4591F7">
                            <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                          </svg>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => skipBy(15)}
                        className="opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <SkipForward15Icon />
                      </button>
                      <SpeakerIcon size={20} color="#FFFFFF" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-6 rounded-[20px] bg-[#4591F7] p-6">
                  <div className="flex flex-col gap-2">
                    <span className="text-[22px] font-semibold text-white">
                      Create your first AI podcast
                    </span>
                    <span className="max-w-[460px] text-[14px] leading-[20px] text-white/85">
                      Generate two-host narrated episodes from your Feed or any topic using Meta
                      local offline voice packs, with an automatic private RSS feed.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenCreatePodcast}
                      className="mt-2 self-start rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#2367C9] hover:bg-white/90 cursor-pointer"
                    >
                      + Generate Episode 1
                    </button>
                  </div>
                </div>
              )}

              {/* Subscribe Card */}
              <div className="flex h-[212px] w-full shrink-0 flex-col gap-2.5 rounded-[20px] bg-[#28292B] p-5 lg:w-[236px]">
                <span className="text-[15px] font-semibold text-white">Subscribe</span>
                <span className="text-[13px] leading-[19px] text-[#93969B]">
                  Add this podcast to listen in your favorite app
                </span>
                <div className="flex items-center gap-3.5 pt-2.5">
                  <button type="button" onClick={copyRss} title="Copy RSS URL for podcast player" className="hover:scale-105 cursor-pointer">
                    <AudioPlayerBadge />
                  </button>
                  <button type="button" onClick={copyRss} title="Subscribe via private RSS feed" className="hover:scale-105 cursor-pointer">
                    <PodcastRssBadge />
                  </button>
                  <button type="button" onClick={copyRss} title="Copy private RSS feed URL" className="hover:scale-105 cursor-pointer">
                    <QrBadge />
                  </button>
                </div>
                {rssCopied && (
                  <span className="text-[11px] font-medium text-[#50AE3D]">
                    Copied /api/podcasts/rss URL!
                  </span>
                )}
              </div>
            </div>

            {/* All Episodes Table */}
            <div className="mt-1 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-[16px] font-semibold text-white">All Episodes</span>
                  <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#28292B] px-1.5 text-[12px] font-medium text-[#93969B]">
                    {filteredEpisodes.length}
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-full bg-transparent px-2.5 py-1 focus-within:bg-[#28292B]">
                  <SearchIcon size={15} color="#93969B" />
                  <input
                    type="text"
                    value={epSearch}
                    onChange={(e) => setEpSearch(e.target.value)}
                    placeholder="Filter episodes..."
                    className="w-[140px] bg-transparent text-[12.5px] text-white placeholder-[#6E7176] outline-none"
                  />
                </div>
              </div>

              {filteredEpisodes.length === 0 ? (
                <div className="rounded-[14px] border border-[#2B2B2D] bg-[#1C1D1F] px-6 py-10 text-center text-[13.5px] text-[#6E7176]">
                  No episodes yet — click &ldquo;Create a podcast&rdquo; to synthesize your first episode.
                </div>
              ) : (
                <div className="flex w-full flex-col overflow-hidden rounded-[14px] border border-[#2B2B2D] bg-[#181819]">
                  {filteredEpisodes.map((ep, idx) => {
                    const selected = ep.id === activePod?.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setActivePodId(ep.id)}
                        className={`flex h-[76px] w-full items-center gap-4 px-[18px] text-left transition-colors cursor-pointer ${
                          idx < filteredEpisodes.length - 1 ? "border-b border-[#2B2B2D]" : ""
                        } ${selected ? "bg-[#202124]" : "hover:bg-[#1E1F21]"}`}
                      >
                        <span className="w-4 shrink-0 text-center text-[13px] text-[#6E7176]">
                          {ep.number}
                        </span>
                        <img
                          src={ep.coverImage}
                          alt={ep.title}
                          className="h-[44px] w-[44px] shrink-0 rounded-[9px] object-cover"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-[14.5px] font-semibold text-white">
                            {ep.title}
                          </span>
                          <span className="truncate text-[12.5px] text-[#93969B]">
                            {ep.description}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#28292B] px-3 py-1 text-[12px] text-[#93969B]">
                          {ep.durationLabel}
                        </span>
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center text-[#B4B6BC]">
                          <DotsVIcon size={16} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SPACES */}
        {section === "spaces" && (
          <div className="flex w-full max-w-[1120px] flex-col gap-7">
            <div className="flex items-center justify-between">
              <h1 className="text-[30px] font-bold tracking-[-0.02em] text-white">Spaces</h1>
              <button
                type="button"
                onClick={onOpenCreateSpace}
                className="flex h-[38px] items-center gap-[7px] rounded-full bg-[#4591F7] px-[18px] text-[13.5px] font-semibold text-white hover:bg-[#599DF8] cursor-pointer"
              >
                <PlusIcon size={15} />
                <span>Create a space</span>
              </button>
            </div>

            {spaces.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-[18px] border border-[#2B2B2D] bg-[#1D1E20] px-6 py-12 text-center">
                <span className="text-[15px] font-semibold text-white">No Spaces created yet</span>
                <span className="max-w-[420px] text-[13px] leading-[19px] text-[#93969B]">
                  Spaces are interactive dashboards, trackers, and daily briefings built and
                  maintained by your companion and pinned to the left rail.
                </span>
                <button
                  type="button"
                  onClick={onOpenCreateSpace}
                  className="mt-1 h-[36px] rounded-full bg-[#4591F7] px-5 text-[13px] font-semibold text-white cursor-pointer"
                >
                  + Create your first Space
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
                {spaces.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onOpenSpace(sp.id)}
                    className="flex flex-col gap-3.5 rounded-[18px] border border-[#343436] bg-[#28292B] p-5 text-left transition-colors hover:border-[#4591F7]/60 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-[46px] w-[46px] items-center justify-center rounded-[12px] bg-[#1E1F21]">
                        <img src={sp.icon} alt="" className="h-[32px] w-[32px] object-contain" />
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          sp.badgeTone === "green"
                            ? "bg-[#50AE3D]/15 text-[#50AE3D]"
                            : sp.badgeTone === "blue"
                              ? "bg-[#4591F7]/15 text-[#4591F7]"
                              : "bg-[#343638] text-[#E8E8EA]"
                        }`}
                      >
                        {sp.badgeText}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[16px] font-semibold text-white">{sp.name}</span>
                      <span className="text-[13px] leading-[19px] text-[#93969B]">
                        {sp.description}
                      </span>
                    </div>
                    <span
                      className="text-[11px] text-[#6E7176]"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {sp.meta}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* DOCUMENTS */}
        {section === "documents" && (
          <div className="flex w-full max-w-[1120px] flex-col gap-6">
            <h1 className="text-[30px] font-bold tracking-[-0.02em] text-white">Documents</h1>
            {activeDoc ? (
              <div className="flex flex-col gap-4 rounded-[18px] border border-[#2B2B2D] bg-[#202123] p-6">
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  className="self-start text-[13px] font-medium text-[#4591F7] cursor-pointer"
                >
                  ← Back to Documents
                </button>
                <h2 className="text-[20px] font-semibold text-white">{activeDoc.title}</h2>
                <pre
                  className="whitespace-pre-wrap rounded-[12px] bg-[#141415] p-4 text-[13px] leading-[21px] text-[#E8E8EA]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {activeDoc.content}
                </pre>
              </div>
            ) : documents.length === 0 ? (
              <div className="rounded-[14px] border border-[#2B2B2D] bg-[#1C1D1F] px-6 py-10 text-center text-[13.5px] text-[#6E7176]">
                No documents yet — notes and drafts created by your companion will appear here.
              </div>
            ) : (
              <div className="overflow-hidden rounded-[14px] border border-[#2B2B2D]">
                {documents.map((d, idx) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setActiveDoc(d)}
                    className={`flex h-[64px] w-full items-center justify-between px-4 text-left hover:bg-[#202123] cursor-pointer ${
                      idx < documents.length - 1 ? "border-b border-[#2B2B2D]" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <DocIcon size={18} color="#93969B" />
                      <div className="flex flex-col">
                        <span className="text-[14px] font-medium text-white">{d.title}</span>
                        <span className="text-[12px] text-[#93969B]">{d.subtitle}</span>
                      </div>
                    </div>
                    <span className="text-[12px] text-[#6E7176]">{d.updatedAt}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* IMAGES & VIDEOS */}
        {(section === "images" || section === "videos") && (
          <div className="flex w-full max-w-[1120px] flex-col gap-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-[30px] font-bold tracking-[-0.02em] text-white">
                  {section === "images" ? "Images" : "Videos"}
                </h1>
                <div className="flex gap-2">
                  {["All", "Generated", "Shared"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setMediaFilter(f)}
                      className={`rounded-full px-3 py-1 text-[12px] cursor-pointer ${
                        mediaFilter === f
                          ? "bg-[#424345] font-medium text-white"
                          : "bg-[#28292B] text-[#93969B]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {media.filter((m) => (section === "videos" ? m.kind === "video" : m.kind === "image"))
              .length === 0 ? (
              <div className="rounded-[14px] border border-[#2B2B2D] bg-[#1C1D1F] px-6 py-10 text-center text-[13.5px] text-[#6E7176]">
                No {section} yet — generated or shared {section} will appear here.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
                {media
                  .filter((m) => (section === "videos" ? m.kind === "video" : m.kind === "image"))
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-[16px] border border-[#2B2B2D] bg-[#28292B]"
                    >
                      <div className="relative flex h-[196px] w-full items-center justify-center overflow-hidden bg-black">
                        <img src={item.src} alt={item.title} className="h-full w-full object-cover" />
                        <span
                          className="absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] text-white"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1 p-3.5">
                        <span className="text-[14px] font-semibold text-white">{item.title}</span>
                        <span className="text-[12px] text-[#93969B]">{item.subtitle}</span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
