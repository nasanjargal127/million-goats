import { describe, expect, it } from "vitest";
import { invoicePartMnt, isManualOrder, partMnt, saleMoney, summarizeSales } from "./sales";

const base = {
  status: "PAID",
  kind: "SEAT",
  amountMnt: 1_000_000,
  chargedMnt: null,
  depositMnt: null,
  depositChargedMnt: null,
  depositPaidAt: null,
  installmentCount: null,
  partsPaid: 0,
  partPayments: null,
  labPackage: null,
  quantity: null,
  qpayInvoiceId: "inv",
  depositInvoiceId: null,
};

const fourParts = {
  ...base,
  amountMnt: 1_000_002,
  depositMnt: 250_000,
  installmentCount: 4,
  labPackage: "PREMIUM",
};

describe("partMnt", () => {
  it("charges the whole price when paid in full", () => {
    expect(partMnt(base, 1)).toBe(1_000_000);
  });

  it("lets the last of 4 parts take the remainder", () => {
    expect([1, 2, 3, 4].map((p) => partMnt(fourParts, p))).toEqual([
      250_000, 250_000, 250_000, 250_002,
    ]);
  });

  it("treats rows from before installmentCount existed as 2 parts", () => {
    const old = { ...base, depositMnt: 400_000, installmentCount: null };
    expect([partMnt(old, 1), partMnt(old, 2)]).toEqual([400_000, 600_000]);
  });
});

describe("invoicePartMnt", () => {
  it("asks for the next unpaid part", () => {
    expect(invoicePartMnt({ ...fourParts, partsPaid: 0 })).toBe(250_000);
    expect(invoicePartMnt({ ...fourParts, partsPaid: 3, depositPaidAt: new Date() })).toBe(250_002);
  });
});

describe("saleMoney", () => {
  it("takes QPay's 1% fee", () => {
    expect(saleMoney(base)).toEqual({
      received: 1_000_000,
      fee: 10_000,
      net: 990_000,
      test: false,
    });
  });

  it("counts a hand-booked order at full price with no fee", () => {
    const manual = { ...base, qpayInvoiceId: null };
    expect(isManualOrder(manual)).toBe(true);
    expect(saleMoney(manual)).toMatchObject({ received: 1_000_000, fee: 0 });
  });

  it("flags a test account's 100₮ charge", () => {
    expect(saleMoney({ ...base, chargedMnt: 100 })).toMatchObject({ received: 100, test: true });
  });

  it("adds up every part of a fully paid installment order", () => {
    const order = {
      ...fourParts,
      status: "PAID",
      partsPaid: 3,
      depositPaidAt: new Date(),
      depositChargedMnt: 250_000,
      partPayments: [{ chargedMnt: 250_000 }, { chargedMnt: 250_000 }],
      chargedMnt: 250_002,
    };
    expect(saleMoney(order)).toMatchObject({ received: 1_000_002, test: false });
  });

  it("counts only the parts paid so far while the rest is due", () => {
    const order = {
      ...fourParts,
      status: "DEPOSIT_PAID",
      partsPaid: 2,
      depositPaidAt: new Date(),
      depositChargedMnt: 250_000,
      partPayments: [{ chargedMnt: 250_000 }],
      qpayInvoiceId: null,
    };
    expect(saleMoney(order)).toMatchObject({ received: 500_000, test: false });
  });
});

describe("summarizeSales", () => {
  it("leaves test, unpaid and expired orders out of the money", () => {
    const totals = summarizeSales([
      { ...base, labPackage: "PRO" },
      { ...base, chargedMnt: 100 },
      { ...base, status: "EXPIRED" },
      { ...base, status: "REFUND_REQUIRED" },
      { ...base, kind: "MERCH", quantity: 2 },
    ]);
    expect(totals).toMatchObject({
      orders: 2,
      received: 2_000_000,
      pro: 1,
      merchItems: 2,
      testOrders: 1,
      refundRequired: 1,
    });
  });

  it("stops counting the package once a balance goes unpaid", () => {
    const totals = summarizeSales([
      {
        ...fourParts,
        status: "BALANCE_UNPAID",
        partsPaid: 1,
        depositPaidAt: new Date(),
        depositChargedMnt: 250_000,
      },
    ]);
    expect(totals).toMatchObject({ received: 250_000, premium: 0, balanceUnpaid: 1 });
  });
});
