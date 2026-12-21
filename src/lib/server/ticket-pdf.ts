import "server-only";
import { production } from "./sales";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { arrivalMessage, formatTicketAmount, premiere, ticketNumber } from "@/lib/premiere";
import { bundleTickets, ticketEventDetails, type TicketBundle } from "./tickets";

const ink = rgb(0.16, 0.11, 0.12);
const wine = rgb(0.23, 0.15, 0.16);
const rose = rgb(0.91, 0.74, 0.7);
const paper = rgb(0.98, 0.96, 0.93);
const white = rgb(1, 1, 1);
const black = rgb(0, 0, 0);
const segments = new Intl.Segmenter("nl", { granularity: "grapheme" });
type FontFace = { font: PDFFont; characters: Set<number> };
type TextRun = { font: PDFFont; text: string };

function qrOnPaper(page: PDFPage, token: string) {
  const { modules } = QRCode.create(token, { errorCorrectionLevel: "M" });
  const padding = 4;
  const cell = 4;
  const x = 56;
  const y = 316;
  const size = (modules.size + 2 * padding) * cell;
  page.drawRectangle({ x, y, width: size, height: size, color: white });
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) {
        page.drawRectangle({
          x: x + (padding + col) * cell,
          y: y + (padding + modules.size - 1 - row) * cell,
          width: cell, height: cell, color: black,
        });
      }
    }
  }
}

function nameLines(name: string, fonts: FontFace[], size: number, maxWidth: number) {
  const lines: TextRun[][] = [];
  let line: TextRun[] = [];
  let width = 0;
  for (const { segment } of segments.segment(name.trim().replace(/\s+/gu, " "))) {
    const face = fonts.find(({ characters }) => [...segment].every((letter) => characters.has(letter.codePointAt(0)!)));
    const font = face?.font ?? fonts[0].font;
    const text = face ? segment : "�";
    const advance = font.widthOfTextAtSize(text, size);
    if (line.length && width + advance > maxWidth) {
      lines.push(line);
      line = [];
      width = 0;
    }
    const run = line.at(-1);
    if (run?.font === font) run.text += text;
    else line.push({ font, text });
    width += advance;
  }
  if (line.length) lines.push(line);
  return lines;
}

export async function createTicketPdf(bundle: TicketBundle, sandbox = false) {
  const tickets = bundleTickets(bundle);
  if (!tickets.length) throw new Error("no_issued_tickets");

  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`NaNegenMaanden | Bestelling ${bundle.order_number}`);
  const dejavu = await pdf.embedFont(await readFile(join(process.cwd(), "src/lib/server/fonts/DejaVuSans.ttf")), { subset: true });
  const fonts: FontFace[] = [{ font: dejavu, characters: new Set(dejavu.getCharacterSet()) }];
  const needsFallback = tickets.some(({ name }) => [...name].some((letter) => !fonts[0].characters.has(letter.codePointAt(0)!)));
  if (needsFallback) {
    const fallback = await pdf.embedFont(await readFile(join(process.cwd(), "src/lib/server/fonts/Unifont.woff")), { subset: true });
    fonts.push({ font: fallback, characters: new Set(fallback.getCharacterSet()) });
  }
  const titleFont = await pdf.embedFont(StandardFonts.TimesRoman);
  const details = ticketEventDetails(bundle.event);

  for (const ticket of tickets) {
    const page = pdf.addPage([595.28, 841.89]);
    page.drawRectangle({ x: 0, y: 635, width: 596, height: 207, color: wine });
    page.drawText(production && !sandbox ? "DOCUMENTAIREPREMIÈRE  /  TICKET" : "DOCUMENTAIREPREMIÈRE  /  TESTTICKET", { x: 56, y: 772, font: dejavu, size: 12, color: rose });
    page.drawText(premiere.title, { x: 54, y: 709, font: titleFont, size: 48, color: paper });
    page.drawText(sandbox ? "TEST • GEEN TOEGANG" : ticketNumber(ticket.ticket_number), { x: 56, y: 665, font: dejavu, size: 16, color: rose });

    page.drawText("BEZOEKER", { x: 56, y: 600, font: dejavu, size: 11, color: wine });
    let nameSize = 20;
    let lines = nameLines(ticket.name, fonts, nameSize, 448);
    while (lines.length > 4 && nameSize > 12) {
      nameSize -= 2;
      lines = nameLines(ticket.name, fonts, nameSize, 448);
    }
    for (const [index, line] of lines.entries()) {
      let x = 56;
      for (const run of line) {
        page.drawText(run.text, { x, y: 569 - index * (nameSize + 5), font: run.font, size: nameSize, color: ink });
        x += run.font.widthOfTextAtSize(run.text, nameSize);
      }
    }

    qrOnPaper(page, sandbox ? "TEST." + bundle.order_id : ticket.token);
    page.drawText("TOEGANG", { x: 254, y: 454, font: dejavu, size: 11, color: wine });
    page.drawText(sandbox ? "Ongeldige QR-code voor de scanner." : "Laat deze QR-code zien bij de ingang.", { x: 254, y: 430, font: dejavu, size: 12, color: ink });
    page.drawText(`Bestelling ${bundle.order_number}`, { x: 254, y: 392, font: dejavu, size: 12, color: ink });
    page.drawText(`${formatTicketAmount(bundle.unit_price_cents)} per persoon`, { x: 254, y: 371, font: dejavu, size: 12, color: ink });

    page.drawLine({ start: { x: 56, y: 283 }, end: { x: 539, y: 283 }, color: rose, thickness: 1 });
    page.drawText(details.date, { x: 56, y: 248, font: titleFont, size: 25, color: ink });
    page.drawText(details.time, { x: 56, y: 221, font: dejavu, size: 13, color: ink });
    page.drawText(details.place, { x: 56, y: 196, font: dejavu, size: 13, color: ink });
    page.drawText(arrivalMessage, { x: 56, y: 153, font: dejavu, size: 13, color: wine, lineHeight: 20, maxWidth: 483 });
  }

  return pdf.save();
}
