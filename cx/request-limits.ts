// CyntrolX Docs - a size limit for JSON request bodies in App Router route
// handlers. Pages Router API routes get a 1 MB limit from Next.js; route
// handlers get none, so a single request could make the server buffer and
// parse any amount of JSON. Arrays inside the body: see cx/bounded-array.ts.
import { NextResponse } from "next/server";

/** Default body limit for App Router JSON endpoints (same as the Pages Router). */
export const JSON_BODY_LIMIT_BYTES = 1024 * 1024;

export class RequestBodyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 413,
  ) {
    super(message);
  }
}

/**
 * Reads a JSON request body of at most `limit` bytes. Throws RequestBodyError
 * (413 when too large, 400 when not JSON); the body is never buffered past
 * the limit.
 */
export async function readJsonBody(
  req: Request,
  limit: number = JSON_BODY_LIMIT_BYTES,
): Promise<unknown> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    throw new RequestBodyError("Request body too large.", 413);
  }
  if (!req.body) throw new RequestBodyError("Invalid request body.", 400);

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      throw new RequestBodyError("Request body too large.", 413);
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestBodyError("Invalid request body.", 400);
  }
}

/** The response for a RequestBodyError, or null for any other error. */
export function requestBodyErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof RequestBodyError)) return null;
  return NextResponse.json(
    { message: error.message },
    { status: error.status },
  );
}
