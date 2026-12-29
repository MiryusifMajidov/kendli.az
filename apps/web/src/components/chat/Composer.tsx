"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { InboxStrings } from "@/i18n/inbox";
import { duration } from "./format";

const MAX_SECONDS = 60;
const nowMs = () => Date.now();
/** MP4 first: the iPhone app cannot play WebM or Ogg. */
const MIME_CANDIDATES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];

interface Recording {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  cancelled: boolean;
}

/** Text box with quick replies, Enter-to-send and a voice recorder. Returns an error message through onError. */
export function Composer({
  s, isSeller, disabled, onSendText, onSendVoice,
}: {
  s: InboxStrings;
  /** Unknown with an older API; no quick replies are offered then. */
  isSeller: boolean | undefined;
  disabled: boolean;
  onSendText: (text: string) => Promise<string | null>;
  onSendVoice: (audio: Blob, durationS: number) => Promise<string | null>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const rec = useRef<Recording | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const errorId = useId();

  // Grow the textarea with its content up to ~5 lines.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const r = rec.current;
      if (!r) return;
      const secs = (Date.now() - r.startedAt) / 1000;
      setElapsed(secs);
      if (secs >= MAX_SECONDS && r.recorder.state === "recording") r.recorder.stop();
    }, 250);
    return () => clearInterval(t);
  }, [recording]);

  // Release the microphone if the user leaves mid-recording.
  useEffect(() => () => {
    const r = rec.current;
    if (r) {
      r.cancelled = true;
      if (r.recorder.state !== "inactive") r.recorder.stop();
      r.stream.getTracks().forEach((tr) => tr.stop());
    }
  }, []);

  async function submitText() {
    const value = text.trim();
    if (!value || busy || disabled) return;
    setBusy(true);
    setError(null);
    setText("");
    const err = await onSendText(value);
    setBusy(false);
    if (err) {
      setError(err);
      setText((cur) => cur || value);
    }
    input.current?.focus();
  }

  async function startRecording() {
    setError(null);
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(s.micUnsupported);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(s.micDenied);
      return;
    }
    const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
    // ~32 kbit/s keeps a full minute well under the upload limit.
    const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    const r: Recording = { recorder, stream, chunks: [], startedAt: nowMs(), cancelled: false };
    rec.current = r;
    recorder.ondataavailable = (e) => e.data.size > 0 && r.chunks.push(e.data);
    recorder.onstop = () => void finishRecording(r);
    recorder.start(1000);
    setElapsed(0);
    setRecording(true);
  }

  async function finishRecording(r: Recording) {
    r.stream.getTracks().forEach((tr) => tr.stop());
    rec.current = null;
    setRecording(false);
    if (r.cancelled) return;
    const secs = Math.min(MAX_SECONDS, Math.round((nowMs() - r.startedAt) / 1000));
    if (secs < 1 || r.chunks.length === 0) {
      setError(s.voiceTooShort);
      return;
    }
    const type = (r.recorder.mimeType || r.chunks[0].type || "audio/webm").split(";")[0];
    setBusy(true);
    setUploadingVoice(true);
    const err = await onSendVoice(new Blob(r.chunks, { type }), secs);
    setUploadingVoice(false);
    setBusy(false);
    if (err) setError(err);
  }

  function stopRecording(cancel: boolean) {
    const r = rec.current;
    if (!r) return;
    r.cancelled = cancel;
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }

  const quick = isSeller === undefined ? [] : isSeller ? [s.quickYes, s.quickAddress] : [s.quickAskSold, s.quickAskPlace];

  return (
    <div className="border-t border-line bg-white px-3 pb-3 pt-2 sm:px-4">
      {!recording && quick.length > 0 && (
        <div role="group" aria-label={s.quickReplies} className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
          {quick.map((q) => (
            <button
              key={q}
              type="button"
              disabled={disabled}
              onClick={() => {
                setText(q);
                input.current?.focus();
              }}
              className="h-11 shrink-0 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-semibold text-ink transition hover:bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/25 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {recording ? (
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Announced once; the ticking timer is visual only so screen readers are not flooded. */}
          <span role="status" className="sr-only">{s.recording}</span>
          <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-[#fde7e4] px-3 py-3 text-base font-semibold text-[#9a1c12] sm:gap-3 sm:px-4">
            <span className="size-3 shrink-0 animate-pulse rounded-full bg-danger" />
            <span className="truncate">{s.recording}</span>
            <span className="shrink-0 tabular-nums">{duration(elapsed)} / {duration(MAX_SECONDS)}</span>
          </span>
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="h-12 rounded-2xl border-[1.5px] border-line-strong px-4 text-base font-bold hover:bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/25"
          >
            {s.cancelRecording}
          </button>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            aria-label={s.stopRecording}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-field text-white hover:bg-field-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/30"
          >
            <SendIcon />
          </button>
        </div>
      ) : (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submitText();
          }}
        >
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={disabled || busy}
            aria-label={s.record}
            title={s.record}
            className="grid size-12 shrink-0 place-items-center rounded-full border-[1.5px] border-line-strong bg-white text-ink hover:bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/25 disabled:opacity-50"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4" />
            </svg>
          </button>
          <label className="sr-only" htmlFor={`${hintId}-input`}>{s.composerLabel}</label>
          <textarea
            id={`${hintId}-input`}
            ref={input}
            rows={1}
            value={text}
            maxLength={2000}
            disabled={disabled}
            placeholder={s.composerPlaceholder}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submitText();
              }
            }}
            className="max-h-40 min-h-12 flex-1 resize-none rounded-3xl border-[1.5px] border-line-strong bg-white px-4 py-2.5 text-base leading-6 text-ink outline-none placeholder:text-muted focus:border-field focus:ring-4 focus:ring-field/15 disabled:bg-ground"
          />
          <button
            type="submit"
            disabled={disabled || busy || !text.trim()}
            aria-label={s.send}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-field text-white hover:bg-field-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/30 disabled:bg-line-strong disabled:text-muted"
          >
            <SendIcon />
          </button>
        </form>
      )}
      {error && <p id={errorId} role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
      {uploadingVoice && (
        <p role="status" className="mt-2 flex items-center gap-2 text-[15px] font-semibold text-ink-2">
          <span aria-hidden="true" className="size-2.5 animate-pulse rounded-full bg-field" />
          {s.uploadingVoice}
        </p>
      )}
      <p id={hintId} className="mt-1.5 hidden text-[13px] text-muted sm:block">{s.composerHint}</p>
    </div>
  );
}

function SendIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}
