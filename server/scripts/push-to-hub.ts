/**
 * Upload local data/ project files to the Hugging Face dataset configured in env.
 *
 * Usage (from repo root):
 *   HF_TOKEN=… HF_DATASET_REPO=Sakthivel434/shot-storage npm run storage:push -w server
 */
import { uploadFiles } from "@huggingface/hub";
import fs from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.resolve(import.meta.dirname, "../../data");
const token = process.env.HF_TOKEN?.trim();
const repoId = process.env.HF_DATASET_REPO?.trim();

if (!token || !repoId) {
  console.error("Set HF_TOKEN and HF_DATASET_REPO before running storage:push.");
  process.exit(1);
}

async function collectFiles(dir: string, root: string, out: { path: string; abs: string }[]): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name === "_cache" || entry.name.startsWith(".")) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectFiles(abs, root, out);
    else if (entry.isFile()) {
      out.push({ abs, path: path.relative(root, abs).split(path.sep).join("/") });
    }
  }
}

const files: { path: string; abs: string }[] = [];
await collectFiles(DATA_DIR, DATA_DIR, files);
console.log(`Uploading ${files.length} files to dataset ${repoId}…`);

const BATCH = 40;
for (let i = 0; i < files.length; i += BATCH) {
  const slice = files.slice(i, i + BATCH);
  await uploadFiles({
    repo: { type: "dataset", name: repoId },
    accessToken: token,
    files: await Promise.all(
      slice.map(async (f) => ({
        path: f.path,
        content: new Blob([new Uint8Array(await fs.readFile(f.abs))]),
      })),
    ),
  });
  console.log(`  ${Math.min(i + BATCH, files.length)} / ${files.length}`);
}

console.log("Done.");
