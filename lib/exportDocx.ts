// The story as a Word document, set to look like the PDF (lib/exportPdf.ts): Instrument Sans for everything written,
// Fraunces for words said aloud, the red opening quote and the same colours. The two fonts travel inside the file,
// so Word shows them without installing anything (28 November 2026).
// Stage 1: the same sections as the PDF. Stage 2: the speech outline and speaker notes only (Jim and John, 27 November).
// Every look is a named Word style (Title, Heading 1, Heading 2, Quote and our own), so a company template still
// restyles the document in one step.

import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from "docx";
import { z } from "zod";
import type { LandingInputSchema, Rhetoric, StoryInputSchema } from "./schema";
import { DEVICE_INTRO, RHETORIC_LEAD, RHETORIC_TITLE, checkDevice, cleanLine, hasRhetoric, isUsed, suggestionLine } from "./rhetoric";
import { KINDS, kindOf } from "./kinds";
import { LICENCE, METHOD, SIGN_OFF } from "./method";
import { OWN_IT_LEAD, ownItAdvice } from "./ownIt";

type Story = z.infer<typeof StoryInputSchema>;
type Landing = z.infer<typeof LandingInputSchema>;

// The PDF's colours, without the hash.
const INK = "16140F";
const INK2 = "3D3A33";
const MUTED = "7A766C";
const RED = "B3261E";
const RULE = "E6E2D8";
const PANEL = "F3F1ED";
const RED_SOFT = "F8ECEA";

const SANS = "Instrument Sans";
const SAID = "Fraunces";

// Half-points for sizes, twips for spacing.
const pt = (n: number) => Math.round(n * 2);
const tw = (n: number) => Math.round(n * 20);

// The brand fonts, embedded. If they cannot be read, Word falls back to its own fonts rather than failing.
type FontFile = { name: string; data: Buffer; bold?: Buffer };
let fontFiles: FontFile[] | null | undefined;
function loadFonts(): FontFile[] {
  if (fontFiles !== undefined) return fontFiles ?? [];
  try {
    const dir = path.join(process.cwd(), "lib", "fonts");
    fontFiles = [
      { name: SANS, data: readFileSync(path.join(dir, "InstrumentSans-Regular.ttf")), bold: readFileSync(path.join(dir, "InstrumentSans-SemiBold.ttf")) },
      { name: SAID, data: readFileSync(path.join(dir, "Fraunces-Text.ttf")) },
    ];
  } catch (e) {
    console.warn("[exportDocx] brand fonts not found, using Word's own", e instanceof Error ? e.message : e);
    fontFiles = null;
  }
  return fontFiles ?? [];
}

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const CELL_NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const redBar = { left: { style: BorderStyle.SINGLE, size: 12, color: RED, space: 8 } };
const greyBar = { left: { style: BorderStyle.SINGLE, size: 8, color: RULE, space: 8 } };

// ---- Building blocks, one per look in the PDF ----
const run = (text: string, o: { bold?: boolean; size?: number; color?: string; font?: string } = {}) =>
  new TextRun({ text, bold: o.bold, size: o.size ? pt(o.size) : undefined, color: o.color, font: o.font });
const KEEP = new Set(["About", "Label", "LabelRed", "SectionLabel"]);
const para = (style: string, text: string, spacing?: { before?: number; after?: number }) =>
  new Paragraph({ style, spacing, keepNext: KEEP.has(style) || undefined, children: [new TextRun(text)] });
const h1 = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, keepNext: true, children: [new TextRun(t)] });
const h2 = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, children: [new TextRun(t)] });
const h3 = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_3, keepNext: true, children: [new TextRun(t)] });
const lead = (t: string) => para("Lead", t);
const about = (t: string) => para("About", t);
const body = (t: string) => para("Normal", t);
const strong = (t: string) => para("Strong", t);
const label = (t: string, red = false) => para(red ? "LabelRed" : "Label", t);
const small = (t: string) => para("Small", t);
const spoken = (t: string) => para("Quote", t);
const said = (t: string) => para("Spoken", t);
const cue = (t: string) => para("Cue", t);
const evidence = (t: string) => para("Evidence", t);
const rule = () => new Paragraph({ style: "Rule", keepNext: true, children: [] });

// Label on the left, words on the right, as the PDF's rows.
function rows(items: Array<[string, string]>, spokenWords = false): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: items.map(
      ([k, v]) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: 25, type: WidthType.PERCENTAGE }, borders: CELL_NO_BORDERS, children: [para("Label", k)] }),
            new TableCell({ width: { size: 75, type: WidthType.PERCENTAGE }, borders: CELL_NO_BORDERS, children: [para(spokenWords ? "Spoken" : "Normal", v)] }),
          ],
        }),
    ),
  });
}

// The five parts of the talk as five boxes, the Prologue and Epilogue in soft red.
function partsTable(parts: Array<[string, string]>): Table {
  const white = { style: BorderStyle.SINGLE, size: 24, color: "FFFFFF" };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, insideVertical: white },
    rows: [
      new TableRow({
        cantSplit: true,
        children: parts.map(([a, b], i) => {
          const end = i === 0 || i === parts.length - 1;
          return new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, color: "auto", fill: end ? RED_SOFT : PANEL },
            margins: { top: tw(7), bottom: tw(7), left: tw(7), right: tw(7) },
            borders: { top: NONE, bottom: NONE, left: i ? white : NONE, right: i < parts.length - 1 ? white : NONE },
            children: [
              new Paragraph({ spacing: { after: 40 }, children: [run(a, { bold: true, size: 9, color: end ? RED : INK })] }),
              new Paragraph({ spacing: { after: 0 }, children: [run(b, { size: 8.5, color: INK2 })] }),
            ],
          });
        }),
      }),
    ],
  });
}

// A shaded panel, for the note on what the document holds.
function panel(children: Paragraph[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: "auto", fill: PANEL },
            margins: { top: tw(12), bottom: tw(10), left: tw(12), right: tw(12) },
            borders: CELL_NO_BORDERS,
            children,
          }),
        ],
      }),
    ],
  });
}

function words(t: string): number {
  return t.trim().split(/\s+/).filter(Boolean).length;
}
function timing(t: string): string {
  const n = words(t);
  const secs = Math.round((n / 130) * 60);
  return `${n} words, about ${secs < 60 ? `${secs} seconds` : `${Math.round(secs / 60)} minute${secs >= 90 ? "s" : ""}`} spoken`;
}

// The named styles: these carry every font, size and colour, so a template can replace them.
const style = (id: string, name: string, r: Record<string, unknown>, p: Record<string, unknown> = {}) => ({
  id,
  name,
  basedOn: "Normal",
  next: "Normal",
  quickFormat: true,
  run: r,
  paragraph: p,
});
const STYLES = {
  default: {
    document: { run: { font: SANS, size: pt(10.5), color: INK }, paragraph: { spacing: { after: tw(6), line: 276, lineRule: LineRuleType.AUTO } } },
    title: { run: { font: SAID, size: pt(28), color: INK }, paragraph: { spacing: { before: tw(4), after: tw(8), line: 252, lineRule: LineRuleType.AUTO } } },
    heading1: { run: { font: SANS, size: pt(24), bold: true, color: INK }, paragraph: { spacing: { before: 0, after: tw(14) }, keepNext: true } },
    heading2: { run: { font: SANS, size: pt(14), bold: true, color: INK }, paragraph: { spacing: { before: tw(16), after: tw(2) }, keepNext: true } },
    heading3: { run: { font: SANS, size: pt(12), bold: true, color: RED }, paragraph: { spacing: { before: tw(16), after: tw(2) }, keepNext: true } },
  },
  paragraphStyles: [
    style("SectionLabel", "Section label", { size: pt(9), bold: true, color: RED }, { spacing: { after: tw(4) }, keepNext: true }),
    style("Lead", "Section lead", { size: pt(11), color: INK2 }, { spacing: { after: tw(18) } }),
    style("About", "About", { size: pt(9.5), color: MUTED }, { spacing: { after: tw(8) }, keepNext: true }),
    style("Label", "Label", { size: pt(8.5), bold: true, color: MUTED }, { spacing: { before: tw(6), after: tw(3) }, keepNext: true }),
    style("LabelRed", "Label red", { size: pt(8.5), bold: true, color: RED }, { spacing: { before: tw(6), after: tw(3) }, keepNext: true }),
    style("NoteRed", "Note red", { size: pt(8.5), bold: true, color: RED }, { spacing: { before: tw(4), after: tw(8) } }),
    style("Strong", "Headline", { size: pt(13.5), bold: true, color: INK }, { spacing: { after: tw(8) } }),
    style("Small", "Small", { size: pt(8.5), color: MUTED }, { spacing: { after: tw(10) }, indent: { left: tw(20) } }),
    style("Quote", "Quote", { font: SAID, size: pt(12.5), color: INK }, { spacing: { after: tw(6), line: 300, lineRule: LineRuleType.AUTO }, indent: { left: tw(14) }, border: redBar, keepLines: true }),
    style("Spoken", "Spoken line", { font: SAID, size: pt(11.5), color: INK }, { spacing: { after: tw(6) } }),
    style("Cue", "Cue", { font: SAID, size: pt(13), color: INK }, { spacing: { after: tw(7) }, indent: { left: tw(12) }, border: redBar }),
    style("Evidence", "Evidence", { size: pt(10), color: INK2 }, { spacing: { after: tw(6) }, indent: { left: tw(12) }, border: greyBar }),
    style("Rule", "Rule", { size: pt(4) }, { spacing: { before: tw(8), after: tw(12) }, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: RULE, space: 1 } } }),
  ],
};

export async function renderDocx(
  title: string,
  story: Story,
  landing: Landing | null,
  rhetoric: Rhetoric | null = null,
  minutes: number | null = null,
): Promise<Buffer> {
  const kind = KINDS[kindOf(story.kind)];
  const acts = kind.acts;
  const isOther = kindOf(story.kind) === "other";
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const out: Array<Paragraph | Table> = [];
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  let n = 0;
  // Each section opens on a new page with its number, as in the PDF.
  const section = (name: string, intro: string) => {
    n += 1;
    out.push(new Paragraph({ style: "SectionLabel", pageBreakBefore: true, children: [new TextRun(`Section ${n}`)] }));
    out.push(h1(name));
    out.push(lead(intro));
  };
  // Rhetoric suggestions sit under the line they improve, as in the PDF (2 November). Stage 1 only.
  const sugg = (rhetoric?.suggestions ?? []).filter((x) => x.path && cleanLine(x.better) && !isUsed(x, story, landing));
  const used = new Set<string>();
  const suggest = (p: string) => {
    if (landing) return; // the Word file in Stage 2 is the speech outline: suggestions stay in the PDF
    for (const x of sugg.filter((y) => y.path === p || y.path === `landing.${p}`)) {
      used.add(x.path as string);
      const d = checkDevice(x);
      out.push(label("Add power to your words. For example, you could say this:", true));
      out.push(spoken(`“${cleanLine(x.better)}”`));
      out.push(small(`${DEVICE_INTRO} ${d.device}.${d.what ? ` ${d.what}` : ""}`));
    }
  };

  // ---- Cover: the lockup, the big idea and what is inside ----
  out.push(new Paragraph({ spacing: { after: 0 }, children: [run("Jim Harvey's", { size: 7.5, color: MUTED })] }));
  out.push(
    new Paragraph({
      spacing: { after: tw(30) },
      tabStops: [{ type: TabStopType.RIGHT, position: 9340 }],
      children: [run("“ ", { font: SAID, size: 22, color: RED }), run("StoryMachine", { bold: true, size: 15 }), run(`\t${date}`, { size: 9, color: MUTED })],
    }),
  );
  out.push(new Paragraph({ spacing: { after: tw(6) }, children: [run("Your presentation story", { bold: true, size: 10, color: RED })] }));
  out.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(story.bigIdea)] }));
  out.push(para("About", isOther ? `A story in three acts: ${acts.join(", ")}.` : `${kind.label}, in three acts: ${acts.join(", ")}.`, { after: tw(22) }));
  const item = (k: string, a: string, b: string) =>
    new Paragraph({ spacing: { after: tw(4) }, children: [run(`${k}   `, { bold: true, color: RED, size: 10 }), run(`${a} `, { bold: true, size: 10 }), run(b, { size: 10, color: INK2 })] });
  out.push(
    panel(
      landing
        ? [
            new Paragraph({ spacing: { after: tw(4) }, children: [run("What is in this document", { bold: true, size: 11 })] }),
            new Paragraph({ spacing: { after: tw(10) }, children: [run("Your speech outline and your speaker notes, to rehearse from, change and print.", { size: 10, color: INK2 })] }),
            item("1", "Your speech outline.", "The talk from the first word to the last, with your timing."),
            item("2", "Your speaker notes.", "Your story in five lines, then the cues to speak from."),
          ]
        : [
            new Paragraph({ spacing: { after: tw(4) }, children: [run("What is in this document", { bold: true, size: 11 })] }),
            new Paragraph({ spacing: { after: tw(10) }, children: [run("The first draft of your presentation story, built by StoryMachine from your notes and your answers.", { size: 10, color: INK2 })] }),
            item("1", "Check the foundations.", "Your audience and your argument."),
            item("2", "Read the talk out loud.", "Your big idea and the three acts."),
            item("3", "Make it yours.", "The gaps only you can fill, and what to do before you rehearse."),
          ],
    ),
  );

  // ---- Your audience and your argument (Stage 1 only) ----
  if (!landing) {
    section(
      "Your audience and your argument",
      "These are the foundations of your story. Check them first. If any of them is wrong, change it in StoryMachine and find your story again: everything else is built on them.",
    );
    out.push(h2("Your audience analysis"));
    out.push(about("Who is in the room, and what they need from you."));
    const aud: Array<[string, string]> = [["Who they are", story.audience.who]];
    if (story.hero?.wants) aud.push(["What they want", story.hero.wants]);
    if (story.hero?.obstacle) aud.push(["What stands in the way", story.hero.obstacle]);
    aud.push(["What they need to hear", story.audience.needToHear], ["What to leave out", story.audience.doNotNeedToHear]);
    out.push(rows(aud));
    out.push(rule());
    out.push(h2("What you want your audience to do when you finish your presentation"));
    out.push(about("Your statement of intent. If you can't state it clearly, the presentation is not ready."));
    out.push(body(story.intent));
    out.push(rule());
    out.push(h2("Your argument"));
    out.push(about("Your case in one sentence. Everything in the three acts supports it."));
    out.push(body(story.argument));
  }

  // ---- The talk ----
  section(
    landing ? "Your speech outline" : "Your presentation",
    landing
      ? "The talk from the first word to the last. Words set in this typeface are for saying aloud. Learn the Prologue and the Epilogue by heart. Tell the acts in your own words."
      : "Your big idea and the three acts. Add interest and impact in StoryMachine to get the opening, the signposts and the ending.",
  );
  out.push(h2("Your big idea"));
  out.push(about("The one line people will repeat in the corridor afterwards. Everything in your story builds to deliver it clearly and confidently."));
  out.push(new Paragraph({ spacing: { after: tw(12), line: 252, lineRule: LineRuleType.AUTO }, children: [run(story.bigIdea, { font: SAID, size: 22 })] }));
  suggest("bigIdea");
  out.push(h2("Your speech structure"));
  out.push(about(landing ? "Five parts, in the order you give them." : "Three acts. The Prologue and Epilogue come with Stage 2."));
  out.push(
    partsTable([
      ["Prologue", landing ? "The first minute" : "Opening"],
      ["Act 1", acts[0]],
      ["Act 2", acts[1]],
      ["Act 3", acts[2]],
      ["Epilogue", "End with certainty"],
    ]),
  );
  if (landing) {
    const scripted = [landing.prologue, landing.why.signpost, landing.how.signpost, landing.what.signpost, landing.epilogue];
    const secs = (scripted.reduce((k, t) => k + words(t), 0) / 130) * 60;
    const mins = (m: number) => {
      const r = Math.max(0.5, Math.round(m * 2) / 2);
      return `${r % 1 ? r.toFixed(1) : r} minute${r === 1 ? "" : "s"}`;
    };
    out.push(h2("Your timing"));
    out.push(about(minutes ? `Built for ${minutes} minutes, not counting questions.` : "How long the scripted parts take to say, at an easy speaking pace."));
    const t: Array<[string, string]> = [["Prologue, signposts and Epilogue", `About ${secs < 90 ? `${Math.round(secs)} seconds` : mins(secs / 60)}, word for word.`]];
    if (minutes) {
      const left = Math.max(0, minutes - secs / 60);
      t.push(["The three acts", `About ${mins(left)} between them: roughly ${mins(left / 3)} each.`]);
      t.push(["In all", `${minutes} minutes. Time yourself in rehearsal and cut evidence, never the Prologue or the Epilogue.`]);
    } else {
      t.push(["The three acts", "The rest of your time. Give each act about a third of it."]);
    }
    out.push(rows(t));

    out.push(rule());
    out.push(h2("Prologue"));
    out.push(about("The first 30 to 60 seconds, to grab your audience's attention. State the big idea, why it matters, and what you need from them."));
    out.push(spoken(landing.prologue));
    out.push(small(timing(landing.prologue)));
  }
  const actKeys = ["why", "how", "what"] as const;
  const actJobs = [kind.act1, kind.act2, kind.act3];
  actKeys.forEach((key, i) => {
    const act = story[key];
    out.push(rule());
    out.push(h2(`Act ${i + 1}: ${acts[i]}`));
    out.push(about(cap(isOther ? actJobs[i].replace(/^\w+:\s*/, "") : actJobs[i])));
    if (landing) {
      out.push(label(`Your signpost that introduces Act ${i + 1}`, true));
      out.push(spoken(landing[key].signpost));
    }
    out.push(label("Headline"));
    out.push(strong(act.headline));
    suggest(`${key}.headline`);
    out.push(label("What it means"));
    out.push(body(act.coreMessage));
    suggest(`${key}.coreMessage`);
    const fromNotes = act.soundbite.source === "material";
    out.push(label(fromNotes ? "Soundbite: from your notes" : "Soundbite: our suggestion. Put it in your own words.", fromNotes));
    out.push(said(`“${act.soundbite.text}”`));
    suggest(`${key}.soundbite.text`);
    if (act.supportingPoints.length) {
      out.push(label("Evidence: only what carries the point"));
      for (const pnt of act.supportingPoints) out.push(evidence(pnt));
    }
  });
  if (landing) {
    out.push(rule());
    out.push(h2("End with certainty: your Epilogue"));
    out.push(about("Recap your headlines and the actions from here. Send them away with your message ringing in their ears."));
    out.push(spoken(landing.epilogue));
    out.push(small(timing(landing.epilogue)));
  }
  if (/\d/.test(JSON.stringify([story.why, story.how, story.what]))) {
    out.push(para("About", "Every figure here comes from your material. Check each one against its source before you present.", { before: tw(14) }));
  }

  // ---- Suggestions (Stage 1 only: in Stage 2 they are in the PDF) ----
  if (!landing) {
    section("Suggestions from StoryMachine", "This is a first draft. Here's how you can make the message even stronger.");
    if (story.gaps.length) {
      out.push(h2("Fill these gaps"));
      out.push(about("What your material does not say. Only you can supply these."));
      for (const g of story.gaps) out.push(evidence(`☐  ${g}`));
      out.push(rule());
    }
    out.push(h2("Before you rehearse"));
    out.push(about(OWN_IT_LEAD));
    for (const g of ownItAdvice(story, landing)) out.push(evidence(`☐  ${g}`));
    const leftover = sugg.filter((x) => !used.has(x.path as string));
    if (hasRhetoric(rhetoric) && leftover.length) {
      out.push(rule());
      out.push(h2(RHETORIC_TITLE));
      out.push(about(RHETORIC_LEAD));
      for (const x of leftover) out.push(evidence(suggestionLine(x)));
    }
  }

  // ---- Speaker notes (Stage 2) ----
  if (landing) {
    const notes = landing.speechNotes;
    section(
      "Your speaker notes",
      "Speak from the cues, never from a script. Say the five lines first, then rehearse from the cues. The Prologue and the Epilogue word for word are in section 1.",
    );
    out.push(h2("Your story in five lines"));
    out.push(about("The entire talk in 30 seconds. Say it first. It gives you a bird's eye view to make sure that the flow is complete and coherent."));
    out.push(
      rows(
        [
          ["Prologue", landing.fiveLineStory.prologue],
          [`Act 1: ${acts[0]}`, landing.fiveLineStory.why],
          [`Act 2: ${acts[1]}`, landing.fiveLineStory.how],
          [`Act 3: ${acts[2]}`, landing.fiveLineStory.what],
          ["Epilogue", landing.fiveLineStory.epilogue],
        ],
        true,
      ),
    );
    out.push(rule());
    out.push(h2("Your cues"));
    out.push(about("One cue per line, in the order you say them."));
    out.push(h3("Prologue"));
    out.push(about("The first minute. Learn it by heart."));
    for (const c of notes.prologue) out.push(cue(c));
    out.push(para("NoteRed", "Word for word: the Prologue is in section 1. Learn it by heart."));
    actKeys.forEach((k, i) => {
      out.push(h3(`Act ${i + 1}: ${acts[i]}`));
      out.push(about(story[k].headline));
      out.push(label("Your signpost, word for word", true));
      out.push(said(landing[k].signpost));
      for (const c of notes[k]) out.push(cue(c));
    });
    out.push(h3("Epilogue"));
    out.push(about("End with certainty. Learn it by heart."));
    for (const c of notes.epilogue) out.push(cue(c));
    out.push(para("NoteRed", "Word for word: the Epilogue is in section 1. Learn it by heart."));
  }

  // ---- How this was made (Stage 1), then the licence ----
  if (!landing) {
    section("How this was made", "The method behind your story.");
    for (const [name, text] of METHOD) {
      out.push(new Paragraph({ keepNext: true, spacing: { before: tw(8), after: tw(2) }, children: [run(name, { bold: true, size: 11 })] }));
      out.push(new Paragraph({ children: [run(text, { size: 9.5, color: INK2 })] }));
    }
  }
  out.push(rule());
  for (const pr of LICENCE) out.push(new Paragraph({ children: [run(pr, { size: 9.5, color: INK2 })] }));
  out.push(new Paragraph({ alignment: AlignmentType.LEFT, children: [run(SIGN_OFF, { size: 8.5, color: MUTED })] }));

  const footer = new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: RULE, space: 6 } },
        tabStops: [{ type: TabStopType.RIGHT, position: 9340 }],
        children: [
          run(`Jim Harvey's StoryMachine  ·  ${title}`, { size: 7.5, color: MUTED }),
          new TextRun({ children: ["\t", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: pt(7.5), color: MUTED }),
        ],
      }),
    ],
  });

  const doc = new Document({
    creator: "Jim Harvey's StoryMachine",
    title,
    description: landing ? "Stage 2: Add interest and impact" : "Stage 1: Get your story straight",
    fonts: loadFonts(),
    styles: STYLES,
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: tw(54), bottom: tw(66), left: tw(64), right: tw(64), footer: tw(30) } } },
        footers: { default: footer },
        children: out,
      },
    ],
  });
  return Packer.toBuffer(doc);
}
