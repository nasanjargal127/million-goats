import "server-only";
import { emailConfigured, escapeHtml, sendEmail } from "./email";
import { site } from "./site";

// Emails Better Auth asks us to send: the password reset link and the
// email verification link. Both links carry a one-time token and expire.

type AuthEmail = {
  to: { name: string; email: string };
  url: string;
  token: string;
};

function letter({
  name,
  lead,
  action,
  url,
  note,
}: {
  name: string;
  lead: string;
  action: string;
  url: string;
  note: string;
}) {
  const greeting = name ? `Сайн байна уу, ${name}!` : "Сайн байна уу!";
  const text = [greeting, "", lead, "", `${action}: ${url}`, "", note, "", site.name].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#010D26">
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(lead)}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#0068FF;color:#FFFFFF;font-weight:bold;padding:12px 24px;border-radius:10px;text-decoration:none">${escapeHtml(action)}</a></p>
<p style="color:#4A5670">${escapeHtml(note)}</p>
<p style="color:#4A5670">${escapeHtml(site.name)}</p>
</div>`;
  return { html, text };
}

/**
 * Sends one auth email. Without a WeSend key (local, preview) the link is
 * logged instead, so the flow can still be tried by hand.
 */
async function deliver(
  kind: string,
  input: AuthEmail,
  subject: string,
  body: ReturnType<typeof letter>,
) {
  if (!emailConfigured) {
    console.warn(
      `WESEND_API_KEY is not set: ${kind} email for ${input.to.email} not sent. Link: ${input.url}`,
    );
    return;
  }
  await sendEmail({
    to: input.to.email,
    subject,
    ...body,
    idempotencyKey: `${kind}-${input.token}`,
  });
}

export function sendResetPasswordEmail(input: AuthEmail) {
  return deliver(
    "reset-password",
    input,
    "Нууц үгээ шинэчлэх",
    letter({
      name: input.to.name,
      lead: "Таны Million Goats бүртгэлийн нууц үгийг шинэчлэх хүсэлт ирлээ.",
      action: "Шинэ нууц үг тохируулах",
      url: input.url,
      note: "Холбоос 1 цагийн дотор хүчинтэй. Та энэ хүсэлтийг илгээгээгүй бол энэ имэйлийг үл тоомсорлоно уу — нууц үг өөрчлөгдөхгүй.",
    }),
  );
}

export function sendVerificationEmail(input: AuthEmail) {
  return deliver(
    "verify-email",
    input,
    "Имэйл хаягаа баталгаажуулна уу",
    letter({
      name: input.to.name,
      lead: "Million Goats-д бүртгүүлсэнд баярлалаа. Захиалгын баталгаа, төлбөрийн сануулга энэ хаяг руу ирэх тул имэйлээ баталгаажуулна уу.",
      action: "Имэйл баталгаажуулах",
      url: input.url,
      note: "Холбоос 24 цагийн дотор хүчинтэй. Та бүртгүүлээгүй бол энэ имэйлийг үл тоомсорлоно уу.",
    }),
  );
}
