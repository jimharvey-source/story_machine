"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dropQueue, loadAnalytics, readChoice, resetChoice, writeChoice } from "@/lib/analytics";

/** The cookie choice. Google Analytics loads only after Accept; Decline is a real decline. */
export function Consent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const c = readChoice();
    if (c === "accepted") loadAnalytics();
    else if (c === "declined") dropQueue();
    else queueMicrotask(() => setOpen(true));
  }, []);

  if (!open) return null;
  return (
    <div
      role="region"
      aria-label="Cookie choice"
      className="fixed inset-x-0 bottom-0 z-50 border-t-4 border-red bg-ink px-5 py-4 text-paper print:hidden sm:px-8"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
        <p className="min-w-[220px] flex-1 text-sm leading-relaxed opacity-90">
          We would like to use Google Analytics to see how people use StoryMachine. Nothing loads until you say yes, and
          the site works either way.{" "}
          <Link href="/privacy#cookies" className="underline">
            What we set
          </Link>
          .
        </p>
        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            className="rounded-sm bg-red px-5 py-2 text-sm font-semibold text-paper"
            onClick={() => {
              writeChoice("accepted");
              loadAnalytics();
              setOpen(false);
            }}
          >
            Accept
          </button>
          <button
            type="button"
            className="rounded-sm border border-paper/40 px-5 py-2 text-sm text-paper/80"
            onClick={() => {
              writeChoice("declined");
              dropQueue();
              setOpen(false);
            }}
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}

/** A link-style button that clears the choice so the banner shows again. */
export function ChangeCookieChoice() {
  return (
    <button type="button" onClick={resetChoice} className="underline decoration-rule underline-offset-4">
      Change your cookie choice
    </button>
  );
}
