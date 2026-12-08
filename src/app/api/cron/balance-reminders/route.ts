import { type NextRequest, NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { sendBalanceReminders } from "@/lib/installment-emails";
import { sendAbandonedReminders, sendMissedPaidEmails } from "@/lib/order-emails";

/**
 * Daily at 10:00 Ulaanbaatar time (see vercel.json), the customer emails:
 * reminders to Premium buyers whose balance is due within a week (and again on
 * the last day), "payment confirmed" emails that failed to send, and one
 * "your seat is still free" reminder for checkouts left unpaid.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const balances = await sendBalanceReminders();
  console.log("Balance reminders", balances);
  const paid = await sendMissedPaidEmails();
  console.log("Missed payment emails", paid);
  const abandoned = await sendAbandonedReminders();
  console.log("Abandoned checkout reminders", abandoned);
  return NextResponse.json({ ...balances, paid, abandoned });
}
