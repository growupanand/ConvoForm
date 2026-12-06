"use client";

import { PosthogUserInit } from "./posthogUserInit";

export function AuthProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PosthogUserInit />
      {children}
    </>
  );
}
