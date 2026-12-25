// CyntrolX Docs - writes a small multi-page PDF used by the end-to-end tests.
//   node tests/e2e/make-fixture-pdf.mjs <out.pdf>
import { writeFileSync } from "node:fs";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const out = process.argv[2] || "tests/e2e/fixtures/assessment-summary.pdf";
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const pages = [
  ["External assessment summary", "Northwind Security · prepared 2026-11-10", [
    "Scope: 3 internet-facing applications, 41 hosts in 198.51.100.0/24.",
    "Window: 2026-10-27T08:00:00Z to 2026-11-07T18:00:00Z.",
    "Result: 2 high, 5 medium, 9 low findings; no critical findings.",
  ]],
  ["Finding H-01", "CVE-2024-3400 exposure on edge gateway", [
    "Asset: vpn-gw-01 (203.0.113.17), observed 2026-11-03T14:12:09Z.",
    "Weakness: CWE-77 command injection in the management interface.",
    "Status: patched 2026-11-05, retest passed 2026-11-06.",
  ]],
  ["Finding H-02", "Outdated TLS configuration", [
    "Asset: portal.northwind.example (192.0.2.44).",
    "TLS 1.0 and 1.1 accepted; CWE-327.",
    "Owner: platform team, due 2026-11-21.",
  ]],
  ["Appendix", "Method and evidence", [
    "Evidence is attached per finding with request/response captures.",
    "All times are UTC (ISO 8601).",
    "Distribution: restricted. Share only through controlled links.",
  ]],
];
for (const [title, subtitle, lines] of pages) {
  const page = doc.addPage([595, 842]);
  page.drawRectangle({ x: 0, y: 782, width: 595, height: 60, color: rgb(0.06, 0.05, 0.1) });
  page.drawText("CyntrolX Docs fixture", { x: 40, y: 806, size: 10, font, color: rgb(0.7, 0.66, 0.77) });
  page.drawText(title, { x: 40, y: 720, size: 26, font: bold, color: rgb(0.1, 0.09, 0.14) });
  page.drawText(subtitle, { x: 40, y: 690, size: 13, font, color: rgb(0.41, 0.4, 0.46) });
  lines.forEach((line, i) =>
    page.drawText(line, { x: 40, y: 630 - i * 26, size: 12, font, color: rgb(0.1, 0.09, 0.14) }),
  );
}
writeFileSync(out, await doc.save());
console.log(`wrote ${out}`);
