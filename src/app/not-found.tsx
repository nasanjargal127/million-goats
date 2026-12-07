import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage, statusButton, statusButtonSecondary } from "@/components/status-page";

export const metadata: Metadata = {
  title: "Хуудас олдсонгүй",
};

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Хуудас олдсонгүй"
      text="Таны хайсан хуудас байхгүй, эсвэл өөр хаяг руу шилжсэн байна."
    >
      <Link href="/" className={statusButton}>
        Нүүр хуудас
      </Link>
      <Link href="/lab" className={statusButtonSecondary}>
        Trading Lab
      </Link>
    </StatusPage>
  );
}
