import { ZipArchive } from "archiver";
import { Router, type Request } from "express";
import multer from "multer";
import path from "node:path";
import { config } from "./openai";
import { parseProject } from "./pipeline/parsePlan";
import { findReference, generateReferences, uploadArt } from "./pipeline/references";
import { generateRenders } from "./pipeline/render";
import { acceptImageReview, fixImage, reviewImage } from "./pipeline/review";
import { allShots, isBusy, requirePlan, shotImage, slug } from "./pipeline/shots";
import { generatePanels } from "./pipeline/storyboard";
import type { AppConfig, GateName, Project, ShotImageKind } from "./schema";
import {
  HttpError,
  createProject,
  currentVersion,
  deleteProject,
  events,
  ensureLocalFile,
  getProject,
  listProjects,
  save,
  storageKind,
} from "./store";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });

export const router = Router();

/** Long jobs run after the response is sent; progress reaches the client over SSE. */
function background(job: Promise<unknown>): void {
  job.catch((err) => console.error("Background job failed:", err));
}

function requireKey(): void {
  if (!config.hasKey) {
    throw new HttpError(400, "OPENAI_API_KEY is not set. Add it to .env at the repo root and restart the server.");
  }
}

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string") throw new HttpError(400, `Missing ${name}`);
  return value;
}

function kindOf(req: Request): ShotImageKind {
  const kind = param(req, "kind");
  if (kind !== "panels" && kind !== "renders") throw new HttpError(404, "Not found");
  return kind;
}

/** Each step is open only between the gate before it and the gate after it. */
function requireOpen(project: Project, step: "references" | ShotImageKind): void {
  if (step === "references") {
    if (project.gates.references) throw new HttpError(409, "References are approved. Reopen them to make changes.");
  } else if (step === "panels") {
    if (!project.gates.references) throw new HttpError(409, "Approve the references before storyboarding.");
    if (project.gates.boards) throw new HttpError(409, "Boards are approved. Reopen them to make changes.");
  } else {
    if (!project.gates.boards) throw new HttpError(409, "Approve the boards before rendering.");
    if (project.gates.shots) throw new HttpError(409, "Shots are approved. Reopen them to make changes.");
  }
}

function stringList(value: unknown): string[] | undefined {
  if (value == null) return undefined;
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new HttpError(400, "Expected a list of ids.");
  }
  return value as string[];
}

/* --------------------------------- basics --------------------------------- */

router.get("/config", (_req, res) => {
  const body: AppConfig = {
    hasKey: config.hasKey,
    imageModel: config.imageModel,
    visionModel: config.visionModel,
    panelSize: config.panelSize,
    renderSize: config.renderSize,
    sheetQuality: config.sheetQuality,
    panelQuality: config.panelQuality,
    renderQuality: config.renderQuality,
    pricingNote:
      "Estimated USD from reported token usage (and flat image fallbacks when usage is missing). Override PRICE_* env vars to match your account.",
    optimizations: config.optimizations,
    storage: storageKind(),
  };
  res.json(body);
});

router.get("/projects", (_req, res) => {
  res.json(listProjects());
});

router.post("/projects", upload.single("pdf"), async (req, res) => {
  requireKey();
  const file = req.file;
  if (!file) throw new HttpError(400, "Attach the Shot Planner PDF.");
  if (file.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new HttpError(400, "That file is not a PDF.");
  }
  const project = await createProject(Buffer.from(file.originalname, "latin1").toString("utf8"), file.buffer);
  background(parseProject(project));
  res.status(201).json(project);
});

router.get("/projects/:id", (req, res) => {
  res.json(getProject(param(req, "id")));
});

router.delete("/projects/:id", async (req, res) => {
  await deleteProject(param(req, "id"));
  res.status(204).end();
});

router.post("/projects/:id/parse", (req, res) => {
  requireKey();
  const project = getProject(param(req, "id"));
  if (project.status === "parsing") throw new HttpError(409, "The plan is already being read.");
  if (project.gates.references) {
    throw new HttpError(409, "Reopen the references gate before re-reading the plan.");
  }
  // Allow retry on error, or a guided re-read with creator notes while still on the input step.
  if (project.status !== "error" && project.status !== "ready") {
    throw new HttpError(409, "The plan cannot be re-read in this state.");
  }
  const note = typeof req.body?.note === "string" ? req.body.note : undefined;
  background(parseProject(project, note));
  res.status(202).json(project);
});

router.get("/projects/:id/events", (req, res) => {
  const project = getProject(param(req, "id"));
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 2000\n\n");
  const send = () => res.write("data: update\n\n");
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);
  events.on(project.id, send);
  req.on("close", () => {
    clearInterval(heartbeat);
    events.off(project.id, send);
  });
});

/* ------------------------------- references ------------------------------- */

router.post("/projects/:id/references/generate", (req, res) => {
  requireKey();
  const project = getProject(param(req, "id"));
  requirePlan(project);
  requireOpen(project, "references");
  const ids = stringList(req.body?.ids);
  ids?.forEach((id) => findReference(project, id));
  const note = typeof req.body?.note === "string" ? req.body.note : undefined;
  background(generateReferences(project, ids, note));
  res.status(202).json(project);
});

router.post("/projects/:id/references/:refId/upload", upload.single("image"), async (req, res) => {
  requireKey();
  const project = getProject(param(req, "id"));
  requireOpen(project, "references");
  if (!req.file) throw new HttpError(400, "Attach an image.");
  await uploadArt(project, param(req, "refId"), req.file.buffer);
  res.json(project);
});

/* ---------------------------------- gates --------------------------------- */

const GATE_ORDER: GateName[] = ["references", "boards", "shots"];

router.post("/projects/:id/gates/:gate", (req, res) => {
  const project = getProject(param(req, "id"));
  const plan = requirePlan(project);
  const gate = param(req, "gate") as GateName;
  if (!GATE_ORDER.includes(gate)) throw new HttpError(404, "Unknown gate");

  if (req.body?.approved === false) {
    // Reopening a step also reopens everything after it.
    for (const later of GATE_ORDER.slice(GATE_ORDER.indexOf(gate))) project.gates[later] = false;
  } else {
    const shotIds = allShots(plan).map((s) => s.shot.id);
    if (gate === "references") {
      const missing = project.references.filter((r) => r.status !== "ready" || !currentVersion(r));
      if (missing.length) {
        throw new HttpError(409, `These references are not ready: ${missing.map((r) => r.name).join(", ")}.`);
      }
    } else {
      const kind: ShotImageKind = gate === "boards" ? "panels" : "renders";
      const previous = gate === "boards" ? "references" : "boards";
      if (!project.gates[previous]) throw new HttpError(409, `Approve the ${previous} first.`);
      const missing = shotIds.filter((id) => {
        const image = project[kind][id];
        return !image || isBusy(image) || !currentVersion(image);
      });
      if (missing.length) throw new HttpError(409, `These shots are not ready: ${missing.join(", ")}.`);
    }
    project.gates[gate] = true;
  }
  save(project);
  res.json(project);
});

/* ---------------------------- panels and renders --------------------------- */

router.post("/projects/:id/:kind/generate", (req, res) => {
  requireKey();
  const kind = kindOf(req);
  const project = getProject(param(req, "id"));
  requirePlan(project);
  requireOpen(project, kind);
  const shotIds = stringList(req.body?.shotIds);
  shotIds?.forEach((id) => shotImage(project, kind, id));
  const note = typeof req.body?.note === "string" ? req.body.note : undefined;
  background(
    kind === "panels" ? generatePanels(project, shotIds, note) : generateRenders(project, shotIds, note),
  );
  res.status(202).json(project);
});

router.post("/projects/:id/:kind/:shotId/fix", (req, res) => {
  requireKey();
  const kind = kindOf(req);
  const project = getProject(param(req, "id"));
  requireOpen(project, kind);
  const shotId = param(req, "shotId");
  const image = shotImage(project, kind, shotId);
  const instruction = typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
  if (!instruction) throw new HttpError(400, "Say what to fix.");
  if (!currentVersion(image)) throw new HttpError(400, "There is no image to fix yet.");
  if (isBusy(image)) throw new HttpError(409, "This shot is busy. Try again in a moment.");
  background(fixImage(project, kind, shotId, instruction));
  res.status(202).json(project);
});

router.post("/projects/:id/:kind/:shotId/review", (req, res) => {
  requireKey();
  const kind = kindOf(req);
  const project = getProject(param(req, "id"));
  requireOpen(project, kind);
  const shotId = param(req, "shotId");
  const image = shotImage(project, kind, shotId);
  if (!currentVersion(image)) throw new HttpError(400, "There is no image to review yet.");
  if (isBusy(image)) throw new HttpError(409, "This shot is busy. Try again in a moment.");
  background(reviewImage(project, kind, shotId));
  res.status(202).json(project);
});

/** Clear a failing review without regenerating — creator accepts the current image. */
router.post("/projects/:id/:kind/:shotId/accept", (req, res) => {
  const kind = kindOf(req);
  const project = getProject(param(req, "id"));
  requireOpen(project, kind);
  acceptImageReview(project, kind, param(req, "shotId"), "Accepted by the creator without further changes.");
  res.json(project);
});

/** Switch a shot back to an earlier version (or forward again). Nothing is deleted. */
router.post("/projects/:id/:kind/:shotId/current", (req, res) => {
  const kind = kindOf(req);
  const project = getProject(param(req, "id"));
  requireOpen(project, kind);
  const image = shotImage(project, kind, param(req, "shotId"));
  const index = req.body?.index;
  if (!Number.isInteger(index) || index < 0 || index >= image.versions.length) {
    throw new HttpError(400, "No such version.");
  }
  if (isBusy(image)) throw new HttpError(409, "This shot is busy. Try again in a moment.");
  image.current = index;
  save(project);
  res.json(project);
});

/* --------------------------------- export --------------------------------- */

const KIND_FOLDER = { character: "characters", group: "groups", location: "locations" } as const;

router.get("/projects/:id/export.zip", async (req, res) => {
  const project = getProject(param(req, "id"));
  const plan = requirePlan(project);
  const root = slug(plan.title);

  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on("error", (err) => {
    console.error("Zip export failed:", err);
    res.destroy(err);
  });
  res.attachment(`${root}.zip`);
  archive.pipe(res);

  const references = [];
  for (const ref of project.references) {
    const version = currentVersion(ref);
    if (!version) continue;
    const file = `references/${KIND_FOLDER[ref.kind]}/${slug(ref.name)}${path.extname(version.file)}`;
    archive.file(await ensureLocalFile(project, version.file), { name: `${root}/${file}` });
    references.push({
      name: ref.name,
      kind: ref.kind,
      role: ref.role,
      look: ref.look,
      traits: ref.traits,
      source: version.origin,
      file,
    });
  }

  const shots = [];
  for (const { shot, scene } of allShots(plan)) {
    const version = currentVersion(project.renders[shot.id] ?? { versions: [], current: 0 });
    if (!version) continue;
    const file = `shots/${shot.id}${path.extname(version.file)}`;
    archive.file(await ensureLocalFile(project, version.file), { name: `${root}/${file}` });
    shots.push({
      ...shot,
      scene: scene.id,
      sceneTitle: scene.title,
      timeOfDay: scene.timeOfDay,
      file,
      review: version.review
        ? { verdict: version.review.verdict, failed: version.review.checks.filter((c) => !c.pass).map((c) => c.label) }
        : null,
    });
  }

  const manifest = {
    title: plan.title,
    logline: plan.logline,
    format: { aspectRatio: plan.aspectRatio, fps: plan.fps },
    exportedAt: new Date().toISOString(),
    approved: project.gates,
    models: { image: config.imageModel, review: config.visionModel },
    style: project.styleLine,
    references,
    shots,
  };
  archive.append(JSON.stringify(manifest, null, 2), { name: `${root}/manifest.json` });
  void archive.finalize();
});
