import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../test/db";
import { parseCampaignContent, renderCampaignEmail } from "./campaign-email";

// Admin emails against a real (in-memory) Postgres, with WeSend faked.

const db = await createTestDb();
const email = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: db.prisma }));
vi.mock("@/lib/email", () => ({ ...email, emailConfigured: true }));

const { audienceCounts, createCampaign, deliverCampaign, unsubscribeUrl, verifyUnsubscribe } =
  await import("./campaigns");
const { prisma } = db;

const content = {
  subject: "Open House",
  eyebrow: null,
  heading: "Урьж байна",
  body: "Нээлттэй өдөрлөг.\n\nЦаг: 12:00–20:00",
  buttonText: "Дэлгэрэнгүй",
  buttonUrl: "/lab",
};

afterAll(() => db.close());

beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
  email.sendEmail.mockResolvedValue(undefined);
  await prisma.user.createMany({
    data: [
      { id: "buyer", name: "Бат", email: "bat@example.com", emailVerified: true },
      { id: "new", name: "Дорж", email: "dorj@example.com" },
      { id: "out", name: "Сараа", email: "saraa@example.com", marketingEmails: false },
    ],
  });
  await prisma.order.create({
    data: { userId: "buyer", amountMnt: 1, status: "PAID", expiresAt: new Date() },
  });
});

const sentTo = () => email.sendEmail.mock.calls.map(([m]) => m.to).sort();

describe("audiences", () => {
  it("counts only people who have not unsubscribed", async () => {
    expect(await audienceCounts()).toMatchObject({
      ALL: 2,
      VERIFIED: 1,
      BUYERS: 1,
      NON_BUYERS: 1,
      BALANCE_DUE: 0,
    });
  });
});

describe("createCampaign", () => {
  it("emails each recipient once, by name, with their own unsubscribe link", async () => {
    const result = await createCampaign({ content, audience: "ALL", sentById: "buyer" });

    expect(result).toMatchObject({ sent: 2, failed: 0 });
    expect(sentTo()).toEqual(["bat@example.com", "dorj@example.com"]);
    const toBat = email.sendEmail.mock.calls.find(([m]) => m.to === "bat@example.com")?.[0];
    expect(toBat.text).toContain("Сайн байна уу, Бат!");
    expect(toBat.text).toContain(unsubscribeUrl("buyer"));
    expect(toBat.idempotencyKey).toBe(`campaign-${result.campaignId}-buyer`);
  });

  it("records failures and sends only to them on a retry", async () => {
    email.sendEmail.mockImplementation(async (m: { to: string }) => {
      if (m.to === "dorj@example.com") throw new Error("WeSend refused the email: 429");
    });
    const { campaignId, failed } = await createCampaign({
      content,
      audience: "ALL",
      sentById: "buyer",
    });
    expect(failed).toBe(1);
    const failedRow = await prisma.emailDelivery.findFirstOrThrow({
      where: { campaignId, status: "FAILED" },
    });
    expect(failedRow.error).toContain("429");

    email.sendEmail.mockClear();
    email.sendEmail.mockResolvedValue(undefined);
    expect(await deliverCampaign(campaignId)).toEqual({ sent: 1, failed: 0 });
    expect(sentTo()).toEqual(["dorj@example.com"]);
  });

  it("never emails anyone twice when two runs overlap", async () => {
    const { campaignId } = await createCampaign({ content, audience: "ALL", sentById: "buyer" });
    await prisma.emailDelivery.updateMany({ where: { campaignId }, data: { status: "PENDING" } });
    email.sendEmail.mockClear();

    await Promise.all([deliverCampaign(campaignId), deliverCampaign(campaignId)]);

    expect(sentTo()).toEqual(["bat@example.com", "dorj@example.com"]);
  });

  it("skips someone who unsubscribed after the campaign was created", async () => {
    const { campaignId } = await createCampaign({
      content,
      audience: "NON_BUYERS",
      sentById: "buyer",
    });
    await prisma.emailDelivery.updateMany({ where: { campaignId }, data: { status: "PENDING" } });
    await prisma.user.update({ where: { id: "new" }, data: { marketingEmails: false } });
    email.sendEmail.mockClear();

    expect(await deliverCampaign(campaignId)).toEqual({ sent: 0, failed: 0 });
    expect(email.sendEmail).not.toHaveBeenCalled();
    expect((await prisma.emailDelivery.findFirstOrThrow({ where: { campaignId } })).status).toBe(
      "SKIPPED",
    );
  });
});

describe("unsubscribe links", () => {
  it("only accept the signature made for that user", () => {
    const t = new URL(unsubscribeUrl("buyer")).searchParams.get("t") ?? "";
    expect(verifyUnsubscribe("buyer", t)).toBe(true);
    expect(verifyUnsubscribe("new", t)).toBe(false);
    expect(verifyUnsubscribe("buyer", "")).toBe(false);
  });
});

describe("campaign content", () => {
  it("requires subject, heading and body, and a button only with both fields", () => {
    expect(parseCampaignContent({ ...content, subject: " " }).error).toBeTruthy();
    expect(parseCampaignContent({ ...content, buttonUrl: "" }).error).toBeTruthy();
    expect(parseCampaignContent({ ...content, buttonUrl: "http://x.mn" }).error).toBeTruthy();
    expect(
      parseCampaignContent({ ...content, buttonUrl: "javascript:alert(1)" }).error,
    ).toBeTruthy();
    expect(parseCampaignContent(content).error).toBeNull();
  });

  it("escapes what the admin writes and keeps paragraphs", () => {
    const { html } = renderCampaignEmail(
      { ...content, heading: "<b>Hi</b>", body: "a\n\nb <script>" },
      { name: "Бат", unsubscribeUrl: "https://example.com/u" },
    );
    expect(html).toContain("&lt;b&gt;Hi&lt;/b&gt;");
    expect(html).not.toContain("<script>");
    expect(html.match(/<p style="margin:0 0 16px/g)).toHaveLength(3); // greeting + 2
    expect(html).toContain("https://example.com/u");
  });
});
