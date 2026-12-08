import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../test/db";

// Order emails against a real (in-memory) Postgres, with WeSend faked.

const db = await createTestDb();
const email = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: db.prisma }));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./email")>()),
  ...email,
  emailConfigured: true,
}));

const { renderPaidEmail, sendAbandonedReminders, sendMissedPaidEmails, sendPaidEmail } =
  await import("./order-emails");
const { prisma } = db;

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

afterAll(() => db.close());

beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
  email.sendEmail.mockResolvedValue(undefined);
  await prisma.user.createMany({
    data: [
      { id: "u1", name: "Бат", email: "bat@example.com" },
      { id: "u2", name: "Дорж", email: "dorj@example.com" },
      { id: "out", name: "Сараа", email: "saraa@example.com", marketingEmails: false },
    ],
  });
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

const sentTo = () => email.sendEmail.mock.calls.map(([m]) => m.to).sort();

function order(id: string, data: Record<string, unknown> = {}) {
  return prisma.order.create({
    data: {
      id,
      userId: "u1",
      eventId: "e1",
      amountMnt: 200_000,
      seatLabels: ["A-1", "A-2"],
      itemLabel: "Pro багц",
      qpayInvoiceId: `inv-${id}`,
      expiresAt: new Date(),
      ...data,
    },
  });
}

describe("renderPaidEmail", () => {
  const input = {
    name: "Бат",
    item: "Trading Lab · Pro багц",
    seats: "A-1, A-2",
    amountMnt: 1_200_000,
    orderId: "o1",
    paymentId: "pay-1",
    paidAt: new Date("2026-11-18T06:32:00Z"),
  };

  it("fills the order details, in Ulaanbaatar time", () => {
    const { subject, html, text } = renderPaidEmail(input);
    expect(subject).toBe("Төлбөр баталгаажлаа — Trading Lab · Pro багц");
    for (const part of ["1,200,000₮", "A-1, A-2", "pay-1", "2026.11.18 · 14:32", "/orders/o1"]) {
      expect(html).toContain(part);
      expect(text).toContain(part);
    }
  });

  it("leaves out the seat row for merch, and escapes names", () => {
    const { html } = renderPaidEmail({ ...input, seats: null, name: '<b>"Бат"</b>' });
    expect(html).not.toContain("Суудал");
    expect(html).toContain("&lt;b&gt;&quot;Бат&quot;&lt;/b&gt;");
    expect(html).not.toContain("<b>");
  });
});

describe("sendPaidEmail", () => {
  it("emails a paid order once", async () => {
    await order("o1", { status: "PAID", paidAt: new Date(), qpayPaymentId: "pay-1" });

    await Promise.all([sendPaidEmail("o1"), sendPaidEmail("o1")]);

    expect(email.sendEmail).toHaveBeenCalledTimes(1);
    expect(email.sendEmail.mock.calls[0][0]).toMatchObject({
      to: "bat@example.com",
      idempotencyKey: "paid-o1",
    });
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: "o1" } });
    expect(saved.paidEmailSentAt).not.toBeNull();
  });

  it("does not email an order that is not paid", async () => {
    await order("o1", { status: "REFUND_REQUIRED" });
    expect(await sendPaidEmail("o1")).toBe(false);
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it("does not throw when WeSend fails, and lets the daily run retry", async () => {
    await order("o1", { status: "PAID", paidAt: new Date() });
    email.sendEmail.mockRejectedValueOnce(new Error("down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendPaidEmail("o1")).toBe(false);
    spy.mockRestore();
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: "o1" } })).paidEmailSentAt,
    ).toBeNull();

    expect(await sendMissedPaidEmails()).toEqual({ sent: 1, skipped: false });
    expect(email.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("does not retry manual orders or old payments", async () => {
    await order("manual", { status: "PAID", paidAt: new Date(), qpayInvoiceId: null });
    await order("old", { status: "PAID", paidAt: new Date(Date.now() - 4 * DAY) });

    expect(await sendMissedPaidEmails()).toEqual({ sent: 0, skipped: false });
  });
});

describe("sendAbandonedReminders", () => {
  const expired = (id: string, data: Record<string, unknown> = {}) =>
    order(id, { status: "EXPIRED", expiresAt: new Date(Date.now() - 5 * HOUR), ...data });

  it("reminds once that the seats are still free", async () => {
    await expired("o1");

    expect(await sendAbandonedReminders()).toEqual({ sent: 1, failed: 0, skipped: false });
    const [[mail]] = email.sendEmail.mock.calls;
    expect(mail).toMatchObject({ to: "bat@example.com", idempotencyKey: "abandoned-o1" });
    expect(mail.text).toContain("одоо ч сул байна");
    expect(mail.text).toContain("/lab");
    expect(mail.html).toContain("/unsubscribe?u=u1");

    expect(await sendAbandonedReminders()).toMatchObject({ sent: 0 });
  });

  it("says when the seats went to someone else", async () => {
    await expired("o1");
    await prisma.seat.updateMany({ where: { number: 1 }, data: { status: "SOLD" } });

    await sendAbandonedReminders();
    expect(email.sendEmail.mock.calls[0][0].text).toContain("өөр хүнд очсон");
  });

  it("skips a sold-out event", async () => {
    await expired("o1");
    await prisma.seat.updateMany({ data: { status: "SOLD" } });

    expect(await sendAbandonedReminders()).toMatchObject({ sent: 0 });
  });

  it("sends one email per person, about their latest order", async () => {
    await expired("old", { createdAt: new Date(Date.now() - 10 * HOUR) });
    await expired("new", { createdAt: new Date(Date.now() - 6 * HOUR) });
    await expired("other", { userId: "u2" });

    expect(await sendAbandonedReminders()).toMatchObject({ sent: 2 });
    expect(sentTo()).toEqual(["bat@example.com", "dorj@example.com"]);
    expect(email.sendEmail.mock.calls.map(([m]) => m.idempotencyKey)).toContain("abandoned-new");
  });

  it("skips people who ordered again, opted out, or just expired", async () => {
    await expired("o1", { createdAt: new Date(Date.now() - 6 * HOUR) });
    await order("again", { status: "PAID", qpayInvoiceId: "inv-again" });
    await expired("o2", { userId: "out" });
    await expired("o3", { userId: "u2", expiresAt: new Date(Date.now() - 10 * 60_000) });

    expect(await sendAbandonedReminders()).toMatchObject({ sent: 0 });
  });

  it("skips someone reminded this week", async () => {
    await expired("o1", { abandonedEmailSentAt: new Date(Date.now() - 3 * DAY) });
    await expired("o2", { createdAt: new Date() });

    expect(await sendAbandonedReminders()).toMatchObject({ sent: 0 });
  });
});
