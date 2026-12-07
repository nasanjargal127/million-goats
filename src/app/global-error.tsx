"use client";

import "./globals.css";
import { useEffect } from "react";
import { StatusPage, statusButton } from "@/components/status-page";

// Replaces the root layout when it fails itself, so it brings its own html/body.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="mn">
      <body className="flex min-h-full flex-col antialiased">
        <StatusPage
          code="Алдаа"
          title="Алдаа гарлаа"
          text="Уучлаарай, сайтыг ачаалж чадсангүй. Хэдэн секундын дараа дахин оролдоно уу."
        >
          <button type="button" onClick={() => retry()} className={statusButton}>
            Дахин оролдох
          </button>
        </StatusPage>
      </body>
    </html>
  );
}
