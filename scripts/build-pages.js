import { cp, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "public");
const target = join(root, "docs");

await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true, force: true });
await writeFile(join(target, ".nojekyll"), "");

console.log(`GitHub Pages static files built in ${target}`);
