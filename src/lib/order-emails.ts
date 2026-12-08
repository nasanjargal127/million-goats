import "server-only";
import { renderCampaignEmail } from "./campaign-email";
import { unsubscribeUrl } from "./campaigns";
import { socialLinks } from "./content";
import { prisma } from "./db";
import { emailConfigured, escapeHtml, sendEmail } from "./email";
import { formatEventDate, formatMnt } from "./format";
import { site } from "./site";

// Order emails to customers: "payment confirmed" once an order is PAID, and
// one "your seat is still free" reminder after an unpaid order expires. Each
// is recorded on the order before it is sent (and un-recorded if sending
// fails), so it goes out once.

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

// ─── Payment confirmed ──────────────────────────────────────────────────────

export type PaidEmailInput = {
  name: string;
  /** e.g. "Trading Lab · Pro багц · Багш 2" or the merch item. */
  item: string;
  /** Null for merch: the seat row is left out. */
  seats: string | null;
  amountMnt: number;
  orderId: string;
  paymentId: string | null;
  paidAt: Date;
};

/** The layout from email-templates/payment-confirmed.html, every value escaped. */
export function renderPaidEmail(input: PaidEmailInput) {
  const amount = formatMnt(input.amountMnt);
  const paidAt = formatEventDate(input.paidAt);
  const orderUrl = `${site.url}/orders/${input.orderId}`;
  const greeting = input.name ? `Сайн байна уу, ${input.name}!` : "Сайн байна уу!";
  const subject = `Төлбөр баталгаажлаа — ${input.item}`;
  const rows: [string, string][] = [
    ["Үйлчилгээ", input.item],
    ...(input.seats ? ([["Суудал", input.seats]] as [string, string][]) : []),
    ["Захиалгын дугаар", input.orderId],
    ["Төлсөн огноо", paidAt],
    ["Гүйлгээний дугаар", input.paymentId ?? "—"],
  ];

  const text = [
    greeting,
    "",
    `Таны ${amount} төлбөр амжилттай орж, захиалга баталгаажлаа. Million Goats-ийг сонгосонд баярлалаа!`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    `Нийт төлсөн: ${amount}`,
    "",
    `Захиалга харах: ${orderUrl}`,
    "",
    `Асуух зүйл байвал ${site.contact.email} хаягаар эсвэл ${site.contact.phone} дугаарт холбогдоорой.`,
    "",
    site.name,
    site.contact.web,
  ].join("\n");

  const e = escapeHtml;
  const font = "font-family:Arial,Helvetica,sans-serif;";
  const label = "padding:8px 8px 8px 22px;font-size:14px;line-height:1.5;color:#4A5670;";
  const value =
    "padding:8px 22px 8px 0;font-size:15px;line-height:1.5;font-weight:bold;color:#010D26;word-break:break-word;";
  const rowHtml = rows
    .map(
      ([l, v], i) =>
        `<tr><td valign="top" style="${label}${i ? "border-top:1px solid #DCE3EE;" : "width:42%;"}">${e(l)}</td><td valign="top" style="${value}${i ? "border-top:1px solid #DCE3EE;" : ""}">${e(v)}</td></tr>`,
    )
    .join("\n");
  const social = socialLinks
    .flatMap((s) =>
      s.href
        ? [
            `<a href="${e(s.href)}" style="color:#0057D9;font-weight:bold;text-decoration:none;">${e(s.label)}</a>`,
          ]
        : [],
    )
    .join('<span style="color:#A9B4C8;">&nbsp;·&nbsp;</span>');

  const html = `<!doctype html>
<html lang="mn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F2F5FA;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F2F5FA;">${e(`${amount} төлбөр амжилттай орлоо. Захиалга №${input.orderId} баталгаажлаа.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F5FA;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="background:#010D26;border-radius:16px 16px 0 0;padding:28px 32px 36px;${font}">
<a href="${e(site.contact.webUrl)}" style="text-decoration:none;"><img src="${e(site.contact.webUrl)}${site.logos.horizontalOnDark}" width="170" alt="${e(site.name)}" style="display:block;border:0;width:170px;height:auto;"></a>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:32px 0 16px;"><tr>
<td width="56" height="56" align="center" valign="middle" style="width:56px;height:56px;background:#00FFCE;border-radius:28px;${font}font-size:30px;line-height:56px;font-weight:bold;color:#010D26;">&#10003;</td>
</tr></table>
<p style="margin:0 0 8px;font-size:13px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;color:#00FFCE;">QPay · Төлбөр орлоо</p>
<h1 style="margin:0;font-size:34px;line-height:1.15;font-weight:900;color:#FFFFFF;">Төлбөр амжилттай <span style="color:#FF3600;">баталгаажлаа</span></h1>
</td></tr>
<tr><td style="font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td height="6" style="background:#0068FF;width:25%;"></td><td height="6" style="background:#55A2FF;width:25%;"></td><td height="6" style="background:#0068FF;width:25%;"></td><td height="6" style="background:#FF3600;width:25%;"></td>
</tr></table></td></tr>
<tr><td style="background:#FFFFFF;padding:36px 32px 8px;${font}color:#010D26;">
<p style="margin:0 0 16px;font-size:20px;line-height:1.4;font-weight:bold;color:#010D26;">${e(greeting)}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#3A4660;">Таны <strong style="color:#010D26;">${e(amount)}</strong> төлбөр амжилттай орж, захиалга баталгаажлаа. Million Goats-ийг сонгосонд баярлалаа!</p>
</td></tr>
<tr><td style="background:#FFFFFF;padding:12px 32px 8px;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F5FA;border-radius:12px;">
<tr><td colspan="2" style="padding:20px 22px 8px;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#FF3600;">Захиалгын мэдээлэл</td></tr>
${rowHtml}
<tr><td valign="middle" style="padding:14px 8px 20px 22px;font-size:14px;line-height:1.5;font-weight:bold;color:#010D26;border-top:2px solid #010D26;">Нийт төлсөн</td><td valign="middle" style="padding:14px 22px 20px 0;font-size:22px;line-height:1.3;font-weight:900;color:#0068FF;border-top:2px solid #010D26;">${e(amount)}</td></tr>
</table>
</td></tr>
<tr><td style="background:#FFFFFF;padding:24px 32px 36px;border-radius:0 0 16px 16px;${font}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#FF3600;border-radius:12px;">
<a href="${e(orderUrl)}" style="display:inline-block;padding:16px 32px;${font}font-size:16px;font-weight:bold;color:#010D26;text-decoration:none;border-radius:12px;">Захиалга харах &rarr;</a>
</td></tr></table>
<p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#4A5670;">Асуух зүйл байвал <a href="mailto:${e(site.contact.email)}" style="color:#0057D9;font-weight:bold;text-decoration:none;">${e(site.contact.email)}</a> хаягаар эсвэл <a href="${e(site.contact.phoneHref)}" style="color:#0057D9;font-weight:bold;text-decoration:none;">${e(site.contact.phone)}</a> дугаарт холбогдоорой.</p>
</td></tr>
<tr><td style="padding:16px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#010D26;border-radius:16px;"><tr>
<td style="padding:28px 32px;${font}text-align:center;">
<p style="margin:0 0 8px;font-size:18px;line-height:1.35;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#FFFFFF;">One community.<br><span style="color:#00FFCE;">A million goals.</span></p>
<p style="margin:0;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#A9B4C8;">Million Goats — Level up together.</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:28px 32px 8px;${font}text-align:center;">
<p style="margin:0 0 14px;font-size:14px;">${social}</p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#4A5670;">
<a href="${e(site.contact.webUrl)}" style="color:#4A5670;text-decoration:none;">${e(site.contact.web)}</a>
&nbsp;·&nbsp; <a href="${e(site.contact.phoneHref)}" style="color:#4A5670;text-decoration:none;">${e(site.contact.phone)}</a>
&nbsp;·&nbsp; <a href="${e(site.contact.mapUrl)}" style="color:#4A5670;text-decoration:none;">${e(site.contact.streetAddress)}</a>
</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#4A5670;">Та Million Goats-аас захиалга хийж, төлбөр төлсөн тул энэ имэйлийг авч байна.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}

const orderInclude = {
  user: { select: { name: true, email: true } },
  event: { select: { title: true } },
} as const;

/** "Trading Lab · Pro багц · Багш 2": the event, then what was bought. */
function itemOf(order: { itemLabel: string | null; event: { title: string } | null }) {
  return [order.event?.title, order.itemLabel].filter(Boolean).join(" · ") || "Захиалга";
}

/**
 * Sends the "payment confirmed" email once. Never throws: a payment must not
 * fail because of an email. If it cannot be sent now, the daily run
 * (sendMissedPaidEmails) tries again.
 */
export async function sendPaidEmail(orderId: string) {
  if (!emailConfigured) return false;
  try {
    const claimed = await prisma.order.updateMany({
      where: { id: orderId, status: "PAID", paidEmailSentAt: null },
      data: { paidEmailSentAt: new Date() },
    });
    if (claimed.count === 0) return false;
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: orderInclude,
    });
    try {
      await sendEmail({
        to: order.user.email,
        ...renderPaidEmail({
          name: order.user.name,
          item: itemOf(order),
          seats: order.kind === "MERCH" ? null : order.seatLabels.join(", "),
          amountMnt: order.amountMnt,
          orderId: order.id,
          paymentId: order.qpayPaymentId,
          paidAt: order.paidAt ?? new Date(),
        }),
        idempotencyKey: `paid-${order.id}`,
      });
      return true;
    } catch (error) {
      await prisma.order.update({ where: { id: orderId }, data: { paidEmailSentAt: null } });
      throw error;
    }
  } catch (error) {
    console.error(`Could not send the payment email for order ${orderId}`, error);
    return false;
  }
}

/**
 * Daily: retries "payment confirmed" emails that failed in the last 3 days.
 * QPay orders only — orders an admin booked by hand have no invoice and get
 * no email.
 */
export async function sendMissedPaidEmails(now = new Date()) {
  if (!emailConfigured) return { sent: 0, skipped: true };
  const missed = await prisma.order.findMany({
    where: {
      status: "PAID",
      paidEmailSentAt: null,
      qpayInvoiceId: { not: null },
      paidAt: { gte: new Date(now.getTime() - 3 * DAY_MS) },
    },
    select: { id: true },
    take: 200,
  });
  let sent = 0;
  for (const order of missed) if (await sendPaidEmail(order.id)) sent += 1;
  return { sent, skipped: false };
}

// ─── Abandoned checkout ─────────────────────────────────────────────────────

/** Orders that expired between 30 minutes and 2 days ago get a reminder. */
const ABANDONED_MIN_MS = 30 * 60_000;
const ABANDONED_MAX_MS = 2 * DAY_MS;
/** At most one reminder per person in this long. */
const ABANDONED_COOLDOWN_MS = 7 * DAY_MS;

function parseLabel(label: string) {
  const [row, num] = label.split("-");
  return { row, number: Number(num) };
}

type AbandonedOrder = {
  kind: string;
  itemLabel: string | null;
  seatLabels: string[];
  event: { title: string } | null;
};

/** Whether the seats picked are still free: "all", "some" seats elsewhere, or "none" left. */
type SeatsLeft = "all" | "some" | "none";

function abandonedEmailContent(order: AbandonedOrder, seatsLeft: SeatsLeft) {
  const merch = order.kind === "MERCH";
  const item = itemOf(order);
  const seats = order.seatLabels.join(", ");
  const body = merch
    ? `Таны сагсанд үлдсэн ${item} захиалгын төлбөр төлөгдөөгүй тул хугацаа нь дууссан байна. Хүссэн үедээ дахин захиалаад QPay-ээр хэдхэн секундэд төлөх боломжтой.`
    : seatsLeft === "all"
      ? `Таны сонгосон ${item} · ${seats} суудлын төлбөр төлөгдөөгүй тул захиалгын хугацаа дууссан. Сайн мэдээ гэвэл эдгээр суудал одоо ч сул байна — дахин сонгоод QPay-ээр төлөхөд хангалттай.`
      : `Таны сонгосон ${item} · ${seats} суудлын төлбөр төлөгдөөгүй тул захиалгын хугацаа дууссан. Тэдгээр суудал өөр хүнд очсон ч өөр сул суудал байсаар байна.`;
  return {
    subject: merch ? "Таны захиалга дуусаагүй байна" : "Таны суудал хүлээж байна",
    eyebrow: merch ? "Million Goats Merch" : "Trading Lab",
    heading: merch ? "Захиалгаа дуусгах уу?" : "Суудлаа баталгаажуулах уу?",
    body: `${body}\n\nАсуух зүйл байвал ${site.contact.email} хаягаар эсвэл ${site.contact.phone} дугаарт холбогдоорой.`,
    buttonText: merch ? "Дахин захиалах" : "Суудал сонгох",
    buttonUrl: merch ? "/merch" : "/lab",
  };
}

async function seatsLeftFor(order: { eventId: string | null; seatLabels: string[] }, now: Date) {
  if (!order.eventId) return "none" as const;
  const free = {
    eventId: order.eventId,
    OR: [{ status: "AVAILABLE" as const }, { status: "HELD" as const, heldUntil: { lt: now } }],
  };
  const [picked, any] = await Promise.all([
    prisma.seat.count({ where: { ...free, AND: { OR: order.seatLabels.map(parseLabel) } } }),
    prisma.seat.count({ where: free }),
  ]);
  if (order.seatLabels.length > 0 && picked === order.seatLabels.length) return "all" as const;
  return any > 0 ? ("some" as const) : ("none" as const);
}

/**
 * Daily: one reminder to people whose unpaid order expired in the last two
 * days. Skipped for people who opted out of emails, who ordered again since,
 * who got a reminder in the last week, or when the event has no seats left.
 */
export async function sendAbandonedReminders(now = new Date()) {
  if (!emailConfigured) return { sent: 0, failed: 0, skipped: true };
  const candidates = await prisma.order.findMany({
    where: {
      status: "EXPIRED",
      abandonedEmailSentAt: null,
      expiresAt: {
        gte: new Date(now.getTime() - ABANDONED_MAX_MS),
        lt: new Date(now.getTime() - ABANDONED_MIN_MS),
      },
      user: { marketingEmails: true },
    },
    include: { user: { select: { name: true, email: true } }, event: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  // The latest expired order per person and kind.
  const latest = new Map<string, (typeof candidates)[number]>();
  for (const order of candidates) {
    const key = `${order.userId}:${order.kind}`;
    if (!latest.has(key)) latest.set(key, order);
  }

  let sent = 0;
  let failed = 0;
  const reminded = new Set<string>();
  for (const order of latest.values()) {
    if (reminded.has(order.userId)) continue;
    const [orderedSince, remindedRecently] = await Promise.all([
      prisma.order.count({
        where: {
          userId: order.userId,
          kind: order.kind,
          createdAt: { gt: order.createdAt },
          status: { in: ["PENDING", "DEPOSIT_PAID", "PAID", "REFUND_REQUIRED"] },
        },
      }),
      prisma.order.count({
        where: {
          userId: order.userId,
          abandonedEmailSentAt: { gte: new Date(now.getTime() - ABANDONED_COOLDOWN_MS) },
        },
      }),
    ]);
    if (orderedSince > 0 || remindedRecently > 0) continue;
    const seatsLeft = order.kind === "MERCH" ? "all" : await seatsLeftFor(order, now);
    if (seatsLeft === "none") continue;

    const claimed = await prisma.order.updateMany({
      where: { id: order.id, abandonedEmailSentAt: null },
      data: { abandonedEmailSentAt: now },
    });
    if (claimed.count === 0) continue;
    reminded.add(order.userId);
    try {
      const content = abandonedEmailContent(order, seatsLeft);
      await sendEmail({
        to: order.user.email,
        ...renderCampaignEmail(content, {
          name: order.user.name,
          unsubscribeUrl: unsubscribeUrl(order.userId),
        }),
        idempotencyKey: `abandoned-${order.id}`,
      });
      sent += 1;
    } catch (error) {
      console.error(`Could not send the reminder for order ${order.id}`, error);
      await prisma.order.update({ where: { id: order.id }, data: { abandonedEmailSentAt: null } });
      failed += 1;
    }
  }
  return { sent, failed, skipped: false };
}
