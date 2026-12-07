import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "@/components/password-reset-forms";

export const metadata: Metadata = {
  title: "Шинэ нууц үг",
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Шинэ нууц үг" subtitle="Бүртгэлдээ шинэ нууц үг тохируулна уу.">
      <ResetPasswordForm />
    </AuthShell>
  );
}
