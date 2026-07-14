import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(projectRoot, "src");
const outputDir = path.join(projectRoot, "dist");
const packageJson = JSON.parse(await readFile(path.join(projectRoot, "package.json"), "utf8"));

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
await cp(sourceDir, outputDir, { recursive: true });
await writeFile(
  path.join(outputDir, "build-meta.json"),
  `${JSON.stringify({ name: packageJson.name, version: packageJson.version, mode: "static-mock-ready" }, null, 2)}\n`,
  "utf8",
);

console.log(`Build complete: ${path.relative(projectRoot, outputDir)}`);
