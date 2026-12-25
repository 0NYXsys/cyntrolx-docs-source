// CyntrolX Docs - pdf.js settings for every place that opens a PDF in the
// browser (react-pdf <Document options>, pdfjs.getDocument).
//
// isEvalSupported must stay false. When it is true, pdf.js turns font glyph
// outlines read from the PDF into JavaScript source and evaluates it, which is
// how a crafted font ran arbitrary script in pdf.js before 4.2.67
// (CVE-2024-4367). With it off, pdf.js draws the same glyphs through its
// interpreter. Uploaded documents come from outside the tenant, so this stays
// off even on a fixed pdf.js. tests/unit/pdfjs-options.test.ts enforces it.
export const PDFJS_DOCUMENT_OPTIONS = Object.freeze({
  isEvalSupported: false,
  cMapUrl: "cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "standard_fonts/",
});
