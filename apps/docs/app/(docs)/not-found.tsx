import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-col items-start gap-3 px-4 py-16 [grid-area:main] md:px-8">
      <h1 className="text-2xl font-semibold">We can't find that page</h1>
      <p className="text-fd-muted-foreground">
        It may have moved. Search the docs, or pick a page from the menu.
      </p>
      <Link
        href="/"
        className="text-fd-primary font-medium underline underline-offset-4"
      >
        Go to the introduction
      </Link>
    </main>
  );
}
