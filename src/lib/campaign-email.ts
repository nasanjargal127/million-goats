// The admin email layout (from email-templates/newsletter.html), filled from
// what an admin writes on /admin/email. Pure, so the form can show a live
// preview with exactly the HTML that will be sent.

import { socialLinks } from "./content";
import { site } from "./site";

export type CampaignContent = {
  subject: string;
  eyebrow: string | null;
  heading: string;
  /** Plain text: a blank line starts a new paragraph, a newline breaks the line. */
  body: string;
  buttonText: string | null;
  buttonUrl: string | null;
};

export const CAMPAIGN_LIMITS = {
  subject: 200,
  eyebrow: 40,
  heading: 120,
  body: 5000,
  buttonText: 40,
  buttonUrl: 500,
} as const;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function paragraphs(body: string) {
  return body
    .replaceAll("\r\n", "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** A site path ("/lab") becomes a full link; full links must be https. */
function resolveButtonUrl(url: string) {
  const value = url.trim();
  if (value.startsWith("/") && !value.startsWith("//")) return `${site.url}${value}`;
  return /^https:\/\/[^\s]+$/.test(value) ? value : null;
}

export function renderCampaignEmail(
  content: CampaignContent,
  to: { name: string; unsubscribeUrl: string },
) {
  const greeting = to.name ? `Сайн байна уу, ${to.name}!` : "Сайн байна уу!";
  const paras = paragraphs(content.body);
  const button =
    content.buttonText && content.buttonUrl ? resolveButtonUrl(content.buttonUrl) : null;
  const preheader = (paras[0] ?? content.heading).slice(0, 140);

  const text = [
    greeting,
    "",
    content.heading,
    "",
    ...paras.flatMap((p) => [p, ""]),
    ...(button ? [`${content.buttonText}: ${button}`, ""] : []),
    site.name,
    site.contact.web,
    "",
    `Мэдээлэл авахаа болих: ${to.unsubscribeUrl}`,
  ].join("\n");

  const font = "font-family:Arial,Helvetica,sans-serif;";
  const paragraphHtml = [greeting, ...paras]
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#3A4660;">${escapeHtml(p).replaceAll("\n", "<br>")}</p>`,
    )
    .join("\n");
  const social = socialLinks
    .flatMap((s) =>
      s.href
        ? [
            `<a href="${escapeHtml(s.href)}" style="color:#0057D9;font-weight:bold;text-decoration:none;">${escapeHtml(s.label)}</a>`,
          ]
        : [],
    )
    .join('<span style="color:#A9B4C8;">&nbsp;·&nbsp;</span>');

  const html = `<!doctype html>
<html lang="mn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F2F5FA;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F2F5FA;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F5FA;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="background:#010D26;border-radius:16px 16px 0 0;padding:28px 32px;">
<a href="${escapeHtml(site.contact.webUrl)}" style="text-decoration:none;"><img src="${escapeHtml(site.contact.webUrl)}${site.logos.horizontalOnDark}" width="170" alt="${escapeHtml(site.name)}" style="display:block;border:0;width:170px;height:auto;"></a>
</td></tr>
<tr><td style="font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td height="6" style="background:#0068FF;width:25%;"></td><td height="6" style="background:#55A2FF;width:25%;"></td><td height="6" style="background:#0068FF;width:25%;"></td><td height="6" style="background:#FF3600;width:25%;"></td>
</tr></table></td></tr>
<tr><td style="background:#FFFFFF;padding:36px 32px ${button ? "12px" : "24px"};${font}color:#010D26;${button ? "" : "border-radius:0 0 16px 16px;"}">
${content.eyebrow ? `<p style="margin:0 0 10px;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#FF3600;">${escapeHtml(content.eyebrow)}</p>` : ""}
<h1 style="margin:0 0 20px;font-size:28px;line-height:1.2;font-weight:900;text-transform:uppercase;color:#010D26;">${escapeHtml(content.heading)}</h1>
${paragraphHtml}
</td></tr>
${
  button
    ? `<tr><td style="background:#FFFFFF;padding:12px 32px 36px;border-radius:0 0 16px 16px;${font}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#FF3600;border-radius:12px;">
<a href="${escapeHtml(button)}" style="display:inline-block;padding:16px 32px;${font}font-size:16px;font-weight:bold;color:#010D26;text-decoration:none;border-radius:12px;">${escapeHtml(content.buttonText ?? "")} →</a>
</td></tr></table>
</td></tr>`
    : ""
}
<tr><td style="padding:28px 32px 8px;${font}text-align:center;">
<p style="margin:0 0 14px;font-size:14px;">${social}</p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#4A5670;">
<a href="${escapeHtml(site.contact.webUrl)}" style="color:#4A5670;text-decoration:none;">${escapeHtml(site.contact.web)}</a>
&nbsp;·&nbsp; <a href="${escapeHtml(site.contact.phoneHref)}" style="color:#4A5670;text-decoration:none;">${escapeHtml(site.contact.phone)}</a>
</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#4A5670;">
Та Million Goats-д бүртгэлтэй тул энэ имэйлийг авч байна.
<a href="${escapeHtml(to.unsubscribeUrl)}" style="color:#4A5670;text-decoration:underline;">Мэдээлэл авахаа болих</a>
</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: content.subject, html, text };
}

const optional = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : "";
  return text ? text : null;
};

/** Checks what the admin form sent; an error in Mongolian, or the content. */
export function parseCampaignContent(
  input: Record<string, unknown>,
): { content: CampaignContent; error: null } | { content: null; error: string } {
  const fail = (error: string) => ({ content: null, error });
  const content: CampaignContent = {
    subject: optional(input.subject) ?? "",
    eyebrow: optional(input.eyebrow),
    heading: optional(input.heading) ?? "",
    body: typeof input.body === "string" ? input.body.trim() : "",
    buttonText: optional(input.buttonText),
    buttonUrl: optional(input.buttonUrl),
  };
  if (!content.subject) return fail("Имэйлийн гарчгийг бичнэ үү.");
  if (!content.heading) return fail("Том гарчгийг бичнэ үү.");
  if (!content.body) return fail("Үндсэн текстийг бичнэ үү.");
  for (const key of Object.keys(CAMPAIGN_LIMITS) as (keyof typeof CAMPAIGN_LIMITS)[]) {
    if ((content[key]?.length ?? 0) > CAMPAIGN_LIMITS[key]) {
      return fail(`Хэт урт байна: ${CAMPAIGN_LIMITS[key]} тэмдэгтээс ихгүй байх ёстой.`);
    }
  }
  if (/[\r\n]/.test(content.subject)) return fail("Имэйлийн гарчиг нэг мөр байх ёстой.");
  if (Boolean(content.buttonText) !== Boolean(content.buttonUrl)) {
    return fail(
      "Товчны текст болон холбоосыг хоёуланг нь бичнэ үү, эсвэл хоёуланг нь хоосон үлдээнэ үү.",
    );
  }
  if (content.buttonUrl && !resolveButtonUrl(content.buttonUrl)) {
    return fail("Товчны холбоос /lab шиг сайтын зам эсвэл https:// -ээр эхэлсэн хаяг байх ёстой.");
  }
  return { content, error: null };
}
