export default {
  entry: ["./index.ts"],
  format: ["esm"],
  outDir: "dist",
  sourcemap: true,
  clean: true,
  minify: true,
  treeshake: true,
  target: "esnext",
  outExtensions: () => ({ js: ".mjs", dts: ".d.ts" }),
  tsconfig: "./tsconfig.build.json",
  dts: true,
  deps: { onlyBundle: false },
};
