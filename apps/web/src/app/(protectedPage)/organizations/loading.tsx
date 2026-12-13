import { PublicLayoutHeader } from "@/components/common/publicLayout/publicLayoutHeader";
import { Spinner } from "@/components/common/spinner";

export default function Loading() {
  return (
    <div className="min-h-screen flex flex-col ">
      <PublicLayoutHeader hideSignIn />
      <div className="flex grow items-center justify-center px-4 py-10">
        <Spinner size="lg" />
      </div>
    </div>
  );
}
