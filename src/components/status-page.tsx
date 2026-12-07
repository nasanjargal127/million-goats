import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { site } from "@/lib/site";
import { BrandDot } from "./brand";
import { HeroBackdrop } from "./home/hero-backdrop";

/** Full-screen brand page for 404 and errors: a code, a title, a line and actions. */
export function StatusPage({
  code,
  title,
  text,
  children,
}: {
  code: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <main className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-mg-navy px-4 py-10 text-white sm:px-[clamp(16px,4vw,64px)]">
      <HeroBackdrop />
      {/* Darkens the render's light beams behind the text. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-mg-navy via-mg-navy/80 to-mg-navy/20"
      />
      <Link href="/" aria-label={`${site.name} нүүр`} className="relative mx-auto w-full max-w-5xl">
        <Image
          src={site.logos.horizontalOnDark}
          alt={site.name}
          width={1200}
          height={332}
          className="h-8 w-auto lg:h-9"
        />
      </Link>
      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 py-16">
        <p className="m-0 font-bold text-mg-sky text-sm uppercase tracking-[0.14em]">{code}</p>
        <h1 className="m-0 max-w-3xl font-bold text-[clamp(36px,6vw,72px)] uppercase leading-[0.95] tracking-[-0.02em] [text-shadow:0_8px_40px_rgba(1,13,38,0.55)]">
          {title}
          <BrandDot />
        </h1>
        <p className="m-0 max-w-xl text-lg text-mg-on-dark">{text}</p>
        <div className="flex flex-wrap gap-3">{children}</div>
      </div>
    </main>
  );
}

export const statusButton =
  "inline-flex min-h-12 cursor-pointer items-center rounded-md border-0 bg-mg-blue px-6 font-semibold text-base text-white no-underline transition hover:brightness-110";

export const statusButtonSecondary =
  "inline-flex min-h-12 cursor-pointer items-center rounded-md border border-white/30 bg-transparent px-6 font-semibold text-base text-white no-underline transition hover:border-white";
