// sanitize-html is used only to turn user input (document, team and agreement
// names, rich-text messages) into plain text: every tag is dropped. These
// cases pin that behaviour across sanitize-html upgrades.
import { describe, expect, it } from "vitest";

import { sanitizePlainText, validateContent } from "@/lib/utils/sanitize-html";

describe("sanitizePlainText", () => {
  it.each([
    ["Q3 board pack.pdf", "Q3 board pack.pdf"],
    ["<b>Due diligence</b> index", "Due diligence index"],
    ['<img src=x onerror="alert(1)">Pentest report', "Pentest report"],
    ["<script>alert(1)</script>SOC 2 Type II", "SOC 2 Type II"],
    ["<style>body{}</style>ISO 27001", "ISO 27001"],
    ["<svg><textarea><img src=x onerror=alert(1)></textarea></svg>Scope", "Scope"],
    ['<meta http-equiv="refresh" content="0;url=javascript:alert(1)">Notice', "Notice"],
    ["Tom &amp; Jerry &lt;3", "Tom & Jerry <3"],
    ["CVE-2024-4367 &#x2F; CWE-79", "CVE-2024-4367 / CWE-79"],
    ["line\u0000one\u0007two\u200Bthree\u202E", "line one twothree"],
    ["  e\u0301tude  ", "\u00e9tude"],
  ])("%j -> %j", (input, expected) => {
    expect(sanitizePlainText(input)).toBe(expected);
  });

  it("never returns markup", () => {
    const hostile = [
      "<a href=javascript:alert(1)>x</a>",
      "<iframe srcdoc='<script>alert(1)</script>'></iframe>",
      "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>",
      "<svg><animate attributeName=href values=javascript:alert(1) /></svg>",
      '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
      "<![CDATA[<img src=x onerror=alert(1)>]]>",
    ];
    for (const input of hostile) {
      expect(sanitizePlainText(input)).not.toMatch(/<[a-z!/]/i);
    }
  });
});

describe("validateContent", () => {
  it("returns the plain text", () => {
    expect(validateContent("<p>Access granted to <em>203.0.113.7</em></p>")).toBe(
      "Access granted to 203.0.113.7",
    );
  });

  it("refuses empty and over-long content", () => {
    expect(() => validateContent("<p> </p>")).toThrow("Content cannot be empty");
    expect(() => validateContent("x".repeat(4001))).toThrow(
      "Content cannot be longer than 4000 characters",
    );
  });
});
