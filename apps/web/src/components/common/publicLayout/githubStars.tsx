import { getGitHubStars } from "@/lib/github";

export async function GithubStars() {
  const stars = await getGitHubStars();
  // GitHub could not be reached, so show the icon on its own.
  if (!stars) return null;

  return (
    <span className="tabular-nums" title="GitHub stars">
      {stars} <span className="sr-only">stars</span>
    </span>
  );
}
