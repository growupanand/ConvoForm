import { docsLlms } from "@/lib/source";

export const revalidate = false;
export const dynamicParams = false;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  return (
    (await docsLlms.serve(`/${path.join("/")}`)) ??
    new Response(null, { status: 404 })
  );
}

export async function generateStaticParams() {
  const files = await docsLlms.files();

  // llms.txt and llms-full.txt have their own routes.
  return files
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({ path: decodeURI(file).slice(1).split("/") }));
}
