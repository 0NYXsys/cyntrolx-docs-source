// CyntrolX Docs - arrays from request data with a length bound that holds.
//
// zod validates every element of an array even when the array is longer than
// its .max(). Before 4.6.6 it also recorded one issue object per failing
// element with no cap (GHSA-mrhx-c7xc-m3w5); a 1 MB JSON body of short strings
// is about 260,000 elements. Docs now runs zod >= 4.6.6, and boundedArray()
// still checks the length first and never looks at the elements of an
// over-long array. Pure zod, so it can be used in shared schemas.
import { z } from "zod";

/**
 * z.array(item).min(min).max(max) that rejects an over-long array with one
 * issue, before any element is parsed.
 */
export function boundedArray<T extends z.ZodTypeAny>(
  item: T,
  max: number,
  { min = 0, minMessage }: { min?: number; minMessage?: string } = {},
) {
  return z
    .unknown()
    .superRefine((value, ctx) => {
      if (Array.isArray(value) && value.length > max) {
        ctx.addIssue({
          code: "too_big",
          origin: "array",
          maximum: max,
          inclusive: true,
          input: value,
          message: `At most ${max} items are allowed`,
          continue: false,
        });
      }
    })
    .pipe(z.array(item).min(min, minMessage).max(max));
}
