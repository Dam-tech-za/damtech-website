/**
 * Test-only module hooks so node:test can import app code that uses Next.js
 * conventions: the "@/" path alias, extensionless relative imports and plain
 * JSON imports. Registered by tests that need the real route data
 * (see lib/seo-guards.test.ts); production builds never load this file.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve as resolvePath } from "node:path";

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), "../..");
const EXTENSIONS = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"];

function findFile(base) {
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let base = null;
  if (specifier.startsWith("@/")) {
    base = join(ROOT, specifier.slice(2));
  } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    base = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (base) {
    const file = findFile(base);
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

const ASSET_EXTENSIONS = /\.(webp|png|jpe?g|gif|avif|svg|ico)$/i;

export async function load(url, context, nextLoad) {
  // Static image imports: Next.js gives { src, width, height }; tests only need src.
  if (url.startsWith("file:") && ASSET_EXTENSIONS.test(url)) {
    const file = fileURLToPath(url);
    const publicDir = join(ROOT, "public");
    const src = file.startsWith(publicDir) ? file.slice(publicDir.length).split("\\").join("/") : file;
    return {
      format: "module",
      source: `export default ${JSON.stringify({ src, width: 0, height: 0 })};`,
      shortCircuit: true,
    };
  }
  if (url.startsWith("file:") && url.endsWith(".json")) {
    const source = readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${source};`, shortCircuit: true };
  }
  return nextLoad(url, context);
}
