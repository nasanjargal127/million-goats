"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StatusPage, statusButton, statusButtonSecondary } from "@/components/status-page";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <StatusPage
      code={digest ? `Алдаа · ${digest}` : "Алдаа"}
      title="Алдаа гарлаа"
      text="Уучлаарай, хуудсыг ачаалж чадсангүй. Дахин оролдоно уу. Асуудал давтагдвал бидэнтэй холбогдоно уу."
    >
      <button type="button" onClick={() => retry()} className={statusButton}>
        Дахин оролдох
      </button>
      <Link href="/" className={statusButtonSecondary}>
        Нүүр хуудас
      </Link>
    </StatusPage>
  );
}
