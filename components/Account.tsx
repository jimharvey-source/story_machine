"use client";

import Link from "next/link";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { track } from "@/lib/analytics";

export type Me = {
  signedIn: boolean;
  email?: string;
  plan?: "free" | "pro" | "lifetime";
  unlimited?: boolean;
  /** Stories still to start before buying. Null means unlimited. */
  storiesLeft?: number | null;
  storiesStarted?: number;
  planSource?: "stripe" | "code" | "manual" | null;
  periodEnd?: string | null;
  cohortCode?: string | null;
  /** The programme's line ("Givaudan programme") while its code is running. */
  programme?: string | null;
  stripeCustomer?: boolean;
  subscribed?: boolean;
  /** The guest cookie id, for a visitor who has not signed in. Travels in the sign-in link so their story is claimed. */
  guestId?: string | null;
};

// Lifetime stopped selling on 11 October 2026; the people who bought it keep it.
export const PRICES = {
  story: { label: "Each additional story", price: "$9.99", note: "Edit as often as you like." },
  monthly: { label: "One month", price: "$19.99", note: "As many stories as you like for one month. Cancel any time." },
  annual: { label: "One year", price: "$99.99", note: "As many stories as you like for one year. Cancel any time. About $8.33 a month." },
} as const;

export type PlanKey = "story" | "monthly" | "annual";


/** One line on where this person stands. */
export function planLine(me: Me): string {
  if (me.plan === "lifetime") return "Lifetime";
  if (me.unlimited) return me.planSource === "code" ? "Programme" : "Unlimited stories";
  const left = me.storiesLeft ?? 0;
  if (me.programme) return `${me.programme}: ${left} ${left === 1 ? "story" : "stories"} left`;
  if (left === 0) return "No stories left";
  if (left === 1 && !me.storiesStarted) return "One free story";
  return `${left} ${left === 1 ? "story" : "stories"} left`;
}

/** Whether to offer the Upgrade button: anyone who would pay for Stage 2 on their next story. */
export function needsUpgrade(me: Me): boolean {
  if (!me.signedIn || me.unlimited || me.plan === "lifetime") return false;
  const left = me.storiesLeft ?? 0;
  return left === 0 || !me.programme;
}

/**
 * onSignedIn: stay on this page once the code is accepted, rather than reloading it. The build page uses it so the
 * notes, the answers and an uploaded file's words are still on screen and the story can start straight away.
 */
export function SignIn({ compact, title, body, next, programme, onSignedIn }: { compact?: boolean; title?: string; body?: string; next?: string; programme?: string | null; onSignedIn?: () => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  // The email carries only a code (since 5 October: mail scanners that opened the link spent the code too).
  // Typing the code signs in this browser, whatever device the email was read on.
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(token)) {
      setError("The code is the number in the email.");
      return;
    }
    setChecking(true);
    setError(null);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (error) {
      setChecking(false);
      setError("That code did not work. Use the newest email, or send a new code. Each code works once, for an hour.");
      return;
    }
    if (onSignedIn) {
      setChecking(false);
      onSignedIn();
      return;
    }
    window.location.assign(next ?? "/build");
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim();
    if (!v) return;
    setBusy(true);
    setError(null);
    try {
      const sb = supabaseBrowser();
      const { error } = await sb.auth.signInWithOtp({
        email: v,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next ?? "/build")}` },
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(
        /rate limit/i.test(msg)
          ? "Too many sign-in emails in the last hour. Wait a few minutes and try again."
          : msg || "Could not send the code",
      );
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-md border border-rule bg-paper-2 p-5">
        <p className="eyebrow">Check your email</p>
        <p className="mt-2 text-ink">
          A six-digit code is on its way to <span className="font-medium">{email}</span>. Type it here.
        </p>
        <form onSubmit={verify} className="mt-4 flex flex-wrap items-center gap-2">
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code from the email"
            className="w-48 max-w-full rounded-md border border-rule bg-paper-2 px-3 py-2.5 text-base tracking-widest outline-none focus:border-ink"
          />
          <button type="submit" disabled={checking} className="rounded-md bg-ink px-4 py-2.5 text-base font-medium text-paper disabled:opacity-40">
            {checking ? "Checking..." : "Sign in"}
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red">{error}</p>}
        <p className="mt-3 text-sm text-muted">Nothing arrived after a minute? Look in your spam folder or click Send it again.</p>
        <button type="button" onClick={() => { setSent(false); setCode(""); setError(null); }} className="mt-3 text-sm text-muted underline decoration-rule underline-offset-4 hover:text-ink">
          Send it again
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={send} className={compact ? "flex flex-wrap items-end gap-2" : "rounded-md border border-rule bg-paper-2 p-5"}>
      {!compact && (
        <>
          <p className="eyebrow">{title ?? "Sign in to find your story"}</p>
          <p className="mt-2 text-ink">
            {body ?? "Your first story is free, the whole thing. Enter your email and we send you a six-digit code. No password to remember."}
          </p>
          {programme && (
            <p className="mt-2 rounded-md bg-red-soft px-3 py-2 text-sm text-ink">
              Sign in and your programme code <span className="font-mono tracking-[0.08em]">{programme}</span> will be applied straight away.
            </p>
          )}
        </>
      )}
      <div className={compact ? "flex flex-wrap items-center gap-2" : "mt-4 flex flex-wrap items-center gap-2"}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className="w-64 max-w-full rounded-md border border-rule bg-paper-2 px-3 py-2.5 text-base outline-none focus:border-ink"
        />
        <button type="submit" disabled={busy} className="rounded-md bg-ink px-4 py-2.5 text-base font-medium text-paper disabled:opacity-40">
          {busy ? "Sending..." : "Send me a code"}
        </button>
      </div>
      <p className="mt-3 text-xs text-muted">
        Signing in adds you to the Presentation Guru list, one email a month from Jim Harvey. Unsubscribe any time.{" "}
        <Link href="/privacy" className="underline decoration-rule underline-offset-4 hover:text-ink">Privacy</Link>
      </p>
      {error && <p className="mt-2 text-sm text-red">{error}</p>}
    </form>
  );
}

function CodeForm({ onDone, className }: { onDone: (label: string) => void; className?: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const data = await res.json();
    setBusy(false);
    if (res.ok) {
      setCode("");
      onDone(data.label);
    } else setError(data.error || "That code did not work");
  }

  return (
    <form onSubmit={redeem} className={className ?? "flex flex-wrap items-center gap-2"}>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="ABCD-12XY"
        aria-label="Programme code"
        className="w-36 rounded-md border border-rule bg-paper-2 px-3 py-1.5 font-mono text-sm tracking-[0.12em] text-ink outline-none focus:border-ink"
      />
      <button type="submit" disabled={busy || !code.trim()} className="rounded-md border border-ink px-3 py-1.5 font-body text-sm normal-case tracking-normal text-ink disabled:opacity-40">
        {busy ? "Checking..." : "Unlock"}
      </button>
      {error && <span className="w-full font-body text-sm normal-case tracking-normal text-red">{error}</span>}
    </form>
  );
}

export function AccountBar({ me, onChange, onOpenStories, onUpgrade }: { me: Me; onChange: () => void; onOpenStories: () => void; onUpgrade?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function signOut() {
    setBusy("out");
    await fetch("/api/me", { method: "DELETE" });
    onChange();
    setBusy(null);
  }

  async function portal() {
    setBusy("portal");
    const res = await fetch("/api/portal", { method: "POST" });
    const data = await res.json();
    setBusy(null);
    if (data.url) window.location.assign(data.url);
    else setMsg(data.error || "Could not open billing");
  }

  if (!me.signedIn) return null;
  const line = planLine(me);
  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule pb-4 text-sm text-muted">
      <span className="normal-case tracking-normal font-body text-sm text-ink">{me.email}</span>
      <span className={me.unlimited || me.programme ? "text-red" : ""}>{line}</span>
      {onUpgrade && needsUpgrade(me) && (
        <button
          type="button"
          onClick={onUpgrade}
          className="rounded-md bg-red px-3 py-1.5 font-body text-sm font-medium normal-case tracking-normal text-paper hover:opacity-90"
        >
          Upgrade
        </button>
      )}
      <button type="button" onClick={onOpenStories} className="underline decoration-rule underline-offset-4 hover:text-ink">
        My stories
      </button>
      {me.stripeCustomer && (
        <button type="button" onClick={portal} disabled={busy !== null} className="underline decoration-rule underline-offset-4 hover:text-ink">
          Billing
        </button>
      )}
      {me.plan !== "lifetime" && (
        <button type="button" onClick={() => setShowCode((v) => !v)} className="underline decoration-rule underline-offset-4 hover:text-ink">
          Programme code
        </button>
      )}
      <button type="button" onClick={signOut} disabled={busy !== null} className="underline decoration-rule underline-offset-4 hover:text-ink">
        Sign out
      </button>
      {showCode && (
        <CodeForm
          className="flex w-full flex-wrap items-center gap-2 pt-1"
          onDone={(label) => {
            setMsg(`Code accepted. ${label}.`);
            setShowCode(false);
            onChange();
          }}
        />
      )}
      {msg && <span className="w-full font-body text-sm normal-case tracking-normal text-ink">{msg}</span>}
    </div>
  );
}

/**
 * Shown when the free story is used and the person starts another.
 * Three ways in: one story, a month, or a year. Programme codes underneath.
 */
export function Paywall({ me, onChange, onClose }: { me: Me; onChange: () => void; onClose?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function checkout(plan: PlanKey) {
    setBusy(plan);
    setMsg(null);
    track("begin_checkout", { items: [{ item_id: `storymachine-${plan}`, item_name: `StoryMachine ${plan}` }] });
    const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
    const data = await res.json();
    setBusy(null);
    if (data.url) window.location.assign(data.url);
    else setMsg(data.error || "Could not start checkout");
  }

  const started = me.storiesStarted ?? 0;
  // Wording from the call of 16 November: John's "You have used your free story", Jim's well done and the ways to more.
  const usedFree = (me.storiesLeft ?? 0) === 0 && started > 0;
  return (
    <section className="rounded-md border border-ink bg-paper-2 p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <p className="eyebrow">{usedFree ? "You have used your free story" : "Upgrade"}</p>
        {onClose && (
          <button type="button" onClick={onClose} className="text-sm text-muted underline decoration-rule underline-offset-4 hover:text-ink">
            Close
          </button>
        )}
      </div>
      <h2 className="display mt-2 text-2xl sm:text-3xl">Your next story, start to finish.</h2>
      <p className="mt-3 max-w-xl text-ink-2">
        {usedFree
          ? "Well done on your first story. For additional stories, please choose from the options below. Each comes with unlimited reruns and AI edits."
          : "Unlimited reruns and AI edits."}
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {(["story", "monthly", "annual"] as PlanKey[]).map((k) => {
          const p = PRICES[k];
          const featured = k === "annual";
          return (
            <button
              key={k}
              type="button"
              onClick={() => checkout(k)}
              disabled={busy !== null}
              className={
                "flex flex-col items-start rounded-md border p-4 text-left transition disabled:opacity-40 " +
                (featured ? "border-ink bg-ink text-paper hover:opacity-90" : "border-rule bg-paper hover:border-ink")
              }
            >
              <span className={"eyebrow " + (featured ? "text-paper/70" : "")}>{p.label}</span>
              <span className="display mt-1 text-3xl">{busy === k ? "Opening..." : p.price}</span>
              <span className={"mt-2 text-sm " + (featured ? "text-paper/80" : "text-muted")}>{p.note}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">Prices in US dollars, including VAT where it applies. Card payments through Stripe. Offer codes go in at checkout. Cancel a month or a year from the billing page.</p>
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-rule pt-4">
        <span className="text-sm text-muted">On a programme? Your code gives you your stories.</span>
        <CodeForm
          onDone={(label) => {
            setMsg(`Code accepted. ${label}.`);
            onChange();
          }}
        />
      </div>
      {msg && <p className="mt-3 text-sm text-ink">{msg}</p>}
      <p className="mt-4 text-xs text-muted">Signed in as {me.email}.</p>
    </section>
  );
}
