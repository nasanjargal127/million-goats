"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { inputClass } from "./auth-form";

const buttonClass =
  "min-h-12 cursor-pointer rounded-md border-0 bg-mg-blue font-semibold text-base text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const backLink = (
  <p className="m-0 text-center text-mg-body text-sm">
    <Link href="/sign-in" className="font-semibold text-mg-link hover:text-mg-navy">
      Нэвтрэх хуудас руу буцах
    </Link>
  </p>
);

/** Asks for the email and sends the reset link. */
export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setPending(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? "Хэт олон удаа оролдлоо. Хэдэн минутын дараа дахин оролдоно уу."
          : "Алдаа гарлаа. Дахин оролдоно уу.",
      );
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-6">
        <div
          role="status"
          className="rounded-lg border border-mg-line bg-mg-surface p-5 text-mg-body"
        >
          <b className="text-mg-navy">{sentTo}</b> хаягаар бүртгэл байгаа бол нууц үг шинэчлэх
          холбоос илгээлээ. Имэйлээ (Spam хавтсыг ч) шалгана уу. Холбоос 1 цаг хүчинтэй.
        </div>
        {backLink}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="forgot-email" className="font-medium text-sm">
            Имэйл хаяг
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="name@example.com"
            className={inputClass}
          />
        </div>
        <p role="alert" className="m-0 text-[#B32600] text-sm empty:hidden">
          {error}
        </p>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Түр хүлээнэ үү…" : "Холбоос илгээх"}
        </button>
      </form>
      {backLink}
    </div>
  );
}

/** Sets the new password with the token from the emailed link. */
export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const linkError = params.get("error");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token || linkError) {
    return (
      <div className="flex flex-col gap-6">
        <div
          role="alert"
          className="rounded-lg border border-[#F5C2B3] bg-[#FFF4F0] p-5 text-mg-body"
        >
          Холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Шинэ холбоос авна уу.
        </div>
        <Link
          href="/forgot-password"
          className={`${buttonClass} inline-flex items-center justify-center no-underline`}
        >
          Шинэ холбоос авах
        </Link>
        {backLink}
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("password"));
    if (newPassword !== String(form.get("confirm"))) {
      setError("Нууц үгнүүд таарахгүй байна.");
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword, token: token ?? "" });
    if (error) {
      setPending(false);
      setError(
        error.code === "INVALID_TOKEN"
          ? "Холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Шинэ холбоос авна уу."
          : error.code === "PASSWORD_TOO_SHORT"
            ? "Нууц үг хэт богино байна."
            : "Алдаа гарлаа. Дахин оролдоно уу.",
      );
      return;
    }
    router.push("/sign-in?reset=1");
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="reset-password" className="font-medium text-sm">
            Шинэ нууц үг
          </label>
          <input
            id="reset-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="reset-password-hint"
            className={inputClass}
          />
          <span id="reset-password-hint" className="text-mg-muted text-xs">
            Хамгийн багадаа 8 тэмдэгт.
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="reset-confirm" className="font-medium text-sm">
            Шинэ нууц үгээ давтах
          </label>
          <input
            id="reset-confirm"
            name="confirm"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
        </div>
        <p role="alert" className="m-0 text-[#B32600] text-sm empty:hidden">
          {error}
        </p>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Түр хүлээнэ үү…" : "Нууц үг хадгалах"}
        </button>
      </form>
      {backLink}
    </div>
  );
}
