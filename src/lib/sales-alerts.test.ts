import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../test/db";

const db = await createTestDb();
const tg = vi.hoisted(() => ({ telegram: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: db.prisma }));
vi.mock("@/lib/telegram", () => tg);

const { saleAlertText, sendSaleAlert } = await import("./sales-alerts");
const { prisma } = db;

const order = {
  userId: "u1",
  kind: "SEAT",
  itemLabel: "Premium багц",
  seatLabels: ["B-5"],
  contactPhone: null,
  depositMnt: 250_000,
  depositPaidAt: new Date(),
  installmentCount: 4,
  partsPaid: 2,
  user: { name: "Бат", email: "bat@example.com" },
  event: { title: "Trading Lab" },
};

afterAll(() => db.close());

beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "token");
  vi.stubEnv("TELEGRAM_ADMIN_IDS", "111, 222");
  vi.stubEnv("TELEGRAM_SALES_CHAT_IDS", "");
  vi.stubEnv("QPAY_TEST_USER_IDS", "");
  tg.telegram.mockResolvedValue({});
});

afterEach(() => vi.unstubAllEnvs());

describe("saleAlertText", () => {
  it("names the part, the buyer and what they bought", () => {
    const text = saleAlertText(order, { type: "PART_PAID", part: 2, amountMnt: 250_000 });
    expect(text).toContain("2/4-р хэсэг төлөгдлөө · 250,000₮");
    expect(text).toContain("Trading Lab · Premium багц");
    expect(text).toContain("Суудал: B-5");
    expect(text).toContain("Бат · bat@example.com");
    expect(text).toContain("/admin?show=all&q=bat%40example.com");
  });

  it("makes a refund stand out", () => {
    expect(saleAlertText(order, { type: "REFUND_REQUIRED", amountMnt: 1 })).toMatch(
      /^🚨 БУЦААЛТ ХЭРЭГТЭЙ/,
    );
  });

  it("marks test accounts", () => {
    vi.stubEnv("QPAY_TEST_USER_IDS", "u1");
    expect(saleAlertText(order, { type: "PAID", amountMnt: 100 })).toMatch(/^🧪 ТЕСТ/);
  });
});

describe("sendSaleAlert", () => {
  beforeEach(async () => {
    await prisma.user.create({ data: { id: "u1", name: "Бат", email: "bat@example.com" } });
    await prisma.order.create({
      data: { id: "o1", userId: "u1", amountMnt: 1, expiresAt: new Date(), kind: "MERCH" },
    });
  });

  it("messages every admin", async () => {
    await sendSaleAlert("o1", { type: "PAID", amountMnt: 89_000 });
    expect(tg.telegram.mock.calls.map(([, p]) => p.chat_id)).toEqual(["111", "222"]);
    expect(tg.telegram.mock.calls[0][1].text).toContain("Мерч зарагдлаа · 89,000₮");
  });

  it("prefers TELEGRAM_SALES_CHAT_IDS", async () => {
    vi.stubEnv("TELEGRAM_SALES_CHAT_IDS", "-100123");
    await sendSaleAlert("o1", { type: "PAID", amountMnt: 1 });
    expect(tg.telegram.mock.calls.map(([, p]) => p.chat_id)).toEqual(["-100123"]);
  });

  it("never throws, even when Telegram fails", async () => {
    tg.telegram.mockRejectedValue(new Error("blocked"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendSaleAlert("o1", { type: "PAID", amountMnt: 1 })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("does nothing without a bot token", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    await sendSaleAlert("o1", { type: "PAID", amountMnt: 1 });
    expect(tg.telegram).not.toHaveBeenCalled();
  });
});
