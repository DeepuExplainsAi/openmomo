"use client";

import React from "react";

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
}

export const ChatIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

export const SearchIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="11" cy="11" r="7.5" />
    <path d="m20.5 20.5-4.2-4.2" />
  </svg>
);

export const FeedIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h11A1.5 1.5 0 0 1 18 5.5V19a1.5 1.5 0 0 1-1.5 1.5H6A2 2 0 0 1 4 18.5v-13Z" />
    <path d="M18 9h2a1 1 0 0 1 1 1v8a2.5 2.5 0 0 1-2.5 2.5H16.5" />
    <path d="M8 8.5h6" />
    <path d="M8 12.5h6" />
    <path d="M8 16.5h4" />
  </svg>
);

export const IdeasIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M9 18h6" />
    <path d="M10 21.5h4" />
    <path d="M12 3a6.5 6.5 0 0 0-4.2 11.45c.78.66 1.2 1.53 1.2 2.55h6c0-1.02.42-1.89 1.2-2.55A6.5 6.5 0 0 0 12 3Z" />
  </svg>
);

export const GoalsIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="m8.5 12.2 2.4 2.4 4.8-5.1" />
  </svg>
);

export const LibraryIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="7.5" cy="7.5" r="3.2" />
    <path d="M16.5 4.2 20 10.6h-7l3.5-6.4Z" />
    <rect x="4.3" y="13.8" width="6.4" height="6.4" rx="1.4" />
    <rect x="13.8" y="13.8" width="6.4" height="6.4" rx="1.4" />
  </svg>
);

export const CreateSpaceIcon = ({ size = 20, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <path d="M12 8.5v7" />
    <path d="M8.5 12h7" />
  </svg>
);

export const MenuEqIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" className={className}>
    <path d="M5 9h14" />
    <path d="M5 15h14" />
  </svg>
);

export const SidebarToggleIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M9.5 4.5v15" />
  </svg>
);

export const PhoneIcon = ({ size = 15, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

export const GiftIcon = ({ size = 15, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13" />
    <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
  </svg>
);

export const CloseIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" className={className}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

export const PencilIcon = ({ size = 14, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);

export const ListTabIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" className={className}>
    <circle cx="4.5" cy="6.5" r="1.1" fill={color} stroke="none" />
    <path d="M9 6.5h11" />
    <circle cx="4.5" cy="12" r="1.1" fill={color} stroke="none" />
    <path d="M9 12h11" />
    <circle cx="4.5" cy="17.5" r="1.1" fill={color} stroke="none" />
    <path d="M9 17.5h11" />
  </svg>
);

export const ShieldCheckIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const FingerprintIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
    <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
    <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
    <path d="M2 12a10 10 0 0 1 18-6" />
    <path d="M2 16h.01" />
    <path d="M21.8 16c.2-2 .131-5.354 0-6" />
    <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
    <path d="M8.65 22c.21-.66.45-1.32.57-2" />
    <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
  </svg>
);

export const MailIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </svg>
);

export const GearIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const ChannelBridgeIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5.2A8.5 8.5 0 1 1 21 11.5Z" />
    <path d="M8.5 10.5h7" />
    <path d="M8.5 14h4.5" />
  </svg>
);

export const PlusIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" className={className}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);

export const MicIcon = ({ size = 17, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="9" y="2.5" width="6" height="11.5" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17.5V21" />
    <path d="M9 21h6" />
  </svg>
);

export const SpeakerIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
  </svg>
);

export const HangupIcon = ({ size = 22, color = "#C9363E", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className}>
    <path d="M12 9c-3.1 0-6.05.76-8.66 2.1a1.5 1.5 0 0 0-.84 1.34v2.36c0 .83.67 1.5 1.5 1.5.22 0 .44-.05.64-.15l2.58-1.29a1.5 1.5 0 0 0 .83-1.34V12.2c1.24-.38 2.57-.6 3.95-.6s2.71.22 3.95.6v1.32c0 .57.32 1.09.83 1.34l2.58 1.29c.2.1.42.15.64.15.83 0 1.5-.67 1.5-1.5v-2.36a1.5 1.5 0 0 0-.84-1.34C18.05 9.76 15.1 9 12 9Z" />
  </svg>
);

export const ChevronDownIcon = ({ size = 15, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const DotsHIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className}>
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </svg>
);

export const DotsVIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className}>
    <circle cx="12" cy="5.5" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="18.5" r="1.5" />
  </svg>
);

export const HeartIcon = ({
  size = 16,
  color = "currentColor",
  filled = false,
  className,
}: IconProps & { filled?: boolean }) =>
  filled ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className}>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );

export const GlobeIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18Z" />
  </svg>
);

export const DocIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M8 13h8" />
    <path d="M8 17h6" />
  </svg>
);

export const ImageIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15-5-5L5 20" />
  </svg>
);

export const VideoIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m10 9.5 5 2.5-5 2.5v-5Z" />
  </svg>
);

export const WaveformIcon = ({ size = 16, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" className={className}>
    <path d="M4 10v4" />
    <path d="M8 6v12" />
    <path d="M12 3v18" />
    <path d="M16 7v10" />
    <path d="M20 10v4" />
  </svg>
);

export const PersonCircleIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="9.5" r="2.8" />
    <path d="M6.8 18.6a6 6 0 0 1 10.4 0" />
  </svg>
);

export const ShareUpIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v12" />
    <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
    <path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
  </svg>
);

export const ArrowNEIcon = ({ size = 14, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 17 17 7" />
    <path d="M8 7h9v9" />
  </svg>
);

export const CheckCircleIcon = ({ size = 18, color = "currentColor", className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.2 2.4 2.4 4.6-4.8" />
  </svg>
);

export const BoltGreenIcon = ({ size = 15, className }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className}>
    <circle cx="8" cy="8" r="7.5" fill="#50AE3D" />
    <path d="M8.9 3.6 4.9 8.7h2.8l-.6 3.7 4-5.1H8.3l.6-3.7Z" fill="#181819" />
  </svg>
);

export const CalendarClockBadge = () => (
  <svg width="38" height="38" viewBox="0 0 38 38" fill="none" className="shrink-0">
    <rect x="2" y="4" width="30" height="26" rx="6" fill="#F2F2F5" />
    <rect x="2" y="4" width="30" height="8" rx="4" fill="#E2E3E8" />
    <circle cx="9" cy="17" r="1.4" fill="#9A9DA6" />
    <circle cx="15" cy="17" r="1.4" fill="#9A9DA6" />
    <circle cx="21" cy="17" r="1.4" fill="#9A9DA6" />
    <circle cx="26" cy="17" r="1.4" fill="#9A9DA6" />
    <circle cx="9" cy="23" r="1.4" fill="#9A9DA6" />
    <circle cx="15" cy="23" r="1.4" fill="#9A9DA6" />
    <circle cx="21" cy="23" r="1.4" fill="#9A9DA6" />
    <circle cx="28" cy="27" r="7.5" fill="#E5AE2B" stroke="#181819" strokeWidth="1.8" />
    <path d="M28 23.8v3.5l2.2 1.4" stroke="#181819" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ToolkitIconBadge = ({ toolkit }: { toolkit: string }) => {
  const key = toolkit.toLowerCase();
  if (key === "notion") {
    return (
      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#28292B]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E8E8EA" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z" />
          <path d="M14 2.5V8h5.5" />
          <path d="M8.5 13h7M8.5 16.5h4.5" />
        </svg>
      </div>
    );
  }
  if (key === "googledrive") {
    return (
      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#28292B]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7BB4F8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 7.5a2 2 0 0 1 2-2h4.2l2 2.5h6.8a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z" />
          <path d="M9.5 13.5h5" />
        </svg>
      </div>
    );
  }
  if (key === "shell") {
    return (
      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#28292B]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8CE07A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="m7.5 10 2.5 2-2.5 2M12.5 14h4" />
        </svg>
      </div>
    );
  }
  if (key === "agentmail" || key === "gmail") {
    return (
      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#28292B]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F5CC66" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="m3.5 7 8.5 6 8.5-6" />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#28292B]">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B4B6BC" strokeWidth="1.75">
        <circle cx="11" cy="11" r="7.5" />
        <path d="M3.5 11h15" />
        <path d="M11 3.5a10 10 0 0 1 0 15 10 10 0 0 1 0-15Z" />
        <circle cx="17.5" cy="17.5" r="2.8" fill="#28292B" />
        <path d="m19.5 19.5 2 2" strokeLinecap="round" />
      </svg>
    </div>
  );
};

export const CompanionVibeBadge = () => (
  <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#37383B]">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 3.5 14.3 9.7 20.5 12 14.3 14.3 12 20.5 9.7 14.3 3.5 12 9.7 9.7 12 3.5Z"
        fill="#E8EEF9"
        fillOpacity="0.92"
      />
      <circle cx="12" cy="12" r="2.2" fill="#4591F7" />
    </svg>
  </div>
);

export const AudioPlayerBadge = () => (
  <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
    <rect x="1" y="1" width="32" height="32" rx="10" fill="#34363A" stroke="rgba(255,255,255,0.12)" />
    <path d="M10 19v-2a7 7 0 0 1 14 0v2" stroke="#E8E8EA" strokeWidth="2" strokeLinecap="round" />
    <rect x="8.5" y="18" width="3.8" height="6.5" rx="1.8" fill="#7BB4F8" />
    <rect x="21.7" y="18" width="3.8" height="6.5" rx="1.8" fill="#7BB4F8" />
  </svg>
);

export const PodcastRssBadge = () => (
  <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
    <rect x="1" y="1" width="32" height="32" rx="10" fill="#34363A" stroke="rgba(255,255,255,0.12)" />
    <circle cx="11.5" cy="22.5" r="2.2" fill="#8CE07A" />
    <path d="M10.5 16.5a7 7 0 0 1 7 7" stroke="#E8E8EA" strokeWidth="2.1" strokeLinecap="round" />
    <path d="M10.5 11.2a12.3 12.3 0 0 1 12.3 12.3" stroke="rgba(232,232,234,0.72)" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const QrBadge = () => (
  <svg width="32" height="32" viewBox="0 0 28 28" fill="none" stroke="#B4B6BC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="8" height="8" rx="1.5" />
    <rect x="17" y="3" width="8" height="8" rx="1.5" />
    <rect x="3" y="17" width="8" height="8" rx="1.5" />
    <path d="M17 17h3v3h-3z" fill="#B4B6BC" stroke="none" />
    <path d="M22 17h3v8h-8v-3h5v-5z" fill="#B4B6BC" stroke="none" />
  </svg>
);

export const SkipBack15Icon = () => (
  <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
    <path d="M6.2 10.5A7.5 7.5 0 1 0 13 5.5H9.5" stroke="rgba(255,255,255,0.88)" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M11.5 3.3 9 5.5l2.5 2.2" stroke="rgba(255,255,255,0.88)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <text x="13" y="16.5" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontFamily="Inter, sans-serif" fontWeight="600">
      15
    </text>
  </svg>
);

export const SkipForward15Icon = () => (
  <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
    <path d="M19.8 10.5A7.5 7.5 0 1 1 13 5.5h3.5" stroke="rgba(255,255,255,0.88)" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M14.5 3.3 17 5.5l-2.5 2.2" stroke="rgba(255,255,255,0.88)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <text x="13" y="16.5" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontFamily="Inter, sans-serif" fontWeight="600">
      15
    </text>
  </svg>
);
