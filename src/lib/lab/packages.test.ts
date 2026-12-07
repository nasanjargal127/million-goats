import { describe, expect, it } from "vitest";
import {
  dueText,
  installmentDueAt,
  installmentsOpen,
  LAB_PACKAGES,
  labChoiceDueNow,
  labChoicePrice,
  PREMIUM_INSTALLMENTS,
  PSYCHOLOGIST_ADDON_MNT,
  parseLabChoice,
  TEACHERS,
} from "./packages";

const teacher = TEACHERS.find((t) => !t.psychologist);
const psychologist = TEACHERS.find((t) => t.psychologist);

describe("parseLabChoice", () => {
  it("rejects unknown packages and teachers", () => {
    expect(parseLabChoice(null)).toBeNull();
    expect(parseLabChoice({ labPackage: "GOLD" })).toBeNull();
    expect(parseLabChoice({ labPackage: "PRO", teacher: "Nobody" })).toBeNull();
  });

  it("only lets the 6-month Premium be paid in 2 or 4 parts", () => {
    expect(parseLabChoice({ labPackage: "PREMIUM", parts: 4 })?.parts).toBe(4);
    expect(parseLabChoice({ labPackage: "PREMIUM", parts: 3 })?.parts).toBe(1);
    expect(parseLabChoice({ labPackage: "PREMIUM_2M", parts: 4 })?.parts).toBe(1);
    expect(parseLabChoice({ labPackage: "PRO", teacher: teacher?.name, parts: 4 })?.parts).toBe(1);
  });

  it("drops the psychologist add-on when the psychologist is the chosen teacher", () => {
    if (!teacher || !psychologist) return;
    const withAddon = parseLabChoice({
      labPackage: "PRO",
      teacher: teacher.name,
      withPsychologist: true,
    });
    const psych = parseLabChoice({
      labPackage: "PRO",
      teacher: psychologist.name,
      withPsychologist: true,
    });
    expect(withAddon?.withPsychologist).toBe(true);
    expect(psych?.withPsychologist).toBe(false);
  });
});

describe("prices", () => {
  it("adds the add-on to Pro and charges only the first part of a Premium in parts", () => {
    const pro = parseLabChoice({
      labPackage: "PRO",
      teacher: teacher?.name,
      withPsychologist: true,
    });
    if (!pro) throw new Error("no Pro choice");
    expect(labChoicePrice(pro)).toBe(LAB_PACKAGES.PRO.priceMnt + PSYCHOLOGIST_ADDON_MNT);

    const premium = parseLabChoice({ labPackage: "PREMIUM", parts: 4 });
    if (!premium) throw new Error("no Premium choice");
    expect(labChoiceDueNow(premium)).toBe(Math.floor(LAB_PACKAGES.PREMIUM.priceMnt / 4));
  });
});

describe("installment deadlines", () => {
  it("closes 2 parts after its cut-off and always offers 4", () => {
    const after = new Date(PREMIUM_INSTALLMENTS.twoPartsOpenUntil.getTime() + 1);
    expect(installmentsOpen(2, after)).toBe(false);
    expect(installmentsOpen(4, after)).toBe(true);
  });

  it("gives each of 4 parts until the Ulaanbaatar midnight after 30 more days", () => {
    // Booked 10 Dec 23:30 in Ulaanbaatar (15:30 UTC).
    const booked = new Date("2026-12-10T15:30:00Z");
    // Part 2: whole of 9 Jan counts, so due at 10 Jan 00:00 UB = 9 Jan 16:00 UTC.
    expect(installmentDueAt(4, 2, booked).toISOString()).toBe("2027-01-09T16:00:00.000Z");
    expect(installmentDueAt(4, 3, booked).toISOString()).toBe("2027-02-08T16:00:00.000Z");
    expect(installmentDueAt(2, 2, booked)).toEqual(PREMIUM_INSTALLMENTS.twoPartsBalanceDueAt);
  });

  it("shows the deadline in Mongolian with the right suffix", () => {
    expect(dueText(new Date("2027-01-09T16:00:00.000Z"))).toBe("1-р сарын 10-аас өмнө");
    expect(dueText(new Date("2026-12-31T16:00:00.000Z"))).toBe("1-р сарын 1-ээс өмнө");
    expect(dueText(new Date("2027-01-09T16:00:00.000Z"), "en")).toBe("before Jan 10");
  });
});
