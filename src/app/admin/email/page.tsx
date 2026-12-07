import type { Metadata } from "next";
import { Suspense } from "react";
import { CampaignForm, RetryCampaignButton } from "@/components/admin-email";
import { AdminNav } from "@/components/admin-nav";
import { BrandDot } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import type { CampaignAudience } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/admin";
import { AUDIENCES, audienceCounts, recentCampaigns } from "@/lib/campaigns";
import { emailConfigured } from "@/lib/email";
import { formatEventDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Админ · Имэйл",
  robots: { index: false },
};

async function EmailView() {
  const session = await requireAdmin("/admin/email");
  const [counts, campaigns] = await Promise.all([audienceCounts(), recentCampaigns()]);
  const audiences = (Object.keys(AUDIENCES) as CampaignAudience[]).map((id) => ({
    id,
    label: AUDIENCES[id].label,
    hint: AUDIENCES[id].hint,
    count: counts[id],
  }));

  return (
    <div className="flex flex-col gap-8">
      <AdminNav current="email" />
      <div className="flex flex-col gap-2">
        <h1 className="m-0 font-bold text-[clamp(28px,3.5vw,40px)] uppercase tracking-[-0.01em]">
          Имэйл илгээх
          <BrandDot />
        </h1>
        <p className="m-0 max-w-3xl text-mg-body">
          Мэдээ, урилгыг хэрэглэгчдэд илгээнэ. Мэдээлэл авахаа больсон хүмүүст очихгүй; имэйл бүрийн
          доор бүртгэлээс гарах холбоос автоматаар орно. Нэг имэйл 10₮.
        </p>
      </div>

      <CampaignForm
        audiences={audiences}
        adminName={session.user.name}
        adminEmail={session.user.email}
        canSend={emailConfigured}
      />

      <section className="flex flex-col gap-4">
        <h2 className="m-0 font-bold text-[26px] uppercase tracking-[-0.01em]">
          Илгээсэн түүх
          <BrandDot />
        </h2>
        {campaigns.length === 0 ? (
          <p className="m-0 rounded-[20px] border border-mg-line bg-white p-6 text-mg-body">
            Одоогоор илгээсэн имэйл алга.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[20px] border border-mg-line bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-mg-surface text-mg-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Огноо</th>
                  <th className="px-4 py-3 font-semibold">Гарчиг</th>
                  <th className="px-4 py-3 font-semibold">Хэнд</th>
                  <th className="px-4 py-3 font-semibold">Илгээсэн</th>
                  <th className="px-4 py-3 font-semibold">Үр дүн</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const left = c.failed + c.pending;
                  return (
                    <tr key={c.id} className="border-mg-line border-t align-top">
                      <td className="whitespace-nowrap px-4 py-3">
                        {formatEventDate(c.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-mg-navy">{c.subject}</td>
                      <td className="px-4 py-3">{AUDIENCES[c.audience].label}</td>
                      <td className="px-4 py-3">{c.sentBy?.name || c.sentBy?.email || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          <span>
                            <b className="text-mg-mint-text">{c.sent} илгээгдсэн</b>
                            {c.failed > 0 && (
                              <span className="text-[#B32600]"> · {c.failed} амжилтгүй</span>
                            )}
                            {c.pending > 0 && <span> · {c.pending} хүлээгдэж буй</span>}
                            {c.skipped > 0 && (
                              <span className="text-mg-muted">
                                {" "}
                                · {c.skipped} бүртгэлээс гарсан
                              </span>
                            )}
                          </span>
                          {left > 0 && <RetryCampaignButton campaignId={c.id} count={left} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminEmailPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-mg-surface px-4 py-12 sm:px-[clamp(16px,4vw,64px)]">
        <div className="mx-auto max-w-7xl">
          <Suspense fallback={<div className="h-96 animate-pulse rounded-[20px] bg-white" />}>
            <EmailView />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
