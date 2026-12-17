import { describe, expect, it } from "vitest";

import { fileToBase64, getMediaType, validateImageFile } from "@/shared/lib/imageUtils";

function makeFile(bytes: number, type: string, name = "x"): File {
  const arr = new Uint8Array(bytes);
  return new File([arr], name, { type });
}

describe("fileToBase64", () => {
  it("strips data URL prefix", async () => {
    const buf = new Uint8Array([1, 2, 3, 4]);
    const file = new File([buf], "a.jpg", { type: "image/jpeg" });
    const b64 = await fileToBase64(file);
    expect(b64).not.toContain("data:");
    expect(b64).not.toContain(",");
    expect(typeof b64).toBe("string");
    expect(b64.length).toBeGreaterThan(0);
  });
});

describe("getMediaType", () => {
  it("returns recognized type", () => {
    expect(getMediaType(makeFile(1, "image/jpeg"))).toBe("image/jpeg");
    expect(getMediaType(makeFile(1, "image/png"))).toBe("image/png");
    expect(getMediaType(makeFile(1, "image/webp"))).toBe("image/webp");
  });

  it("falls back to image/jpeg for unknown", () => {
    expect(getMediaType(makeFile(1, "image/gif"))).toBe("image/jpeg");
    expect(getMediaType(makeFile(1, ""))).toBe("image/jpeg");
  });
});

describe("validateImageFile", () => {
  it("accepts allowed types under size limit", () => {
    expect(validateImageFile(makeFile(1024, "image/jpeg"))).toEqual({
      valid: true,
    });
    expect(validateImageFile(makeFile(1024, "image/png"))).toEqual({
      valid: true,
    });
    expect(validateImageFile(makeFile(1024, "image/webp"))).toEqual({
      valid: true,
    });
  });

  it("rejects non-image types", () => {
    const out = validateImageFile(makeFile(1024, "application/pdf"));
    expect(out.valid).toBe(false);
    expect(out.error).toMatch(/jpg|png|webp/i);
  });

  it("rejects files over 5MB", () => {
    const out = validateImageFile(makeFile(6 * 1024 * 1024, "image/jpeg"));
    expect(out.valid).toBe(false);
    expect(out.error).toMatch(/5MB/);
  });

  it("accepts file at exactly 5MB", () => {
    const out = validateImageFile(makeFile(5 * 1024 * 1024, "image/jpeg"));
    expect(out.valid).toBe(true);
  });
});
