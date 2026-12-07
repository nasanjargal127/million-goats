"use server";

import { refresh } from "next/cache";
import { verifyUnsubscribe } from "@/lib/campaigns";
import { prisma } from "@/lib/db";

/**
 * Turns admin emails off (or back on) for the user the signed link was made
 * for. A button press, not the page load, so link scanners in mail apps do
 * not unsubscribe people by opening the link.
 */
export async function setMarketingEmailsAction(userId: string, token: string, subscribed: boolean) {
  if (!verifyUnsubscribe(userId, token)) return;
  await prisma.user.updateMany({ where: { id: userId }, data: { marketingEmails: subscribed } });
  refresh();
}
