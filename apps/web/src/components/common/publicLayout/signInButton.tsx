import Link from "next/link";

export function SignInButton() {
  return (
    <Link
      href="/auth/sign-in"
      prefetch={false}
      className="inline-flex min-h-10 items-center whitespace-nowrap rounded-full px-3 font-body text-[0.9375rem] font-medium text-marketing-ink transition-colors duration-150 hover:bg-marketing-mist"
    >
      Sign in
    </Link>
  );
}
