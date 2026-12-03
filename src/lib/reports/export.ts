import PDFDocument from "pdfkit";
import type { ReportSection } from "@/lib/reports/weekly";

/**
 * Module 31 — Report Export
 */

export function reportToCsv(sections: ReportSection[]): string {
  const rows: string[][] = [["Section", "Content"]];
  for (const s of sections) {
    const content = Array.isArray(s.content) ? s.content.join(" | ") : s.content;
    rows.push([s.heading, content]);
  }
  return rows
    .map((r) => r.map(escapeCsvCell).join(","))
    .join("\n");
}

export type ExportFormat = "csv" | "pdf";

export async function reportToPdf(title: string, periodStart: string, periodEnd: string, sections: ReportSection[]): Promise<Buffer> {
  const document = new PDFDocument({ size: "A4", margin: 54 });
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });

  document.font("Helvetica-Bold").fontSize(20).text(title, { width: 490 });
  document.moveDown(0.4);
  document.font("Helvetica").fontSize(10).fillColor("#555555").text(`${periodStart} to ${periodEnd}`);
  document.moveDown(1.2);

  for (const section of sections) {
    document.font("Helvetica-Bold").fontSize(13).fillColor("#111111").text(section.heading);
    document.moveDown(0.25);
    document.font("Helvetica").fontSize(10).fillColor("#222222");
    const content = Array.isArray(section.content) ? section.content : [section.content];
    for (const line of content) {
      document.text(line ? `- ${line}` : "", { width: 490, lineGap: 3 });
    }
    document.moveDown(0.8);
  }

  document.end();
  return output;
}

export function exportFilename(title: string, format: ExportFormat): string {
  const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${safe}.${format}`;
}

function escapeCsvCell(value: string): string {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
