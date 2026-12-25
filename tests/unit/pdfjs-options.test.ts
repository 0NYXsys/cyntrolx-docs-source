// pdf.js renders uploaded PDFs in the visitor's browser on this origin. Every
// place that opens a PDF with it must pass PDFJS_DOCUMENT_OPTIONS
// (isEvalSupported: false, CVE-2024-4367), and the installed pdf.js must be a
// release with the fix.
import { PDFJS_DOCUMENT_OPTIONS } from "@/cx/pdfjs";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SOURCE_DIRS = [
  "app",
  "components",
  "context",
  "cx",
  "ee",
  "lib",
  "pages",
];
const PDFJS_IMPORT =
  /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'](?:react-pdf|pdfjs-dist)(?:\/[^"']*)?["']/;

function sourceFiles(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(tsx?|jsx?|mjs)$/.test(entry.name) ? [path] : [];
  });
}

const pdfjsUsers = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
  .map((path) => ({
    path: relative(ROOT, path),
    source: readFileSync(path, "utf8"),
  }))
  .filter(({ source }) => PDFJS_IMPORT.test(source));

const PDFJS_VERSION = (
  JSON.parse(
    readFileSync(join(ROOT, "node_modules/pdfjs-dist/package.json"), "utf8"),
  ) as {
    version: string;
  }
).version;

function semver(version: string): number[] {
  return version.split(/[.-]/).slice(0, 3).map(Number);
}

describe("pdf.js", () => {
  it("is configured to draw fonts without evaluating code", () => {
    expect(PDFJS_DOCUMENT_OPTIONS.isEvalSupported).toBe(false);
    expect(Object.isFrozen(PDFJS_DOCUMENT_OPTIONS)).toBe(true);
  });

  it("gets those options wherever the app opens a document", () => {
    expect(pdfjsUsers.map(({ path }) => path)).toContain(
      "components/view/viewer/pdf-default-viewer.tsx",
    );
    for (const { path, source } of pdfjsUsers) {
      expect(source, path).not.toMatch(/isEvalSupported\s*:\s*true/);

      const documents = source.split(/<Document\s/).slice(1);
      for (const element of documents) {
        const opening = element.split(/<\/Document>|<Page\b/)[0];
        expect(
          opening,
          `${path}: <Document> without the shared options`,
        ).toMatch(/options=\{PDFJS_DOCUMENT_OPTIONS\}/);
      }

      const loads = source.split(/\bgetDocument\s*\(/).slice(1);
      for (const call of loads) {
        expect(
          call.slice(0, 400),
          `${path}: getDocument() without the shared options`,
        ).toMatch(/\.\.\.PDFJS_DOCUMENT_OPTIONS\b/);
      }
    }
  });

  it("resolves to a release with the CVE-2024-4367 fix (4.2.67 or later)", () => {
    const [major, minor, patch] = semver(PDFJS_VERSION);
    const fixed =
      major > 4 || (major === 4 && (minor > 2 || (minor === 2 && patch >= 67)));
    expect(fixed, `pdfjs-dist ${PDFJS_VERSION}`).toBe(true);
  });

  // The viewer loads /vendor/pdfjs/<pdfjs.version>/pdf.worker.min.mjs. pdf.js
  // refuses a worker of another version, so the copy must match the package.
  it("serves the worker of the installed release", () => {
    const served = readFileSync(
      join(ROOT, "public/vendor/pdfjs", PDFJS_VERSION, "pdf.worker.min.mjs"),
    );
    const packaged = readFileSync(
      join(ROOT, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
    );
    expect(served.equals(packaged)).toBe(true);
  });
});
