"use server";

import { refresh } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { getSession } from "@/lib/auth";
import { parseCampaignContent } from "@/lib/campaign-email";
import { createCampaign, deliverCampaign, isAudience, sendTestEmail } from "@/lib/campaigns";
import { emailConfigured } from "@/lib/email";

export type EmailActionState = { error: string | null; done: string | null };

async function adminSession() {
  const session = await getSession();
  if (!session || !(await isAdmin(session.user.id))) return null;
  return session;
}

const notAdmin = { error: "Зөвхөн админ имэйл илгээх боломжтой.", done: null };
const notConfigured = {
  error: "Имэйл илгээх тохиргоо (WESEND_API_KEY) энэ орчинд алга.",
  done: null,
};

/** Sends the draft to the admin's own address, marked [Туршилт]. */
export async function sendTestAction(input: Record<string, unknown>): Promise<EmailActionState> {
  const session = await adminSession();
  if (!session) return notAdmin;
  if (!emailConfigured) return notConfigured;
  const parsed = parseCampaignContent(input);
  if (parsed.error !== null) return { error: parsed.error, done: null };
  try {
    await sendTestEmail(parsed.content, session.user);
  } catch (error) {
    console.error("Test email failed", error);
    return { error: "Туршилтын имэйл илгээж чадсангүй. Дахин оролдоно уу.", done: null };
  }
  return { error: null, done: `Туршилтын имэйл ${session.user.email} руу явлаа.` };
}

/** Saves the campaign for its audience and sends it to everyone in it. */
export async function sendCampaignAction(
  input: Record<string, unknown>,
): Promise<EmailActionState> {
  const session = await adminSession();
  if (!session) return notAdmin;
  if (!emailConfigured) return notConfigured;
  if (!isAudience(input.audience)) return { error: "Хүлээн авагчдаа сонгоно уу.", done: null };
  const parsed = parseCampaignContent(input);
  if (parsed.error !== null) return { error: parsed.error, done: null };

  const { sent, failed } = await createCampaign({
    content: parsed.content,
    audience: input.audience,
    sentById: session.user.id,
  });
  refresh();
  return failed > 0
    ? {
        error: `${sent} хүнд илгээж, ${failed} хүнд илгээж чадсангүй. Доорх түүхээс дахин илгээнэ үү.`,
        done: null,
      }
    : { error: null, done: `${sent} хүнд илгээлээ.` };
}

/** Sends a campaign again to the recipients it did not reach. */
export async function retryCampaignAction(campaignId: string): Promise<EmailActionState> {
  const session = await adminSession();
  if (!session) return notAdmin;
  if (!emailConfigured) return notConfigured;
  const { sent, failed } = await deliverCampaign(campaignId);
  refresh();
  return failed > 0
    ? { error: `${sent} илгээгдэж, ${failed} дахин амжилтгүй боллоо.`, done: null }
    : { error: null, done: `${sent} хүнд илгээлээ.` };
}
