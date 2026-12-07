"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

/** Shown on /account until the user confirms their email; resends the link. */
export function VerifyEmailNotice({ email, linkFailed }: { email: string; linkFailed: boolean }) {
  const [state, setState] = useState<"idle" | "pending" | "sent" | "error">("idle");

  async function resend() {
    setState("pending");
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/account" });
    setState(error ? "error" : "sent");
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F5C2B3] bg-[#FFF4F0] px-6 py-5"
    >
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
        <b className="text-mg-navy">
          {linkFailed ? "Баталгаажуулах холбоос хүчингүй байна" : "Имэйлээ баталгаажуулна уу"}
        </b>
        <span className="text-mg-body text-sm">
          {state === "sent"
            ? `${email} руу шинэ холбоос илгээлээ. Spam хавтсыг ч шалгаарай.`
            : state === "error"
              ? "Илгээж чадсангүй. Хэдэн минутын дараа дахин оролдоно уу."
              : `Захиалгын баталгаа, төлбөрийн сануулга ${email} руу ирнэ. Имэйлд ирсэн холбоосыг дарна уу.`}
        </span>
      </div>
      <button
        type="button"
        onClick={resend}
        disabled={state === "pending" || state === "sent"}
        className="min-h-11 cursor-pointer rounded-md border border-mg-line bg-white px-4 font-semibold text-mg-navy hover:border-mg-blue disabled:cursor-not-allowed disabled:opacity-60"
      >
        {state === "pending" ? "Илгээж байна…" : "Холбоос дахин илгээх"}
      </button>
    </div>
  );
}
