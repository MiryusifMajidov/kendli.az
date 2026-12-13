"use client";

import { useEffect, useRef, useState } from "react";
import type { InboxStrings } from "@/i18n/inbox";
import { duration } from "./format";

/** Big play/pause button with a progress bar for a voice note; plays one at a time. */
export function VoicePlayer({ src, durationS, mine, s }: { src: string; durationS: number; mine: boolean; s: InboxStrings }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onPlay = () => {
      // Pause any other voice note that is playing.
      document.querySelectorAll("audio[data-voice]").forEach((el) => el !== a && (el as HTMLAudioElement).pause());
      setPlaying(true);
    };
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setPos(0);
    };
    const onTime = () => setPos(a.currentTime);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnded);
    a.addEventListener("timeupdate", onTime);
    return () => {
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("timeupdate", onTime);
    };
  }, []);

  const total = durationS > 0 ? durationS : 1;
  const pct = Math.min(100, (pos / total) * 100);

  return (
    <div className="flex w-[min(62vw,260px)] items-center gap-3">
      <audio ref={audio} src={src} preload="none" data-voice="" />
      <button
        type="button"
        aria-label={playing ? s.pause : `${s.play}, ${duration(durationS)}`}
        onClick={() => {
          const a = audio.current;
          if (!a) return;
          if (a.paused) void a.play().catch(() => setPlaying(false));
          else a.pause();
        }}
        className={`grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 ${mine ? "bg-white text-field focus-visible:ring-white/50" : "bg-field text-white focus-visible:ring-field/30"}`}
      >
        {playing ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>
        )}
      </button>
      <span aria-hidden="true" className={`h-1.5 flex-1 overflow-hidden rounded-full ${mine ? "bg-white/30" : "bg-line"}`}>
        <span className={`block h-full rounded-full ${mine ? "bg-white" : "bg-field"}`} style={{ width: `${pct}%` }} />
      </span>
      <span className={`shrink-0 text-[13px] font-semibold tabular-nums ${mine ? "text-white/90" : "text-ink-2"}`}>
        {duration(playing || pos > 0 ? pos : durationS)}
      </span>
    </div>
  );
}
