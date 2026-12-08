import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../test/db";

// syncOrder against a real (in-memory) Postgres. QPay and emails are faked:
// each test says what QPay reports for the order's invoice.

const db = await createTestDb();
const qpay = vi.hoisted(() => ({
  checkInvoicePayment: vi.fn(),
  cancelInvoice: vi.fn(),
  createInvoice: vi.fn(),
}));
const emails = vi.hoisted(() => ({ sendDepositEmail: vi.fn(), sendPartEmail: vi.fn() }));
const orderEmails = vi.hoisted(() => ({ sendPaidEmail: vi.fn() }));
const alerts = vi.hoisted(() => ({ sendSaleAlert: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: db.prisma }));
vi.mock("@/lib/qpay", () => ({ ...qpay, qpayConfigured: true }));
vi.mock("@/lib/installment-emails", () => emails);
vi.mock("@/lib/order-emails", () => orderEmails);
vi.mock("@/lib/sales-alerts", () => alerts);

const { purgeExpiredOrders, syncOrder, verifyOrderSignature } = await import("./booking");
const { prisma } = db;

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

afterAll(() => db.close());

beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
  qpay.checkInvoicePayment.mockResolvedValue({ paid: false, paidAmount: 0, paymentId: null });
  await prisma.user.create({ data: { id: "u1", name: "Bat", email: "bat@example.com" } });
  await prisma.user.create({ data: { id: "u2", name: "Dorj", email: "dorj@example.com" } });
  await prisma.event.create({
    data: {
      id: "e1",
      slug: "trading-lab",
      title: "Trading Lab",
      description: "",
      venue: "",
      priceMnt: 100_000,
      rowCount: 1,
      seatsPerRow: 3,
      seats: { create: [1, 2, 3].map((number) => ({ row: "A", number })) },
    },
  });
});

/** A seat order holding seats A-1 and A-2 with an open QPay invoice. */
async function heldOrder(overrides: Record<string, unknown> = {}) {
  const order = await prisma.order.create({
    data: {
      id: "o1",
      userId: "u1",
      eventId: "e1",
      amountMnt: 200_000,
      seatLabels: ["A-1", "A-2"],
      // Every QPay invoice stores what it asks for.
      qpayInvoiceId: "inv-1",
      chargedMnt: 200_000,
      expiresAt: new Date(Date.now() + 15 * 60_000),
      ...overrides,
    },
  });
  await prisma.seat.updateMany({
    where: { eventId: "e1", number: { in: [1, 2] } },
    data: { status: "HELD", heldUntil: order.expiresAt, orderId: order.id },
  });
  return order;
}

const seats = () =>
  prisma.seat.findMany({ where: { number: { in: [1, 2] } }, orderBy: { number: "asc" } });

function paid(paidAmount: number, paymentId = "pay-1") {
  qpay.checkInvoicePayment.mockResolvedValue({ paid: true, paidAmount, paymentId });
}

describe("syncOrder: paid in full", () => {
  it("marks the order PAID and its seats SOLD", async () => {
    await heldOrder();
    paid(200_000);

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("PAID");
    expect(order?.qpayPaymentId).toBe("pay-1");
    expect((await seats()).map((s) => s.status)).toEqual(["SOLD", "SOLD"]);
    expect(orderEmails.sendPaidEmail).toHaveBeenCalledWith("o1");
    expect(alerts.sendSaleAlert).toHaveBeenCalledWith("o1", { type: "PAID", amountMnt: 200_000 });
  });

  it("stays PAID when the poller and QPay's callback confirm it together", async () => {
    await heldOrder();
    paid(200_000);

    await Promise.all([syncOrder("o1", { force: true }), syncOrder("o1", { force: true })]);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: "o1" } });
    expect(order.status).toBe("PAID");
    expect((await seats()).map((s) => s.status)).toEqual(["SOLD", "SOLD"]);
    // Only the run that recorded the payment tells anyone.
    expect(orderEmails.sendPaidEmail).toHaveBeenCalledTimes(1);
    expect(alerts.sendSaleAlert).toHaveBeenCalledTimes(1);
  });

  it("does not confirm a payment smaller than the invoice", async () => {
    await heldOrder();
    paid(199_999);

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("PENDING");
    expect((await seats()).map((s) => s.status)).toEqual(["HELD", "HELD"]);
    expect(alerts.sendSaleAlert).not.toHaveBeenCalled();
  });

  it("confirms a test account's 100₮ charge (chargedMnt)", async () => {
    await heldOrder({ chargedMnt: 100 });
    paid(100);

    expect((await syncOrder("o1", { force: true }))?.status).toBe("PAID");
  });

  it("flags a refund when a late payment finds a seat sold to someone else", async () => {
    await heldOrder({ status: "EXPIRED", expiresAt: new Date(Date.now() - HOUR) });
    await prisma.seat.updateMany({
      where: { number: { in: [1, 2] } },
      data: { status: "AVAILABLE", heldUntil: null, orderId: null },
    });
    await prisma.order.create({
      data: {
        id: "o2",
        userId: "u2",
        eventId: "e1",
        amountMnt: 100_000,
        seatLabels: ["A-2"],
        status: "PAID",
        expiresAt: new Date(),
      },
    });
    await prisma.seat.updateMany({
      where: { number: 2 },
      data: { status: "SOLD", orderId: "o2" },
    });
    paid(200_000);

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("REFUND_REQUIRED");
    expect(orderEmails.sendPaidEmail).not.toHaveBeenCalled();
    expect(alerts.sendSaleAlert).toHaveBeenCalledWith("o1", {
      type: "REFUND_REQUIRED",
      amountMnt: 200_000,
    });
    // Seat A-1 is not taken by the refunded order; A-2 stays with its buyer.
    expect((await seats()).map((s) => [s.status, s.orderId])).toEqual([
      ["AVAILABLE", null],
      ["SOLD", "o2"],
    ]);
  });

  it("leaves an ended order alone unless QPay calls back", async () => {
    await heldOrder({ status: "EXPIRED", expiresAt: new Date(Date.now() - HOUR) });
    paid(200_000);

    expect((await syncOrder("o1"))?.status).toBe("EXPIRED");
    expect(qpay.checkInvoicePayment).not.toHaveBeenCalled();
  });
});

describe("syncOrder: unpaid hold", () => {
  it("expires the order, cancels the invoice and frees the seats once the hold ends", async () => {
    await heldOrder({ expiresAt: new Date(Date.now() - 60_000) });

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("EXPIRED");
    expect(qpay.cancelInvoice).toHaveBeenCalledWith("inv-1");
    expect((await seats()).map((s) => [s.status, s.orderId])).toEqual([
      ["AVAILABLE", null],
      ["AVAILABLE", null],
    ]);
  });

  it("keeps the hold while it is still running", async () => {
    await heldOrder();

    expect((await syncOrder("o1", { force: true }))?.status).toBe("PENDING");
    expect(qpay.cancelInvoice).not.toHaveBeenCalled();
  });
});

describe("syncOrder: Premium in 4 parts", () => {
  const fourParts = {
    amountMnt: 1_000_002,
    depositMnt: 250_000,
    installmentCount: 4,
    labPackage: "PREMIUM",
    seatLabels: ["A-1"],
    chargedMnt: 250_000,
  };

  it("records the first part, holds the seat until the next part is due and emails", async () => {
    const booked = new Date();
    await heldOrder({ ...fourParts, createdAt: booked });
    paid(250_000, "pay-part-1");

    const order = await syncOrder("o1", { force: true });

    expect(order).toMatchObject({
      status: "DEPOSIT_PAID",
      partsPaid: 1,
      depositInvoiceId: "inv-1",
      depositPaymentId: "pay-part-1",
      qpayInvoiceId: null,
    });
    // Part 2 is due within 30 days of booking (at the next Ulaanbaatar midnight).
    const due = order?.balanceDueAt?.getTime() ?? 0;
    expect(due).toBeGreaterThan(booked.getTime() + 30 * DAY);
    expect(due).toBeLessThanOrEqual(booked.getTime() + 31 * DAY);
    const [seat] = await seats();
    expect(seat).toMatchObject({ status: "HELD", orderId: "o1" });
    expect(seat.heldUntil?.getTime()).toBe(due);
    expect(emails.sendDepositEmail).toHaveBeenCalledWith("o1");
    expect(alerts.sendSaleAlert).toHaveBeenCalledWith("o1", {
      type: "PART_PAID",
      part: 1,
      amountMnt: 250_000,
    });
  });

  it("records a part once when the poller and QPay's callback see it together", async () => {
    await heldOrder(fourParts);
    paid(250_000);

    await Promise.all([syncOrder("o1", { force: true }), syncOrder("o1", { force: true })]);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: "o1" } });

    expect(order.partsPaid).toBe(1);
    expect(order.partPayments).toBeNull();
    expect(emails.sendDepositEmail).toHaveBeenCalledTimes(1);
    expect(alerts.sendSaleAlert).toHaveBeenCalledTimes(1);
  });

  it("records a middle part in partPayments", async () => {
    await heldOrder({
      ...fourParts,
      status: "DEPOSIT_PAID",
      partsPaid: 1,
      depositPaidAt: new Date(),
      depositInvoiceId: "inv-1",
      depositChargedMnt: null,
      qpayInvoiceId: "inv-2",
      balanceDueAt: new Date(Date.now() + 10 * DAY),
    });
    paid(250_000, "pay-part-2");

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("DEPOSIT_PAID");
    expect(order?.partsPaid).toBe(2);
    expect(order?.partPayments).toEqual([
      expect.objectContaining({ part: 2, invoiceId: "inv-2", paymentId: "pay-part-2" }),
    ]);
    expect(emails.sendPartEmail).toHaveBeenCalledWith("o1", 2);
  });

  it("marks the order PAID and the seat SOLD when the last part is paid", async () => {
    await heldOrder({
      ...fourParts,
      status: "DEPOSIT_PAID",
      partsPaid: 3,
      depositPaidAt: new Date(),
      qpayInvoiceId: "inv-4",
      chargedMnt: 250_002,
      balanceDueAt: new Date(Date.now() + 10 * DAY),
    });
    // The last part takes the remainder: 1 000 002 − 3 × 250 000.
    paid(250_002);

    const order = await syncOrder("o1", { force: true });

    expect(order?.status).toBe("PAID");
    expect((await seats())[0].status).toBe("SOLD");
    expect(alerts.sendSaleAlert).toHaveBeenCalledWith("o1", { type: "PAID", amountMnt: 250_002 });
  });

  it("releases the seat and keeps the order when a part is overdue", async () => {
    await heldOrder({
      ...fourParts,
      status: "DEPOSIT_PAID",
      partsPaid: 1,
      depositPaidAt: new Date(Date.now() - 31 * DAY),
      qpayInvoiceId: null,
      balanceDueAt: new Date(Date.now() - HOUR),
    });

    const order = await syncOrder("o1");

    expect(order?.status).toBe("BALANCE_UNPAID");
    expect((await seats())[0]).toMatchObject({ status: "AVAILABLE", orderId: null });
    expect(alerts.sendSaleAlert).toHaveBeenCalledWith("o1", { type: "BALANCE_UNPAID" });

    await syncOrder("o1", { force: true });
    expect(alerts.sendSaleAlert).toHaveBeenCalledTimes(1);
  });
});

describe("purgeExpiredOrders", () => {
  it("expires a forgotten hold but keeps the order for the reminder email", async () => {
    await heldOrder({ expiresAt: new Date(Date.now() - 2 * HOUR) });

    expect(await purgeExpiredOrders()).toMatchObject({ checked: 1, expired: 1, deleted: 0 });
    const order = await prisma.order.findUnique({ where: { id: "o1" } });
    expect(order?.status).toBe("EXPIRED");
    expect((await seats()).map((s) => s.status)).toEqual(["AVAILABLE", "AVAILABLE"]);
  });

  it("leaves expired orders from this week alone", async () => {
    await heldOrder({ status: "EXPIRED", expiresAt: new Date(Date.now() - 6 * DAY) });

    expect(await purgeExpiredOrders()).toMatchObject({ checked: 0 });
    expect(await prisma.order.count()).toBe(1);
  });

  it("deletes expired orders after a week, unless QPay says they were paid", async () => {
    await heldOrder({ status: "EXPIRED", expiresAt: new Date(Date.now() - 8 * DAY) });

    expect(await purgeExpiredOrders()).toMatchObject({ checked: 1, deleted: 1 });
    expect(await prisma.order.count()).toBe(0);
  });
});

describe("verifyOrderSignature", () => {
  it("accepts only the signature made for that order", async () => {
    await heldOrder();
    const { createHmac } = await import("node:crypto");
    const sig = createHmac("sha256", "test-secret").update("qpay:o1").digest("hex");

    expect(verifyOrderSignature("o1", sig)).toBe(true);
    expect(verifyOrderSignature("o2", sig)).toBe(false);
    expect(verifyOrderSignature("o1", "")).toBe(false);
    const tampered = sig.slice(0, -1) + (sig.endsWith("0") ? "1" : "0");
    expect(verifyOrderSignature("o1", tampered)).toBe(false);
  });
});
