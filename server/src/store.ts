import { randomBytes, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import path from "node:path";
import sharp from "sharp";
import { ProjectSchema, type ImageVersion, type Project, type ProjectSummary } from "./schema";
import { DATA_DIR, getStore, storageKind } from "./storage";

export { DATA_DIR, storageKind };

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Emits the project id whenever a project changes. The SSE route listens to this. */
export const events = new EventEmitter();
events.setMaxListeners(0);

const projects = new Map<string, Project>();

export function projectDir(id: string): string {
  return path.join(DATA_DIR, id);
}

export function filePath(project: Project, relative: string): string {
  return getStore().localPath(`${project.id}/${relative}`);
}

function projectKey(projectId: string, relative: string): string {
  return `${projectId}/${relative}`.replace(/\\/g, "/");
}

/** Work that was in flight when the server stopped cannot finish; put it back in a state the user can act on. */
function recoverInterrupted(project: Project): void {
  if (project.status === "parsing") {
    project.status = "error";
    project.error = "Reading the plan was interrupted. Retry to read it again.";
  }
  for (const ref of project.references) {
    if (ref.status === "generating") ref.status = ref.versions.length ? "ready" : "pending";
  }
  for (const group of [project.panels, project.renders]) {
    for (const image of Object.values(group)) {
      if (image.status === "generating" || image.status === "reviewing") {
        image.status = image.versions.length ? "ready" : "idle";
      }
    }
  }
}

async function loadProjectFromStore(projectId: string): Promise<Project | null> {
  const key = projectKey(projectId, "project.json");
  try {
    const raw = await getStore().read(key);
    const project = ProjectSchema.parse(JSON.parse(raw.toString("utf8")));
    recoverInterrupted(project);
    return project;
  } catch (err) {
    console.warn(`Skipping ${key}: ${(err as Error).message}`);
    return null;
  }
}

export async function loadAll(): Promise<void> {
  const store = getStore();
  const keys = await store.list();
  const ids = new Set<string>();
  for (const key of keys) {
    const match = /^([^/]+)\/project\.json$/.exec(key);
    if (match && match[1] !== "_cache") ids.add(match[1]);
  }
  // Also pick up any local-only project folders (before first cloud sync).
  try {
    const { readdir } = await import("node:fs/promises");
    for (const entry of await readdir(DATA_DIR, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== "_cache") ids.add(entry.name);
    }
  } catch {
    // data dir may not exist yet
  }

  for (const id of ids) {
    const project = await loadProjectFromStore(id);
    if (project) projects.set(project.id, project);
  }
}

/** Prefer a final render, then a storyboard panel, then a character/location sheet. */
export function projectThumb(project: Project): string | null {
  const plan = project.plan;
  if (plan) {
    for (const scene of plan.scenes) {
      for (const shot of scene.shots) {
        const render = currentVersion(project.renders[shot.id]);
        if (render?.thumb) return render.thumb;
      }
    }
    for (const scene of plan.scenes) {
      for (const shot of scene.shots) {
        const panel = currentVersion(project.panels[shot.id]);
        if (panel?.thumb) return panel.thumb;
      }
    }
  }
  const character = project.references.find((r) => r.kind === "character" && currentVersion(r));
  const anyRef = character ?? project.references.find((r) => currentVersion(r));
  if (anyRef) {
    const front = anyRef.kind === "character" ? anyRef.views?.find((v) => v.angle === 0) ?? anyRef.views?.[0] : null;
    if (front?.thumb) return front.thumb;
    const version = currentVersion(anyRef);
    if (version?.thumb) return version.thumb;
  }
  return null;
}

export function listProjects(): ProjectSummary[] {
  return [...projects.values()]
    .map((p) => ({
      id: p.id,
      createdAt: p.createdAt,
      pdfName: p.pdfName,
      title: p.plan?.title ?? null,
      status: p.status,
      gates: p.gates,
      estimatedUsd: p.usage?.estimatedUsd ?? 0,
      totalTokens: p.usage?.totalTokens ?? 0,
      thumb: projectThumb(p),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getProject(id: string): Project {
  const project = projects.get(id);
  if (!project) throw new HttpError(404, "Project not found");
  return project;
}

export async function createProject(pdfName: string, pdf: Buffer): Promise<Project> {
  const project: Project = {
    id: randomUUID().slice(0, 8),
    createdAt: new Date().toISOString(),
    pdfName,
    status: "parsing",
    statusDetail: "Reading the plan",
    error: null,
    plan: null,
    planWarnings: [],
    styleLine: "",
    references: [],
    panels: {},
    renders: {},
    gates: { references: false, boards: false, shots: false },
    usage: {
      estimatedUsd: 0,
      savedUsd: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      cachedInputTokens: 0,
      imageCalls: 0,
      visionCalls: 0,
      cacheHits: 0,
      byStep: {},
      events: [],
    },
  };
  await getStore().write(projectKey(project.id, "plan.pdf"), pdf, "application/pdf");
  projects.set(project.id, project);
  save(project);
  return project;
}

export async function deleteProject(id: string): Promise<void> {
  getProject(id);
  projects.delete(id);
  await getStore().removePrefix(id);
}

export async function readPlanPdf(project: Project): Promise<Buffer> {
  return getStore().read(projectKey(project.id, "plan.pdf"));
}

/* ------------------------------- persistence ------------------------------ */

const dirty = new Set<string>();
const writing = new Set<string>();

async function persist(id: string): Promise<void> {
  if (writing.has(id)) return;
  writing.add(id);
  try {
    while (dirty.has(id)) {
      dirty.delete(id);
      const project = projects.get(id);
      if (!project) break;
      const body = Buffer.from(JSON.stringify(project, null, 2), "utf8");
      await getStore().write(projectKey(id, "project.json"), body, "application/json");
    }
  } catch (err) {
    console.error(`Could not save project ${id}:`, err);
  } finally {
    writing.delete(id);
    if (dirty.has(id)) void persist(id);
  }
}

/** Tell listeners the project changed and write it through the blob store. Writes are coalesced. */
export function save(project: Project): void {
  events.emit(project.id);
  dirty.add(project.id);
  void persist(project.id);
}

/* --------------------------------- images --------------------------------- */

export async function saveImage(
  project: Project,
  folder: string,
  name: string,
  data: Buffer,
  ext: "png" | "jpg",
): Promise<Pick<ImageVersion, "file" | "thumb">> {
  const stamp = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
  const safe = name.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const file = `${folder}/${safe}-${stamp}.${ext}`;
  const thumb = `${folder}/thumbs/${safe}-${stamp}.webp`;
  const store = getStore();
  await store.write(projectKey(project.id, file), data, ext === "png" ? "image/png" : "image/jpeg");
  const thumbBuf = await sharp(data)
    .resize({ width: 720, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  await store.write(projectKey(project.id, thumb), thumbBuf, "image/webp");
  return { file, thumb };
}

export async function readImage(project: Project, relative: string): Promise<Buffer> {
  return getStore().read(projectKey(project.id, relative));
}

/** Ensure a project-relative file is present in the local working cache (for zip / static). */
export async function ensureLocalFile(project: Project, relative: string): Promise<string> {
  await readImage(project, relative);
  return filePath(project, relative);
}

export function currentVersion(item: { versions: ImageVersion[]; current: number }): ImageVersion | null {
  return item.versions[item.current] ?? null;
}
