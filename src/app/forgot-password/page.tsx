import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/password-reset-forms";

export const metadata: Metadata = {
  title: "Нууц үг сэргээх",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Нууц үг сэргээх"
      subtitle="Бүртгэлтэй имэйлээ оруулбал нууц үг шинэчлэх холбоос илгээнэ."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
