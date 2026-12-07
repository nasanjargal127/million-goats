import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusPage, statusButton, statusButtonSecondary } from "@/components/status-page";
import { verifyUnsubscribe } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { setMarketingEmailsAction } from "./actions";

export const metadata: Metadata = {
  title: "Имэйл мэдээлэл",
  robots: { index: false },
};

/** "bat@example.com" → "b***@example.com", so a forwarded link shows little. */
function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}***@${domain}`;
}

async function UnsubscribeView({
  searchParams,
}: {
  searchParams: PageProps<"/unsubscribe">["searchParams"];
}) {
  const query = await searchParams;
  const userId = typeof query.u === "string" ? query.u : "";
  const token = typeof query.t === "string" ? query.t : "";
  const user = verifyUnsubscribe(userId, token)
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, marketingEmails: true },
      })
    : null;

  if (!user) {
    return (
      <StatusPage
        code="Имэйл мэдээлэл"
        title="Холбоос буруу байна"
        text="Имэйлийн доорх холбоосыг бүтнээр нь нээнэ үү. Асуудал гарвал бидэнтэй холбогдоорой."
      >
        <Link href="/" className={statusButton}>
          Нүүр хуудас
        </Link>
      </StatusPage>
    );
  }

  const toggle = setMarketingEmailsAction.bind(null, userId, token, !user.marketingEmails);
  return user.marketingEmails ? (
    <StatusPage
      code="Имэйл мэдээлэл"
      title="Мэдээлэл авахаа болих уу?"
      text={`${maskEmail(user.email)} хаягт Million Goats-ийн мэдээ, урилга ирэхээ болино. Төлбөрийн баримт, нууц үг сэргээх зэрэг бүртгэлийн имэйл ирсээр байна.`}
    >
      <form action={toggle}>
        <button type="submit" className={statusButton}>
          Тийм, болих
        </button>
      </form>
      <Link href="/" className={statusButtonSecondary}>
        Үгүй, үлдэх
      </Link>
    </StatusPage>
  ) : (
    <StatusPage
      code="Имэйл мэдээлэл"
      title="Мэдээлэл авахаа больсон"
      text={`${maskEmail(user.email)} хаягт мэдээ, урилга дахин ирэхгүй. Санаагаа өөрчилбөл доорх товчоор буцааж бүртгүүлнэ.`}
    >
      <Link href="/" className={statusButton}>
        Нүүр хуудас
      </Link>
      <form action={toggle}>
        <button type="submit" className={statusButtonSecondary}>
          Дахин мэдээлэл авах
        </button>
      </form>
    </StatusPage>
  );
}

export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <Suspense fallback={<main className="min-h-dvh flex-1 bg-mg-navy" />}>
      <UnsubscribeView searchParams={searchParams} />
    </Suspense>
  );
}
