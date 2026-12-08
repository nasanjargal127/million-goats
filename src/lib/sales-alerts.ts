import "server-only";
import { userIdsFromEnv } from "./admin";
import { prisma } from "./db";
import { formatMnt } from "./format";
import { installmentCount, partsPaidBeforeLast } from "./sales";
import { site } from "./site";
import { telegram } from "./telegram";

// Telegram messages to the team when money moves: a payment, an installment
// part, a payment that needs refunding, a balance left unpaid. Sent by the
// signal bot (TELEGRAM_BOT_TOKEN) to TELEGRAM_SALES_CHAT_IDS, or to the
// TELEGRAM_ADMIN_IDS when that is not set. Each admin must have pressed Start
// in a private chat with the bot, or Telegram refuses to message them.

export type SaleEvent =
  | { type: "PAID"; amountMnt: number }
  | { type: "PART_PAID"; part: number; amountMnt: number }
  | { type: "REFUND_REQUIRED"; amountMnt: number }
  | { type: "BALANCE_UNPAID" };

type AlertOrder = {
  userId: string;
  kind: string;
  itemLabel: string | null;
  seatLabels: string[];
  contactPhone: string | null;
  depositMnt: number | null;
  depositPaidAt: Date | null;
  installmentCount: number | null;
  partsPaid: number;
  user: { name: string; email: string };
  event: { title: string } | null;
};

/** The message for one event; plain text, so names need no escaping. */
export function saleAlertText(order: AlertOrder, event: SaleEvent) {
  const merch = order.kind === "MERCH";
  const count = installmentCount(order);
  const headline =
    event.type === "PAID"
      ? `${merch ? "🛍 Мерч зарагдлаа" : "💰 Төлбөр орлоо"} · ${formatMnt(event.amountMnt)}${count ? ` (сүүлийн ${count}/${count}-р хэсэг)` : ""}`
      : event.type === "PART_PAID"
        ? `🧩 ${event.part}/${count ?? "?"}-р хэсэг төлөгдлөө · ${formatMnt(event.amountMnt)}`
        : event.type === "REFUND_REQUIRED"
          ? `🚨 БУЦААЛТ ХЭРЭГТЭЙ · ${formatMnt(event.amountMnt)}\nТөлбөр орсон ч суудал өөр хүнд очсон байна. Сурагчтай холбогдож буцаана уу.`
          : `⌛ Үлдэгдэл хугацаандаа төлөгдсөнгүй · ${partsPaidBeforeLast(order)}/${count ?? "?"} хэсэг төлсөн\nСуудал чөлөөлөгдлөө, төлсөн хэсэг буцаагдахгүй.`;
  const test = userIdsFromEnv("QPAY_TEST_USER_IDS").has(order.userId);
  const what = [order.event?.title, order.itemLabel].filter(Boolean).join(" · ") || "Захиалга";
  const who = [order.user.name, order.user.email, order.contactPhone].filter(Boolean).join(" · ");
  const admin = `${site.url}/admin?${new URLSearchParams({ show: "all", q: order.user.email })}`;
  return [
    `${test ? "🧪 ТЕСТ · " : ""}${headline}`,
    "",
    what,
    ...(order.seatLabels.length > 0 ? [`Суудал: ${order.seatLabels.join(", ")}`] : []),
    who,
    admin,
  ].join("\n");
}

function alertChatIds() {
  const sales = userIdsFromEnv("TELEGRAM_SALES_CHAT_IDS");
  return [...(sales.size > 0 ? sales : userIdsFromEnv("TELEGRAM_ADMIN_IDS"))];
}

/** Tells the team on Telegram. Never throws: a payment must not fail because of an alert. */
export async function sendSaleAlert(orderId: string, event: SaleEvent) {
  try {
    const chats = alertChatIds();
    if (!process.env.TELEGRAM_BOT_TOKEN || chats.length === 0) return;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { name: true, email: true } },
        event: { select: { title: true } },
      },
    });
    if (!order) return;
    const text = saleAlertText(order, event);
    const results = await Promise.allSettled(
      chats.map((chatId) =>
        telegram("sendMessage", {
          chat_id: chatId,
          text,
          link_preview_options: { is_disabled: true },
        }),
      ),
    );
    for (const [i, result] of results.entries()) {
      if (result.status === "rejected") {
        console.error(
          `Could not alert Telegram chat ${chats[i]} about order ${orderId}`,
          result.reason,
        );
      }
    }
  } catch (error) {
    console.error(`Could not send the ${event.type} alert for order ${orderId}`, error);
  }
}
