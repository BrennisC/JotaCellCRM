import { describe, expect, test } from "bun:test";
import {
  creditorLabel,
  FINANCING_OPTIONS,
  financingFor,
  frequencyForCreditor,
  isCreditor,
} from "./financing";

describe("financing companies", () => {
  test("each creditor maps to its payment frequency", () => {
    expect(frequencyForCreditor("PAYJOY")).toBe("weekly");
    expect(frequencyForCreditor("KRECE")).toBe("biweekly");
    expect(frequencyForCreditor("EFECTIBANK")).toBe("monthly");
  });

  test("only known creditors are accepted", () => {
    expect(FINANCING_OPTIONS.every((option) => isCreditor(option.id))).toBe(
      true,
    );
    expect(isCreditor("PAYJOY")).toBe(true);
    expect(isCreditor("OTRO")).toBe(false);
    expect(isCreditor(null)).toBe(false);
    expect(() => frequencyForCreditor("OTRO")).toThrow();
  });

  test("formats labels for the admin UI", () => {
    expect(creditorLabel("PAYJOY")).toBe("PayJoy · Semanal");
    expect(financingFor("KRECE")?.frequencyLabel).toBe("Quincenal");
    expect(creditorLabel(null)).toBe("Sin crédito");
  });
});
