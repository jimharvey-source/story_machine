"use client";

import { useState } from "react";
import type { Landing, Story } from "@/lib/schema";
import { isNewDeck, slideList, slideOutline, slidePrompt } from "@/lib/slides";
import { KINDS, kindOf } from "@/lib/kinds";

// After Stage 2: story, slides, rehearsal (Jim, 21 October). Both sit on the slides view, slides first.

function Why({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 mb-3 text-xs leading-relaxed text-muted">{children}</p>;
}

/** "Download your speaker notes": the cue cards PDF. Top and foot of the Rehearse page (Jim, 28 November 2026). */
function NotesButton({ onCards, busy, className = "" }: { onCards: () => void; busy: boolean; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className}`}>
      <button
        type="button"
        onClick={onCards}
        disabled={busy}
        className="rounded-md bg-ink px-4 py-2.5 text-sm font-medium text-paper disabled:opacity-40"
      >
        {busy ? "Making your speaker notes..." : "Download your speaker notes"}
      </button>
      <span className="text-sm text-muted">Cue cards as a PDF, one A6 card to a page. Print on card, or on A4 with two or four to a sheet.</span>
    </div>
  );
}

export function Rehearse({
  story,
  landing,
  onCards,
  cardsBusy = false,
}: {
  story: Story;
  landing: Landing;
  /** Download the speaker notes as cue cards (28 November 2026). Absent where the page cannot export. */
  onCards?: () => void;
  cardsBusy?: boolean;
}) {
  const notes = landing.speechNotes ?? { prologue: [], why: [], how: [], what: [], epilogue: [] };
  const acts = KINDS[kindOf(story.kind)].acts;
  const beats: Array<[string, string[], string]> = [
    ["Prologue", notes.prologue, "the golden minute"],
    [`Act 1, ${acts[0]}`, notes.why, story.why.headline],
    [`Act 2, ${acts[1]}`, notes.how, story.how.headline],
    [`Act 3, ${acts[2]}`, notes.what, story.what.headline],
    ["Epilogue", notes.epilogue, "end with certainty"],
  ];
  const hasNotes = beats.some(([, cues]) => cues.length > 0);

  const script: Array<[string, string]> = [
    ["Prologue", landing.prologue],
    ["Signpost into Act 1", landing.why.signpost],
    ["Signpost into Act 2", landing.how.signpost],
    ["Signpost into Act 3", landing.what.signpost],
    ["Epilogue", landing.epilogue],
  ];

  return (
    <>
      <section className="border-t border-rule pt-8">
        <h2 className="display text-3xl leading-[1.05] sm:text-4xl">Rehearse it into life.</h2>
        <p className="said mt-3 text-xl leading-snug text-ink">Now say your presentation out loud, with slides if you have them. Use the notes as a guide; read only if you must.</p>
        {onCards && hasNotes && <NotesButton onCards={onCards} busy={cardsBusy} className="mt-6" />}
      </section>
      {hasNotes && (
        <section>
          {/* Draft 9 (John): headings the size of "Rehearse it into life", and everything on the page at once. */}
          <h2 className="display text-3xl leading-[1.05] sm:text-4xl">Speaker notes.</h2>
          <p className="mt-3 mb-6 text-ink-2">Speak from these notes. Never from a script. One cue per line, in the order you say them. The words should come from you in the room, so they sound like you.</p>
          <div className="grid gap-6 sm:grid-cols-2">
            {beats.map(([name, cues, sub]) => (
              <div key={name}>
                <p className="tag text-red">
                  {name} <span className="ml-1 normal-case tracking-normal text-muted">{sub}</span>
                </p>
                <ul className="mt-2 space-y-1.5">
                  {cues.map((c, i) => (
                    <li key={i} className="said border-l-2 border-red pl-3 text-lg leading-snug">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-rule pt-8">
        <h2 className="display text-3xl leading-[1.05] sm:text-4xl">The key lines, word for word.</h2>
        <p className="mt-3 text-ink-2">Hear whether they sound like you and change them if they do not. Learn the prologue and the epilogue by heart. Deliver the acts in your own words.</p>
        <div className="mt-6 space-y-5">
          {script.map(([name, text]) => (
            <div key={name}>
              <p className="tag text-red">{name}</p>
              <p className="said mt-1 text-lg leading-[1.7]">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {onCards && hasNotes && (
        <section className="border-t border-rule pt-8">
          <NotesButton onCards={onCards} busy={cardsBusy} />
        </section>
      )}
    </>
  );
}

/** What great slides do: at the top of the slides page, before the options (draft 9, John). */
export function GreatSlides() {
  return (
    <section>
      <p className="eyebrow">What great slides do</p>
      <ul className="mt-3 space-y-2 text-ink-2">
        <li className="border-l-2 border-red pl-4">One idea per slide. The slide illustrates; your words explain.</li>
        <li className="border-l-2 border-red pl-4">The three-second rule: if the audience cannot understand your slide at a glance, it is too complicated.</li>
        <li className="border-l-2 border-red pl-4">When read in order, the slide titles should tell your story.</li>
        <li className="border-l-2 border-red pl-4">Large font, one picture at most, no bullet lists.</li>
      </ul>
    </section>
  );
}

/** The slides view: what good slides look like, the brief, the prompt for an AI tool. The PowerPoint button sits on the page. */
export function Slides({ story, landing }: { story: Story; landing: Landing }) {
  const slides = slideList(story, landing);
  const prompt = slidePrompt(story, landing, slides);
  const outline = isNewDeck(landing) ? slideOutline(story, landing) : null;
  const [copied, setCopied] = useState(false);
  // The presenter said the talk has no slides: every act's slide idea says so.
  const wordsAlone = (["why", "how", "what"] as const).every((k) => /\bno (visual|slide)s?\b|without slides|words alone/i.test(landing[k]?.visualIdea ?? ""));

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      {wordsAlone && (
        <section className="rounded-md bg-red-soft px-5 py-4 text-ink">
          Your talk is built for words alone, and that is a strength. If you want slides, here is a brief that serves the story.
        </section>
      )}
      <section className="border-t border-rule pt-8">
        <p className="eyebrow">Slide brief</p>
        {outline ? (
          <ol className="mt-3 space-y-3">
            {outline.map((o) => (
              <li key={o.n} className="rounded-md bg-panel p-4">
                <p className="tag text-muted">
                  Slide {o.n} · {o.serves}
                </p>
                <p className="mt-1 font-medium text-ink">{o.title}</p>
                {o.content.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
                    {o.content.map((c, k) => <li key={k}>{c}</li>)}
                  </ul>
                )}
                <p className="mt-2 text-sm italic text-ink-2">{o.suggestion}</p>
              </li>
            ))}
          </ol>
        ) : (
          <ol className="mt-3 space-y-3">
            {slides.map(([name, text, serves], i) => (
              <li key={i} className="rounded-md bg-panel p-4">
                <p className="tag text-muted">
                  Slide {i + 1} · {name} · serves {serves}
                </p>
                <p className="mt-1 text-ink-2">{text}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="border-t border-rule pt-8">
        <p className="eyebrow">Make the slides with your own AI tool</p>
        <Why>Copy this prompt into the AI tool you use for slides. It carries our rules and your brief: one idea per slide, the three-second rule, one item at a time, television quality. Add the build animations in your slide software afterwards.</Why>
        <div className="relative">
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-panel p-4 font-mono text-[0.75rem] leading-relaxed text-ink-2">
            {prompt}
          </pre>
          <button
            type="button"
            onClick={copy}
            className="absolute right-3 top-3 rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-paper"
          >
            {copied ? "Copied" : "Copy the prompt"}
          </button>
        </div>
      </section>
    </>
  );
}
