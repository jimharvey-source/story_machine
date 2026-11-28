// The speaker notes as cue cards (Jim, 28 November 2026). One card to a page, each page the size of an A6 card
// (landscape), so they print on card stock or scale to any sheet. One card for the story in five lines, then one card per part of the talk:
// the part, its headline, the signpost word for word, then the cues, numbered and large. A part with more cues
// than one card holds runs on to the next card. Same type and colours as the PDF.

import PDFDocument from "pdfkit";
import type { z } from "zod";
import type { LandingInputSchema, StoryInputSchema } from "./schema";
import { KINDS, kindOf } from "./kinds";
import { loadFonts } from "./exportPdf";

type Story = z.infer<typeof StoryInputSchema>;
type Landing = z.infer<typeof LandingInputSchema>;

const INK = "#16140f";
const INK2 = "#3d3a33";
const MUTED = "#7a766c";
const RED = "#b3261e";
const RULE = "#c9c4b8";

type Card = { part: string; sub: string; signpost?: string; cues: string[]; five?: Array<[string, string]>; more?: boolean };

export function renderCards(title: string, story: Story, landing: Landing): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A6", layout: "landscape", margin: 0, autoFirstPage: false, info: { Title: `${story.bigIdea}: cue cards`, Author: "Jim Harvey's StoryMachine" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = loadFonts();
    const font = { sans: "Helvetica", bold: "Helvetica-Bold", said: "Times-Roman" };
    if (fonts) {
      doc.registerFont("SM-Sans", fonts.sans);
      doc.registerFont("SM-Bold", fonts.bold);
      doc.registerFont("SM-Said", fonts.said);
      Object.assign(font, { sans: "SM-Sans", bold: "SM-Bold", said: "SM-Said" });
    }

    const acts = KINDS[kindOf(story.kind)].acts;
    const notes = landing.speechNotes;
    const parts: Card[] = [
      { part: "Prologue", sub: "The first minute. Learn it by heart.", cues: notes.prologue },
      { part: `Act 1 · ${acts[0]}`, sub: story.why.headline, signpost: landing.why.signpost, cues: notes.why },
      { part: `Act 2 · ${acts[1]}`, sub: story.how.headline, signpost: landing.how.signpost, cues: notes.how },
      { part: `Act 3 · ${acts[2]}`, sub: story.what.headline, signpost: landing.what.signpost, cues: notes.what },
      { part: "Epilogue", sub: "End with certainty. Learn it by heart.", cues: notes.epilogue },
    ];

    // Card geometry: one A6 card, landscape, to each page.
    const CW = 419.53;
    const CH = 297.64;
    const PAD = 26;
    const IW = CW - PAD * 2;

    const h = (t: string, f: string, size: number, w = IW, gap = 0.25) => {
      doc.font(f).fontSize(size);
      return doc.heightOfString(t, { width: w, lineGap: size * gap });
    };

    // The space a card has for its cues, after its head.
    const headHeight = (c: Card) => 16 + h(c.sub, font.sans, 8.5) + 8 + (c.signpost ? 12 + h(c.signpost, font.said, 10, IW, 0.2) + 10 : 4);
    const room = (c: Card) => CH - PAD * 2 - headHeight(c) - 22;
    const cuesHeight = (cues: string[], size: number) => cues.reduce((n, q) => n + h(q, font.said, size, IW - 22) + size * 0.45, 0);

    // Pick the largest size that fits; if even the smallest does not, split the cues across cards.
    const MAX = 19;
    const MIN = 12;
    const cards: Card[] = [];
    cards.push({
      part: "Your story in five lines",
      sub: "The entire talk in 30 seconds. Say it first.",
      cues: [],
      five: [
        ["Prologue", landing.fiveLineStory.prologue],
        ["Act 1", landing.fiveLineStory.why],
        ["Act 2", landing.fiveLineStory.how],
        ["Act 3", landing.fiveLineStory.what],
        ["Epilogue", landing.fiveLineStory.epilogue],
      ],
    });
    for (const c of parts) {
      let rest = c.cues.filter((q) => q.trim());
      let first = true;
      do {
        const card: Card = { ...c, signpost: first ? c.signpost : undefined, sub: first ? c.sub : "continued", cues: [] };
        let take = rest.length;
        while (take > 1 && cuesHeight(rest.slice(0, take), MIN) > room(card)) take--;
        card.cues = rest.slice(0, take);
        rest = rest.slice(take);
        card.more = rest.length > 0;
        cards.push(card);
        first = false;
      } while (rest.length);
    }

    const total = cards.length;
    cards.forEach((c, i) => {
      doc.addPage({ size: "A6", layout: "landscape", margin: 0 });
      const x0 = PAD;
      const y0 = PAD;
      const bottom = CH - PAD;

      // Head: the part in red, the card number on the right, then the headline.
      doc.font(font.bold).fontSize(9).fillColor(RED).text(c.part.toUpperCase(), x0, y0, { width: IW, characterSpacing: 0.6, lineBreak: false, ellipsis: true });
      let y = y0 + 16;
      doc.font(font.sans).fontSize(8.5).fillColor(MUTED).text(c.sub, x0, y, { width: IW, lineGap: 8.5 * 0.25 });
      y = doc.y + 8;
      if (c.signpost) {
        doc.font(font.bold).fontSize(7).fillColor(RED).text("SIGNPOST, WORD FOR WORD", x0, y, { characterSpacing: 0.5 });
        y = doc.y + 3;
        doc.font(font.said).fontSize(10).fillColor(INK2).text(c.signpost, x0, y, { width: IW, lineGap: 2 });
        y = doc.y + 10;
      } else {
        y += 4;
      }

      if (c.five) {
        // The largest size at which all five lines fit above the foot.
        const fiveHeight = (size: number) => c.five!.reduce((n, [, v]) => n + h(v, font.said, size, IW - 56, 0.15) + 5, 0);
        let size = 11;
        while (size > 7.5 && fiveHeight(size) > bottom - 22 - y) size -= 0.25;
        for (const [k, v] of c.five) {
          doc.font(font.bold).fontSize(7.5).fillColor(MUTED).text(k, x0, y + 2, { width: 52 });
          doc.font(font.said).fontSize(size).fillColor(INK).text(v, x0 + 56, y, { width: IW - 56, lineGap: size * 0.15 });
          y = doc.y + 5;
        }
      } else {
        const space = bottom - 22 - y;
        let size = MAX;
        while (size > MIN && cuesHeight(c.cues, size) > space) size -= 0.5;
        c.cues.forEach((q) => {
          const lh = h(q, font.said, size, IW - 22);
          doc.rect(x0, y + size * 0.15, 2, Math.min(lh, size * 1.1)).fillColor(RED).fill();
          doc.font(font.said).fontSize(size).fillColor(INK).text(q, x0 + 14, y, { width: IW - 22, lineGap: size * 0.25 });
          y = doc.y + size * 0.45;
        });
        if (c.more) doc.font(font.bold).fontSize(8).fillColor(RED).text("Continued on the next card", x0, bottom - 30, { width: IW });
      }

      // Foot (Jim, 28 November): who made it, the title, then the card number, so a dropped pack goes back in order.
      doc.moveTo(x0, bottom - 13).lineTo(x0 + IW, bottom - 13).lineWidth(0.5).strokeColor(RULE).stroke();
      doc.font(font.sans).fontSize(7).fillColor(MUTED).text(`Created with Jim Harvey's StoryMachine  ·  ${title}`, x0, bottom - 7, { width: IW - 60, lineBreak: false, ellipsis: true, height: 9 });
      doc.font(font.bold).fontSize(7).fillColor(INK).text(`Card ${i + 1} of ${total}`, x0 + IW - 60, bottom - 7, { width: 60, align: "right", lineBreak: false });
    });

    doc.end();
  });
}
