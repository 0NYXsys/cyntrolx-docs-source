// Schemas whose zod 3 -> zod 4 migration changed more than a name
// (error maps, z.record, defaults under .optional()).
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ZViewerNotificationPreferencesSchema } from "@/lib/zod/schemas/notifications";
import { documentUploadSchema } from "@/lib/zod/url-validation";
import { tagColors } from "@/lib/types";

describe("zod 4 migration", () => {
  it("viewer notification preferences keep their defaults", () => {
    expect(ZViewerNotificationPreferencesSchema.parse(undefined)).toEqual({ dataroom: {} });
    expect(
      ZViewerNotificationPreferencesSchema.parse({ dataroom: { d1: { enabled: false } } }),
    ).toEqual({ dataroom: { d1: { enabled: false, frequency: "instant" } } });
    expect(
      ZViewerNotificationPreferencesSchema.safeParse({ dataroom: { d1: { enabled: "no" } } })
        .success,
    ).toBe(false);
  });

  it("document upload leaves an omitted storageType undefined, as zod 3 did", async () => {
    const base = { name: "Q3 board pack", url: "https://example.com/q3-board-pack", type: "link" };
    const res = await documentUploadSchema.safeParseAsync(base);
    expect(res.success).toBe(true);
    expect(res.data!.storageType).toBeUndefined();
    const bad = await documentUploadSchema.safeParseAsync({ ...base, storageType: "FTP" });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues.some((i) => i.message === "Invalid storage type")).toBe(true);
  });

  it("custom enum messages still reach the user", () => {
    const color = z.enum(tagColors, {
      error: (issue) =>
        issue.input === undefined ? "Please select a color for the tag" : undefined,
    });
    expect(color.safeParse(undefined).error!.issues[0].message).toBe(
      "Please select a color for the tag",
    );
    expect(color.safeParse("mauve").success).toBe(false);
    expect(color.safeParse(tagColors[0]).success).toBe(true);
  });
});
