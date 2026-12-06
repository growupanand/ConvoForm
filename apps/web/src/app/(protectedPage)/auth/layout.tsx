import { PublicLayout } from "@/components/common/publicLayout/publicLayout";

type Props = {
  children: React.ReactNode;
};

export default function Layout({ children }: Readonly<Props>) {
  return (
    <PublicLayout>
      <main className="flex w-full items-center justify-center px-4 py-6 lg:min-h-[calc(100vh-6rem)]">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </PublicLayout>
  );
}
