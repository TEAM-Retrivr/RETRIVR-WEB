import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const discover = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? discover(join(dir, entry.name))
      : /\.test\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );
const files = [
  ...discover("src/features/guest"),
  "src/lib/analyticsPrivacy.test.ts",
];
if (!files.length) throw Error("No renewal tests found");
const temp = mkdtempSync(join(tmpdir(), "retrivr-renewal-"));
const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(`Command failed: ${command} (${result.status})`);
};
try {
  for (const [name, env] of [
    ["default", { VITE_GA_ID: "G-TEST-ONLY" }],
    [
      "loopback mock",
      {
        VITE_GA_ID: "G-TEST-ONLY",
        VITE_RENEWAL_LOCKER_MOCK_API: "true",
        VITE_API_BASE_URL: "http://127.0.0.1:5192",
      },
    ],
  ]) {
    console.log(`Renewal checks: ${name}`);
    run(resolve("node_modules/.bin/esbuild"), [
      ...files,
      "--bundle",
      "--platform=node",
      "--format=cjs",
      "--jsx=automatic",
      "--loader:.svg=dataurl",
      "--outbase=src",
      "--out-extension:.js=.cjs",
      `--outdir=${temp}`,
      `--define:import.meta.env=${JSON.stringify(env)}`,
    ]);
    run(process.execPath, [
      "--test",
      ...files.map((file) =>
        join(temp, relative("src", file).replace(/\.tsx?$/, ".cjs")),
      ),
    ]);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
