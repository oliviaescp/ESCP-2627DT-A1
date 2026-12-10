import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";

const dist = new URL("../dist/", import.meta.url);
const assets = (await readdir(new URL("assets/", dist))).sort();
const files = [
  "index.html",
  "manifest.webmanifest",
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  ...assets.map((asset) => `assets/${asset}`),
];
const hash = createHash("sha256");
for (const file of files) {
  hash.update(file);
  hash.update(await readFile(new URL(file, dist)));
}
const worker = await readFile(
  new URL("./offline-worker.js", import.meta.url),
  "utf8",
);
hash.update(worker);
const version = hash.digest("hex").slice(0, 16);
await writeFile(
  new URL("sw.js", dist),
  `const release = ${JSON.stringify(version)};\nconst files = ${JSON.stringify(files)};\n${worker}`,
);
