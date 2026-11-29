import { describe, expect, it } from "vitest";
import { MODELS, creditsFor, quote } from "../pricing";

describe("pricing: provider cost + 60%", () => {
  it("applies the 60% markup at 59.52 credits per USD", () => {
    // $0.039 × 1.6 × 59.52 = 3.714 → 4 credits
    expect(quote({ model: "gemini-2.5-flash-image" })!.credits).toBe(4);
    // $0.004 × 1.6 × 59.52 = 0.381 → minimum 1 credit
    expect(quote({ model: "z-image" })!.credits).toBe(1);
    // Kling 3.0, 5s 1080p + sound: (0.09 + 0.03) × 5 = $0.60 → 57.13 → 58
    expect(quote({ model: "kling-3.0", seconds: 5, resolution: "1080p", audio: true })!.credits).toBe(58);
    // Veo 3.1, 8s: $3.20 → 304.7 → 305
    expect(quote({ model: "veo-3.1-generate-preview", seconds: 8 })!.credits).toBe(305);
  });
  it("snaps video length to what the provider accepts", () => {
    expect(quote({ model: "veo-3.1-fast-generate-preview", seconds: 5 })!.usd).toBeCloseTo(0.15 * 4); // 4 is nearest to 5 among 4,6,8 (tie keeps first)
    expect(quote({ model: "runway", seconds: 7 })!.usd).toBeCloseTo(0.015 * 5);
  });
  it("never sells below cost for any model", () => {
    for (const m of MODELS) {
      const q = quote({ model: m.id, seconds: 5 })!;
      expect(q.credits / 59.52).toBeGreaterThanOrEqual(q.usd * 1.6 - 1e-9);
    }
  });
  it("creditsFor ignores float noise", () => {
    expect(creditsFor(0.0625, 0.6, 50)).toBe(5);
  });
});
