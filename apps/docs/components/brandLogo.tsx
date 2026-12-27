/**
 * The locked V5 mark and wordmark, with the same geometry and colours as
 * `apps/web/src/components/common/brandLogo.tsx`. Read `brand/README.md`
 * before changing it.
 */
export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg
        viewBox="80 144 352 224"
        width={22}
        height={14}
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="80"
          y="144"
          width="272"
          height="88"
          rx="44"
          className="fill-[#94a3b8] dark:fill-[#cbd5e1]"
        />
        <rect
          x="160"
          y="280"
          width="272"
          height="88"
          rx="44"
          className="fill-[#2563eb] dark:fill-[#60a5fa]"
        />
      </svg>
      <span className="font-wordmark text-xl font-semibold leading-none tracking-[-0.01em]">
        <span className="text-[#2563eb]">Convo</span>Form
      </span>
    </span>
  );
}
