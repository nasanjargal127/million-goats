import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CampaignAudience, Prisma } from "@/generated/prisma/client";
import { type CampaignContent, renderCampaignEmail } from "./campaign-email";
import { prisma } from "./db";
import { sendEmail } from "./email";
import { MONEY_STATUSES } from "./sales";
import { site } from "./site";

// Admin emails: an admin writes one on /admin/email and sends it to an
// audience. Recipients are fixed when it is sent (one EmailDelivery row each)
// and every row is claimed before its email goes out, so sending again after a
// failure only reaches those who did not get it.

const paidOrder: Prisma.OrderWhereInput = { status: { in: [...MONEY_STATUSES] } };

export const AUDIENCES: Record<
  CampaignAudience,
  { label: string; hint: string; where: Prisma.UserWhereInput }
> = {
  ALL: { label: "Бүх хэрэглэгч", hint: "Бүртгэлтэй бүх хүн", where: {} },
  VERIFIED: {
    label: "Баталгаажсан имэйлтэй",
    hint: "Имэйлээ баталгаажуулсан эсвэл Google-ээр нэвтэрсэн",
    where: { emailVerified: true },
  },
  BUYERS: {
    label: "Худалдан авалт хийсэн",
    hint: "Lab суудал, багц эсвэл merch төлсөн",
    where: { orders: { some: paidOrder } },
  },
  BALANCE_DUE: {
    label: "Үлдэгдэл төлбөртэй",
    hint: "Premium-ийн дараагийн хэсгээ төлөөгүй",
    where: { orders: { some: { status: "DEPOSIT_PAID" } } },
  },
  NON_BUYERS: {
    label: "Худалдан аваагүй",
    hint: "Бүртгүүлсэн ч юу ч төлөөгүй",
    where: { orders: { none: paidOrder } },
  },
};

export function isAudience(value: unknown): value is CampaignAudience {
  return typeof value === "string" && value in AUDIENCES;
}

/** Recipients of an audience: everyone in it who has not unsubscribed. */
function recipientsWhere(audience: CampaignAudience): Prisma.UserWhereInput {
  return { AND: [AUDIENCES[audience].where, { marketingEmails: true }] };
}

export async function audienceCounts() {
  const ids = Object.keys(AUDIENCES) as CampaignAudience[];
  const counts = await Promise.all(
    ids.map((id) => prisma.user.count({ where: recipientsWhere(id) })),
  );
  return Object.fromEntries(ids.map((id, i) => [id, counts[i]])) as Record<
    CampaignAudience,
    number
  >;
}

// ─── Unsubscribe links ──────────────────────────────────────────────────────

function unsubscribeSignature(userId: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("hex");
}

/** A link that never expires: the signature proves it was made for this user. */
export function unsubscribeUrl(userId: string) {
  const url = new URL("/unsubscribe", site.url);
  url.searchParams.set("u", userId);
  url.searchParams.set("t", unsubscribeSignature(userId));
  return url.toString();
}

export function verifyUnsubscribe(userId: string, token: string) {
  if (!userId || !token) return false;
  const expected = Buffer.from(unsubscribeSignature(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ─── Sending ────────────────────────────────────────────────────────────────

/** How many emails are sent at once (WeSend allows 20 requests a second). */
const CONCURRENCY = 5;
/** A row left SENDING this long was cut off mid-run and may be sent again. */
const STALE_SENDING_MS = 5 * 60_000;

function contentOf(campaign: CampaignContent): CampaignContent {
  const { subject, eyebrow, heading, body, buttonText, buttonUrl } = campaign;
  return { subject, eyebrow, heading, body, buttonText, buttonUrl };
}

/** Saves the campaign with one delivery row per recipient, then sends it. */
export async function createCampaign(input: {
  content: CampaignContent;
  audience: CampaignAudience;
  sentById: string;
}) {
  const campaign = await prisma.$transaction(async (tx) => {
    const created = await tx.emailCampaign.create({
      data: { ...input.content, audience: input.audience, sentById: input.sentById },
    });
    const users = await tx.user.findMany({
      where: recipientsWhere(input.audience),
      select: { id: true, email: true },
    });
    await tx.emailDelivery.createMany({
      data: users.map((u) => ({ campaignId: created.id, userId: u.id, email: u.email })),
    });
    return created;
  });
  const result = await deliverCampaign(campaign.id);
  return { campaignId: campaign.id, ...result };
}

/**
 * Sends every delivery of the campaign that has not gone out yet (new, failed,
 * or cut off mid-run). Safe to run again, and at the same time as another run.
 */
export async function deliverCampaign(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUniqueOrThrow({ where: { id: campaignId } });
  const content = contentOf(campaign);
  const due = await prisma.emailDelivery.findMany({
    where: {
      campaignId,
      OR: [
        { status: { in: ["PENDING", "FAILED"] } },
        { status: "SENDING", updatedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) } },
      ],
    },
    select: { id: true, userId: true, email: true, status: true, updatedAt: true },
    orderBy: { createdAt: "asc" },
  });

  let sent = 0;
  let failed = 0;
  const queue = [...due];
  async function worker() {
    for (let d = queue.shift(); d; d = queue.shift()) {
      // Claim the row exactly as it was read, so a parallel run skips it.
      const claimed = await prisma.emailDelivery.updateMany({
        where: { id: d.id, status: d.status, updatedAt: d.updatedAt },
        data: { status: "SENDING", error: null },
      });
      if (claimed.count === 0) continue;
      const user = await prisma.user.findUnique({
        where: { id: d.userId },
        select: { name: true, marketingEmails: true },
      });
      if (!user?.marketingEmails) {
        // Unsubscribed after the campaign was created.
        await prisma.emailDelivery.update({
          where: { id: d.id },
          data: { status: "SKIPPED", error: "Мэдээлэл авахаа больсон" },
        });
        continue;
      }
      try {
        await sendEmail({
          to: d.email,
          ...renderCampaignEmail(content, {
            name: user.name,
            unsubscribeUrl: unsubscribeUrl(d.userId),
          }),
          // WeSend answers a repeated key with the first response, never a second email.
          idempotencyKey: `campaign-${campaignId}-${d.userId}`,
        });
        await prisma.emailDelivery.update({
          where: { id: d.id },
          data: { status: "SENT", sentAt: new Date() },
        });
        sent += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await prisma.emailDelivery.update({
          where: { id: d.id },
          data: { status: "FAILED", error: message.slice(0, 300) },
        });
        failed += 1;
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { sent, failed };
}

/** The email as one recipient (the admin) would get it, marked as a test. */
export async function sendTestEmail(
  content: CampaignContent,
  to: { id: string; name: string; email: string },
) {
  const letter = renderCampaignEmail(content, {
    name: to.name,
    unsubscribeUrl: unsubscribeUrl(to.id),
  });
  await sendEmail({
    to: to.email,
    ...letter,
    subject: `[Туршилт] ${letter.subject}`.slice(0, 255),
    idempotencyKey: `campaign-test-${to.id}-${Date.now()}`,
  });
}

/** Recent campaigns with their delivery counts, newest first. */
export async function recentCampaigns(take = 20) {
  const campaigns = await prisma.emailCampaign.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: { sentBy: { select: { name: true, email: true } } },
  });
  const counts = await prisma.emailDelivery.groupBy({
    by: ["campaignId", "status"],
    where: { campaignId: { in: campaigns.map((c) => c.id) } },
    _count: true,
  });
  return campaigns.map((c) => {
    const of = (status: string) =>
      counts.find((n) => n.campaignId === c.id && n.status === status)?._count ?? 0;
    return {
      ...c,
      sent: of("SENT"),
      failed: of("FAILED"),
      pending: of("PENDING") + of("SENDING"),
      skipped: of("SKIPPED"),
    };
  });
}
