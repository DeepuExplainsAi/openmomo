/**
 * Minimal ESM resolve hook so the Node test runner can execute the TypeScript
 * sources directly (type stripping):
 *   - maps `@/x`          → <root>/src/x
 *   - maps extensionless → x.ts / x.tsx / x/index.ts
 */
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");

function trySuffixes(basePath, context, nextResolve) {
  for (const suffix of [".ts", ".tsx", "/index.ts"]) {
    const candidate = basePath + suffix;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return nextResolve(pathToFileURL(candidate).href, context);
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let spec = specifier;
  if (spec.startsWith("@/")) {
    spec = pathToFileURL(path.join(src, spec.slice(2))).href;
  }
  try {
    return await nextResolve(spec, context);
  } catch (err) {
    // Extensionless TypeScript import — try .ts / .tsx / index.ts candidates.
    const bases = [];
    if (typeof spec === "string" && spec.startsWith("file:")) {
      bases.push(fileURLToPath(spec));
    } else if (context.parentURL && (spec.startsWith("./") || spec.startsWith("../"))) {
      bases.push(path.resolve(path.dirname(fileURLToPath(context.parentURL)), spec));
    }
    for (const base of bases) {
      const hit = await trySuffixes(base, context, nextResolve);
      if (hit) return hit;
    }
    throw err;
  }
}
