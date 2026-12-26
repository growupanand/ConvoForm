import { assertDevelopmentOnly } from "@/lib/developmentOnly";
import { TRPCReactProvider } from "@/trpc/react";

export default function Layout({ children }: { children: React.ReactNode }) {
  assertDevelopmentOnly();

  return <TRPCReactProvider>{children}</TRPCReactProvider>;
}
