import type { Metadata } from "next";

import { AuthForm } from "../_components/authForm";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function Page() {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );

  return <AuthForm mode="sign-in" googleEnabled={googleEnabled} />;
}
