"use client";

import { useEffect, useRef, useState, useTransition, type ClipboardEvent, type KeyboardEvent } from "react";
import { verifyCode } from "@/lib/actions/auth";
import { sendLoginCode } from "@/lib/actions/account";
import { Button } from "@/components/ui/Button";
import { errorText, fill, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";

type Channel = "sms" | "whatsapp";

/** Keeps the 9 national digits from whatever was typed or pasted (+994…, 0 50…, spaces). */
function nationalDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("994") && d.length > 9) d = d.slice(3);
  if (d.startsWith("0") && d.length > 9) d = d.slice(1);
  return d.slice(0, 9);
}

function formatPhone(d: string): string {
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
}

function AzFlag() {
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true" className="shrink-0 overflow-hidden rounded-[3px]">
      <rect width="28" height="6.67" fill="#00B5E2" />
      <rect y="6.67" width="28" height="6.67" fill="#EF3340" />
      <rect y="13.33" width="28" height="6.67" fill="#509E2F" />
      <circle cx="13" cy="10" r="2.6" fill="#fff" />
      <circle cx="13.8" cy="10" r="2.1" fill="#EF3340" />
      <path d="m17 8.6.4 1 1-.1-.8.7.4 1-.9-.6-.9.6.3-1-.8-.7 1 .1z" fill="#fff" />
    </svg>
  );
}

function ChannelIcon({ channel }: { channel: Channel }) {
  return channel === "sms" ? (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ) : (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2m0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2m4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3" />
    </svg>
  );
}

export function LoginForm({ s, errors, next }: { s: AccountStrings; errors: AccountErrorStrings; next: string }) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [digits, setDigits] = useState("");
  const [channel, setChannel] = useState<Channel>("sms");
  const [sentVia, setSentVia] = useState<Channel>("sms");
  const [code, setCode] = useState(["", "", "", ""]);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const codeTitle = useRef<HTMLHeadingElement>(null);

  const left = Math.max(0, Math.ceil((until - now) / 1000));

  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  useEffect(() => {
    if (step === "code") {
      codeTitle.current?.focus();
      boxes.current[0]?.focus();
    }
  }, [step]);

  function send(via: Channel) {
    setError(null);
    if (digits.length !== 9) {
      setError(s.phoneRequired);
      return;
    }
    start(async () => {
      const r = await sendLoginCode(digits, via);
      if (r.ok) {
        setSentVia(via);
        setChannel(via);
        setUntil(Date.now() + r.resendIn * 1000);
        setNow(Date.now());
        setCode(["", "", "", ""]);
        setStep("code");
        return;
      }
      if (r.code === "otp_cooldown" && r.retryAfter) {
        setUntil(Date.now() + r.retryAfter * 1000);
        setNow(Date.now());
        // A code is already on its way: let the user type it.
        if (step === "phone") {
          setSentVia(via);
          setCode(["", "", "", ""]);
          setStep("code");
        }
      }
      setError(errorText(errors, r.code, { s: r.retryAfter ?? 60 }));
    });
  }

  function submitCode(value: string) {
    if (!/^\d{4}$/.test(value)) return;
    setError(null);
    start(async () => {
      const r = await verifyCode(`+994${digits}`, value, next);
      if (r && !r.ok) {
        if (r.code === "otp_invalid") {
          setError(r.attemptsLeft != null ? errorText(errors, "otp_invalid", { n: r.attemptsLeft }) : errors.otp_invalid_last);
        } else setError(errorText(errors, r.code));
        setCode(["", "", "", ""]);
        boxes.current[0]?.focus();
      }
    });
  }

  function putDigits(from: number, raw: string) {
    if (pending) return;
    const incoming = raw.replace(/\D/g, "");
    const nextCode = [...code];
    if (!incoming) {
      nextCode[from] = "";
      setCode(nextCode);
      return;
    }
    let i = from;
    for (const ch of incoming) {
      if (i > 3) break;
      nextCode[i++] = ch;
    }
    setCode(nextCode);
    boxes.current[Math.min(i, 3)]?.focus();
    const joined = nextCode.join("");
    if (joined.length === 4) submitCode(joined);
  }

  function onKey(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !code[i] && i > 0) {
      e.preventDefault();
      const nextCode = [...code];
      nextCode[i - 1] = "";
      setCode(nextCode);
      boxes.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) boxes.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < 3) boxes.current[i + 1]?.focus();
  }

  function onPaste(i: number, e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    putDigits(i, e.clipboardData.getData("text"));
  }

  if (step === "phone") {
    return (
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          send(channel);
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="login-phone" className="text-base font-semibold">{s.phoneLabel}</label>
          <div className={`flex h-16 items-center gap-3 rounded-2xl border-[1.5px] bg-white px-4 transition focus-within:border-field focus-within:ring-4 focus-within:ring-field/15 ${error ? "border-danger" : "border-line-strong"}`}>
            <span className="flex items-center gap-2 border-r border-line pr-3 text-lg font-bold" title={s.phoneCountry}>
              <AzFlag />
              <span aria-hidden="true">+994</span>
              <span className="sr-only">{s.phoneCountry}</span>
            </span>
            <input
              id="login-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="50 123 45 67"
              value={formatPhone(digits)}
              onChange={(e) => setDigits(nationalDigits(e.target.value))}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : "login-phone-hint"}
              className="h-full min-w-0 flex-1 bg-transparent text-xl font-semibold tracking-wide outline-none placeholder:text-muted"
            />
          </div>
          {error ? (
            <p id="login-error" role="alert" className="text-base font-semibold text-danger">{error}</p>
          ) : (
            <p id="login-phone-hint" className="text-sm text-muted">{s.phoneHint}</p>
          )}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-semibold">{s.channelLabel}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(["sms", "whatsapp"] as const).map((c) => (
              <label
                key={c}
                className={`flex min-h-[72px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] p-4 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-field/25 ${channel === c ? "border-field bg-field-soft" : "border-line-strong bg-white hover:bg-ground"}`}
              >
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="sr-only" />
                <span className={channel === c ? "text-field" : "text-ink-2"}><ChannelIcon channel={c} /></span>
                <span className="flex flex-col">
                  <span className="text-base font-bold">{c === "sms" ? s.channelSms : s.channelWhatsapp}</span>
                  <span className="text-sm text-muted">{c === "sms" ? s.channelSmsHint : s.channelWhatsappHint}</span>
                </span>
                <span aria-hidden="true" className={`ml-auto grid size-6 shrink-0 place-items-center rounded-full border-2 ${channel === c ? "border-field" : "border-line-strong"}`}>
                  {channel === c && <span className="size-3 rounded-full bg-field" />}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Button type="submit" size="lg" disabled={pending} aria-busy={pending || undefined}>
          {pending ? s.sending : channel === "sms" ? s.sendSms : s.sendWhatsapp}
        </Button>
        <p className="text-center text-sm text-muted">{s.termsNote}</p>
      </form>
    );
  }

  const other: Channel = sentVia === "sms" ? "whatsapp" : "sms";
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 ref={codeTitle} tabIndex={-1} className="text-2xl font-extrabold outline-none">{s.codeTitle}</h2>
        <p className="mt-2 text-base text-ink-2">
          {sentVia === "sms" ? s.codeSentSms : s.codeSentWhatsapp}{" "}
          <strong className="whitespace-nowrap font-bold text-ink">+994 {formatPhone(digits)}</strong>
        </p>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submitCode(code.join(""));
        }}
        className="flex flex-col gap-4"
      >
        <fieldset>
          <legend className="mb-3 text-base font-semibold">{s.codeLabel}</legend>
          <div className="flex gap-3">
            {code.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                maxLength={i === 0 ? 4 : 1}
                aria-label={`${s.codeDigit} ${i + 1}`}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "code-error" : undefined}
                value={d}
                readOnly={pending}
                onChange={(e) => putDigits(i, e.target.value.slice(d ? 1 : 0) || e.target.value)}
                onKeyDown={(e) => onKey(i, e)}
                onPaste={(e) => onPaste(i, e)}
                onFocus={(e) => e.target.select()}
                className={`h-[68px] w-14 rounded-2xl border-[1.5px] bg-white text-center text-3xl font-extrabold outline-none transition focus:border-field focus:ring-4 focus:ring-field/15 sm:w-[72px] ${error ? "border-danger" : "border-line-strong"}`}
              />
            ))}
          </div>
        </fieldset>
        {error && <p id="code-error" role="alert" className="text-base font-semibold text-danger">{error}</p>}
        <Button type="submit" size="lg" disabled={pending || code.join("").length !== 4} aria-busy={pending || undefined}>
          {pending ? s.checking : s.confirm}
        </Button>
      </form>

      <div className="flex flex-col gap-2">
        {left > 0 ? (
          <p className="text-base text-muted">{fill(s.resendIn, { s: left })}</p>
        ) : (
          <Button type="button" variant="secondary" onClick={() => send(sentVia)} disabled={pending}>
            {sentVia === "sms" ? s.resendSms : s.resendWhatsapp}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => send(other)} disabled={pending || left > 0}>
          {other === "whatsapp" ? s.switchToWhatsapp : s.switchToSms}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setStep("phone");
            setError(null);
            setCode(["", "", "", ""]);
          }}
          disabled={pending}
        >
          {s.changeNumber}
        </Button>
      </div>

      <p className="flex items-start gap-3 rounded-2xl bg-[#fff1d6] p-4 text-base font-semibold leading-snug text-[#7a4e00]">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        {s.safetyNote}
      </p>
    </div>
  );
}
