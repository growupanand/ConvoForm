import type { Metadata } from "next";

import { AuthForm } from "../_components/authForm";

export const metadata: Metadata = {
  title: "Create account",
};

export default function Page() {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );

  return <AuthForm mode="sign-up" googleEnabled={googleEnabled} />;
}
