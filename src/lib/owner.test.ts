import { describe, expect, it } from "vitest";
import { isOwnerEmail } from "./owner";

describe("owner admin rule", () => {
  it("grants the owner email regardless of case", () => {
    expect(isOwnerEmail(" AnujKumar75Yadav@gmail.com ")).toBe(true);
  });
  it("does not grant other emails", () => {
    expect(isOwnerEmail("someone@gmail.com")).toBe(false);
    expect(isOwnerEmail(undefined)).toBe(false);
  });
});
