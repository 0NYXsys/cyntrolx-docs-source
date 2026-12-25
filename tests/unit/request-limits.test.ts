// Bounds that keep oversized arrays (GHSA-mrhx-c7xc-m3w5, fixed in zod 4.6.6)
// and unlimited App Router bodies from turning one request into hundreds of
// megabytes of heap.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { boundedArray } from "@/cx/bounded-array";
import {
  JSON_BODY_LIMIT_BYTES,
  RequestBodyError,
  readJsonBody,
  requestBodyErrorResponse,
} from "@/cx/request-limits";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

describe("boundedArray", () => {
  const schema = z.object({
    pages: boundedArray(z.number().int().positive(), 15, { min: 1 }),
  });

  it("accepts arrays within the bounds", () => {
    expect(schema.parse({ pages: [1, 2, 3] })).toEqual({ pages: [1, 2, 3] });
  });

  it("validates elements and the minimum as z.array does", () => {
    expect(schema.safeParse({ pages: [1, -2] }).success).toBe(false);
    expect(schema.safeParse({ pages: [] }).success).toBe(false);
    expect(schema.safeParse({ pages: "1,2" }).success).toBe(false);
  });

  it("rejects an over-long array with one issue, without parsing its elements", () => {
    let elementsParsed = 0;
    const counting = boundedArray(
      z.unknown().superRefine(() => {
        elementsParsed += 1;
      }),
      15,
    );
    const huge = Array.from({ length: 250_000 }, () => "a");
    const result = z.object({ pages: counting }).safeParse({ pages: huge });
    expect(result.success).toBe(false);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0]).toMatchObject({
      code: "too_big",
      maximum: 15,
      path: ["pages"],
    });
    expect(elementsParsed).toBe(0);
  });

  it("plain zod >= 4.6.6 also stops at .max() before walking the elements", () => {
    // zod 3 (and zod 4 before 4.6.6) returned one issue per element plus the
    // length issue here: more than 10,000 issue objects for one request.
    const plain = z.array(z.number()).max(15);
    const result = plain.safeParse(Array.from({ length: 10_000 }, () => "a"));
    expect(result.success).toBe(false);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0]).toMatchObject({ code: "too_big", maximum: 15 });
  });
});

describe("readJsonBody", () => {
  const post = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request("http://localhost/api/views", { method: "POST", body, headers });

  it("parses JSON within the limit", async () => {
    await expect(
      readJsonBody(post(JSON.stringify({ linkId: "clx0s8k2e0000abcd1234efgh" }))),
    ).resolves.toEqual({ linkId: "clx0s8k2e0000abcd1234efgh" });
  });

  it("refuses a declared length over the limit before reading", async () => {
    const req = post("{}", { "content-length": String(JSON_BODY_LIMIT_BYTES + 1) });
    await expect(readJsonBody(req)).rejects.toMatchObject({ status: 413 });
  });

  it("stops reading a streamed body at the limit", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(64 * 1024).fill(0x20));
        if (pulled > 1000) controller.close();
      },
    });
    const req = new Request("http://localhost/api/views/pages", {
      method: "POST",
      body: stream,
      // @ts-expect-error Node.js needs this for a streamed request body
      duplex: "half",
    });
    await expect(readJsonBody(req, 16 * 1024)).rejects.toMatchObject({
      status: 413,
    });
    expect(pulled).toBeLessThan(5);
  });

  it("answers 400 for a body that is not JSON", async () => {
    await expect(readJsonBody(post("linkId=1"))).rejects.toMatchObject({ status: 400 });
  });

  it("maps body errors to responses and leaves other errors alone", async () => {
    const res = requestBodyErrorResponse(new RequestBodyError("Request body too large.", 413));
    expect(res?.status).toBe(413);
    expect(await res?.json()).toEqual({ message: "Request body too large." });
    expect(requestBodyErrorResponse(new Error("database down"))).toBeNull();
  });
});

describe("request parsing stays bounded", () => {
  it("App Router route handlers read bodies only through readJsonBody", () => {
    const unbounded = files(join(ROOT, "app"))
      .filter((path) => path.endsWith("route.ts"))
      .filter((path) =>
        /\b(request|req)\.(json|text|formData|arrayBuffer|blob)\(\)/.test(
          readFileSync(path, "utf8"),
        ),
      )
      .map((path) => relative(ROOT, path));
    expect(unbounded).toEqual([]);
  });

  it("request schemas use boundedArray instead of z.array", () => {
    const dirs = ["app", "pages/api", "lib/api", "lib/zod"].map((d) => join(ROOT, d));
    // folderPathSchema validates catch-all route segments, bounded by the URL
    // length the HTTP server accepts.
    const allowed = new Set(["lib/zod/schemas/folders.ts"]);
    const unbounded = dirs
      .flatMap((dir) => files(dir))
      .map((path) => relative(ROOT, path))
      .filter((path) => !allowed.has(path))
      .filter((path) =>
        /\bz\s*\.array\(|\bz\s*\n\s*\.array\(/.test(readFileSync(join(ROOT, path), "utf8")),
      );
    expect(unbounded).toEqual([]);
  });
});
