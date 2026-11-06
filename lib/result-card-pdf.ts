import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { StudentResultCard } from "./result-cards.ts";
export async function createResultCardPdf(card: StudentResultCard) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${card.name} - ${card.assessment} - Result card`);
  doc.setAuthor("Horizon Academy");
  doc.setSubject("Published student examination results");
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    ink = rgb(0.18, 0.17, 0.24),
    muted = rgb(0.46, 0.44, 0.51),
    accent = rgb(0.38, 0.29, 0.57),
    line = rgb(0.88, 0.87, 0.91),
    pale = rgb(0.965, 0.955, 0.98),
    green = rgb(0.16, 0.43, 0.32),
    red = rgb(0.66, 0.23, 0.29);
  const width = 595.28,
    height = 841.89,
    margin = 42,
    content = width - margin * 2;
  let page = doc.addPage([width, height]),
    y = height - margin;
  const text = (
    value: string,
    x: number,
    top: number,
    size = 10,
    strong = false,
    color = ink,
  ) =>
    page.drawText(value, {
      x,
      y: top - size,
      size,
      font: strong ? bold : regular,
      color,
    });
  const wrap = (value: string, max: number, size = 10, strong = false) => {
    const font = strong ? bold : regular;
    const words = value.split(/\s+/),
      lines: string[] = [];
    let row = "";
    for (const word of words) {
      if (
        font.widthOfTextAtSize((row + " " + word).trim(), size) > max &&
        row
      ) {
        lines.push(row);
        row = word;
      } else row = (row + " " + word).trim();
    }
    if (row) lines.push(row);
    return lines;
  };
  const rule = (top: number) =>
    page.drawLine({
      start: { x: margin, y: top },
      end: { x: width - margin, y: top },
      thickness: 0.6,
      color: line,
    });
  function header(continued = false) {
    page.drawRectangle({
      x: margin,
      y: y - 36,
      width: 36,
      height: 36,
      color: accent,
    });
    page.drawSvgPath("M 0 8 L 13 0 L 26 8 L 13 16 Z", {
      x: margin + 5,
      y: y - 10,
      scale: 1,
      color: rgb(1, 1, 1),
    });
    text("HORIZON ACADEMY", margin + 48, y - 1, 17, true, accent);
    text(card.branch, margin + 48, y - 25, 9, false, muted);
    y -= 53;
    for (const row of wrap(card.address, content, 9)) {
      text(row, margin, y, 9, false, muted);
      y -= 13;
    }
    y -= 12;
    rule(y);
    y -= 24;
    text(
      continued ? "RESULT CARD - CONTINUED" : "STUDENT RESULT CARD",
      margin,
      y,
      10,
      true,
      accent,
    );
    y -= 24;
    for (const row of wrap(card.assessment, content, 19, true)) {
      text(row, margin, y, 19, true);
      y -= 25;
    }
    text(card.examDates, margin, y, 9, false, muted);
    y -= 30;
  }
  function tableHead() {
    page.drawRectangle({
      x: margin,
      y: y - 29,
      width: content,
      height: 29,
      color: pale,
    });
    ["SUBJECT", "OBTAINED", "TOTAL", "PASSING", "RESULT"].forEach((v, i) =>
      text(
        v,
        [margin + 11, margin + 229, margin + 303, margin + 362, margin + 432][
          i
        ],
        y - 10,
        8,
        true,
        muted,
      ),
    );
    y -= 29;
  }
  function footer() {
    rule(48);
    text(
      "Computer-generated result card | Published results only",
      margin,
      36,
      8,
      false,
      muted,
    );
    const value = `Issued ${card.issued}`;
    text(
      value,
      width - margin - regular.widthOfTextAtSize(value, 8),
      36,
      8,
      false,
      muted,
    );
  }
  header();
  const fields = [
    ["Student", card.name],
    ["Father name", card.fatherName],
    ["Class", card.className],
    ["Roll number", card.roll],
  ];
  for (let i = 0; i < fields.length; i += 2) {
    let rowHeight = 0;
    for (let j = 0; j < 2; j++) {
      const [label, value] = fields[i + j],
        x = margin + j * (content / 2);
      text(label.toUpperCase(), x, y, 8, false, muted);
      const lines = wrap(value, content / 2 - 20, 11, true);
      lines.forEach((l, k) => text(l, x, y - 15 - k * 15, 11, true));
      rowHeight = Math.max(rowHeight, 34 + lines.length * 15);
    }
    y -= rowHeight;
  }
  y -= 4;
  tableHead();
  for (const row of card.rows) {
    const names = wrap(row.subject, 205, 10),
      rowHeight = Math.max(34, names.length * 14 + 18);
    if (y - rowHeight < 190) {
      footer();
      page = doc.addPage([width, height]);
      y = height - margin;
      header(true);
      tableHead();
    }
    names.forEach((value, i) => text(value, margin + 11, y - 12 - i * 14, 10));
    text(
      row.obtained === null ? "Pending" : String(row.obtained),
      margin + 240,
      y - 12,
      10,
      true,
    );
    text(
      row.total === null ? "-" : String(row.total),
      margin + 314,
      y - 12,
      10,
    );
    text(
      row.passing === null ? "-" : String(row.passing),
      margin + 377,
      y - 12,
      10,
    );
    text(
      row.status,
      margin + 439,
      y - 12,
      9,
      true,
      row.status === "Pass" ? green : row.status === "Fail" ? red : muted,
    );
    y -= rowHeight;
    rule(y);
  }
  if (y < 250) {
    footer();
    page = doc.addPage([width, height]);
    y = height - margin;
    header(true);
  }
  y -= 24;
  page.drawRectangle({
    x: margin,
    y: y - 62,
    width: content,
    height: 62,
    color: pale,
  });
  const metrics = [
    ["OBTAINED", String(card.obtained)],
    ["TOTAL", card.total === null ? "-" : String(card.total)],
    ["PERCENTAGE", card.percentage === null ? "-" : `${card.percentage}%`],
    ["OVERALL RESULT", card.overall],
  ];
  metrics.forEach(([label, value], i) => {
    const x = margin + 15 + i * (content / 4);
    text(label, x, y - 12, 8, false, muted);
    text(
      value,
      x,
      y - 31,
      17,
      true,
      i === 3
        ? card.overall === "Pass"
          ? green
          : card.overall === "Fail"
            ? red
            : accent
        : ink,
    );
  });
  y -= 82;
  if (card.overall === "Pending") {
    for (const value of wrap(
      `${card.released} of ${card.rows.length} subjects released. Pending subjects are excluded from obtained marks; the overall result remains pending.`,
      content,
      9,
    )) {
      text(value, margin, y, 9, false, muted);
      y -= 13;
    }
  } else {
    text(
      "Overall pass requires passing every listed subject.",
      margin,
      y,
      9,
      false,
      muted,
    );
    y -= 16;
  }
  y -= 33;
  for (const [x, label] of [
    [margin, "Class teacher"],
    [width - margin - 150, "Principal / authorised signatory"],
  ] as const) {
    page.drawLine({
      start: { x, y },
      end: { x: x + 150, y },
      thickness: 0.6,
      color: line,
    });
    text(label, x, y - 10, 8, false, muted);
  }
  footer();
  return doc.save();
}
