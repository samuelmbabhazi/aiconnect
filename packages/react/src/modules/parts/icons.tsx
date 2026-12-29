// The modules' drawn icons, in the AI Wallet's one stroke family (24 grid, round caps and joins).
// The wave is three contactless arcs that light up while the visitor's AI answers.

import type { ReactNode } from 'react';

interface StrokeProps {
  children: ReactNode;
  size?: number;
  width?: number;
  className?: string;
}

function Stroke({ children, size = 18, width = 2, className }: StrokeProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

// Three arcs on a 24 grid, each its own path so a live answer can light them
// one after the other.
const WAVE_ARCS = ['M6 8.5a5 5 0 0 1 0 7', 'M10.5 5.5a9.5 9.5 0 0 1 0 13', 'M15 2.5a14 14 0 0 1 0 19'];
const WAVE_STROKE_WIDTH = 2.4;

export const WaveIcon = ({ size = 18, className }: { size?: number; className?: string }) => (
  <Stroke size={size} width={WAVE_STROKE_WIDTH} className={className}>
    {WAVE_ARCS.map((arc, index) => <path key={arc} className={`aic-w${index + 1}`} d={arc} />)}
  </Stroke>
);

export const SendIcon = () => <Stroke size={18} width={2.4}><path d="M12 19V5M6 11l6-6 6 6" /></Stroke>;

export const CloseIcon = () => <Stroke size={18}><path d="M6 6l12 12M18 6 6 18" /></Stroke>;

// The account menu's button: the visitor, a head over the shoulders.
export const AccountIcon = () => (
  <Stroke size={18}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></Stroke>
);

export const NewChatIcon = () => (
  <Stroke size={18}>
    <path d="M12 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-5" />
    <path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L13 14l-4 1 1-4z" />
  </Stroke>
);

export const SearchIcon = () => (
  <Stroke size={18}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></Stroke>
);

export const CopyIcon = () => (
  <Stroke size={14} width={2.2}>
    <rect x="8" y="8" width="12" height="12" rx="2.5" />
    <path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" />
  </Stroke>
);

export const CheckIcon = () => <Stroke size={12} width={3}><path d="m5 12 5 5 9-10" /></Stroke>;

// Points along the reading direction; the stylesheet mirrors it in right to left.
export const ArrowIcon = () => <Stroke size={16} className="aic-arrow"><path d="M5 12h14M13 6l6 6-6 6" /></Stroke>;

// Points down, on a line that opens a list under it.
export const DownIcon = () => <Stroke size={14}><path d="m6 9 6 6 6-6" /></Stroke>;

export const PaperclipIcon = () => (
  <Stroke size={18}>
    <path d="m20 11.5-7.8 7.8a5 5 0 0 1-7-7l8.4-8.4a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7" />
  </Stroke>
);

export const MicIcon = () => (
  <Stroke size={18}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </Stroke>
);

export const FileIcon = () => (
  <Stroke size={18} width={1.8}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Stroke>
);

// Points back along the reading direction; the stylesheet mirrors it in right to left.
export const BackIcon = () => <Stroke size={18} className="aic-arrow"><path d="m15 6-6 6 6 6" /></Stroke>;

export const ForwardIcon = () => <Stroke size={18} className="aic-arrow"><path d="m9 6 6 6-6 6" /></Stroke>;
