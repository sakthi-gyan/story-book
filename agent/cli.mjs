#!/usr/bin/env node
/**
 * Interactive Shot Pipeline agent — same stages as the web app, with a confirm
 * before every side-effecting step. Talks to the Story Book HTTP API.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadApiUrl() {
  if (process.env.STORY_BOOK_API_URL) return process.env.STORY_BOOK_API_URL.replace(/\/$/, "");
  const configPath = path.join(__dirname, "config.json");
  if (fs.existsSync(configPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (typeof cfg.apiUrl === "string" && cfg.apiUrl.trim()) return cfg.apiUrl.replace(/\/$/, "");
    } catch {
      /* fall through */
    }
  }
  return "http://127.0.0.1:8787";
}

const API = loadApiUrl();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(a.trim())));

async function confirm(question, defaultYes = true) {
  const hint = defaultYes ? "Y/n" : "y/N";
  const answer = (await ask(`${question} [${hint}] `)).toLowerCase();
  if (!answer) return defaultYes;
  if (["y", "yes"].includes(answer)) return true;
  if (["n", "no", "skip"].includes(answer)) return false;
  return defaultYes;
}

function say(title, body = "") {
  console.log(`\n── ${title} ${"─".repeat(Math.max(0, 48 - title.length))}`);
  if (body) console.log(body);
}

async function api(pathname, { method = "GET", body, form, raw = false } = {}) {
  const headers = {};
  let payload = undefined;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}/api${pathname}`, { method, headers, body: payload });
  if (raw) {
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `${res.status} ${res.statusText}`);
    }
    return res;
  }
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const err = await res.json();
      if (typeof err?.error === "string") message = err.error;
    } catch {
      /* keep status */
    }
    throw new Error(message);
  }
  if (res.status === 204) return null;
  return res.json();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isBusyProject(project) {
  if (project.status === "parsing") return true;
  if (project.references?.some((r) => r.status === "generating")) return true;
  for (const bag of [project.panels, project.renders]) {
    for (const image of Object.values(bag ?? {})) {
      if (image?.status === "generating" || image?.status === "reviewing") return true;
    }
  }
  return false;
}

async function waitUntilIdle(projectId, label) {
  process.stdout.write(`   waiting for ${label}`);
  for (;;) {
    await sleep(2500);
    process.stdout.write(".");
    const project = await api(`/projects/${projectId}`);
    if (!isBusyProject(project)) {
      process.stdout.write(" done\n");
      return project;
    }
  }
}

function currentVersion(item) {
  if (!item?.versions?.length) return null;
  return item.versions[item.current] ?? null;
}

function summarizePlan(project) {
  const plan = project.plan;
  if (!plan) return "Plan not ready yet.";
  const shots = plan.scenes.reduce((n, s) => n + s.shots.length, 0);
  return [
    `Title: ${plan.title}`,
    `Logline: ${plan.logline}`,
    `${plan.scenes.length} scenes · ${shots} shots · ${plan.characters.length} characters · ${plan.locations.length} locations`,
  ].join("\n");
}

function failingPanels(project) {
  const fails = [];
  for (const [shotId, image] of Object.entries(project.panels ?? {})) {
    const version = currentVersion(image);
    if (version?.review?.verdict === "fail") fails.push(shotId);
  }
  return fails;
}

/* --------------------------------- stages --------------------------------- */

async function stagePlanner(pdfPath) {
  say("1 · Shot Planner", "Upload the approved Shot Planner PDF and read it into a project.");
  let file = pdfPath;
  if (!file) file = await ask("Path to Shot Planner PDF: ");
  file = file.replace(/^["']|["']$/g, "");
  if (!file || !fs.existsSync(file)) throw new Error(`PDF not found: ${file || "(empty)"}`);
  if (!(await confirm(`Upload and parse\n   ${path.resolve(file)}\nContinue?`))) {
    throw new Error("Stopped before upload.");
  }

  const buf = fs.readFileSync(file);
  const form = new FormData();
  form.append("pdf", new Blob([buf], { type: "application/pdf" }), path.basename(file));
  let project = await api("/projects", { method: "POST", form });
  console.log(`   project id: ${project.id}`);
  project = await waitUntilIdle(project.id, "PDF parse");

  if (project.status === "error") {
    console.log(`   parse error: ${project.error ?? "unknown"}`);
    const note = await ask("Optional note for a re-read (Enter to skip): ");
    if (!(await confirm("Re-read the plan?"))) throw new Error("Stopped after parse error.");
    await api(`/projects/${project.id}/parse`, { method: "POST", body: { note: note || undefined } });
    project = await waitUntilIdle(project.id, "re-read");
  }

  say("Parsed plan", summarizePlan(project));
  if (!(await confirm("Plan looks right — continue to References?"))) {
    throw new Error("Stopped after plan review.");
  }
  return project;
}

async function stageReferences(project) {
  say("2 · References", "Generate character / location sheets, then approve the gate.");
  console.log(
    project.references
      .map((r) => `   · ${r.kind}: ${r.name}${r.role ? ` (${r.role})` : ""}`)
      .join("\n"),
  );
  const note = await ask("Optional direction note for all sheets (Enter for none): ");
  if (!(await confirm("Generate all reference sheets now?"))) {
    console.log("   skipped generation.");
  } else {
    await api(`/projects/${project.id}/references/generate`, {
      method: "POST",
      body: { note: note || undefined },
    });
    project = await waitUntilIdle(project.id, "references");
  }

  const ready = project.references.filter((r) => r.status === "ready" && currentVersion(r));
  const missing = project.references.filter((r) => !(r.status === "ready" && currentVersion(r)));
  console.log(`   ready: ${ready.length}/${project.references.length}`);
  if (missing.length) {
    console.log(`   still missing: ${missing.map((r) => r.name).join(", ")}`);
    if (!(await confirm("Generate missing sheets again?", false))) {
      /* leave as-is */
    } else {
      await api(`/projects/${project.id}/references/generate`, {
        method: "POST",
        body: { ids: missing.map((r) => r.id), note: note || undefined },
      });
      project = await waitUntilIdle(project.id, "missing references");
    }
  }

  if (!(await confirm("Approve references and unlock Storyboard?"))) {
    throw new Error("Stopped before approving references.");
  }
  project = await api(`/projects/${project.id}/gates/references`, { method: "POST", body: { approved: true } });
  console.log("   references approved.");
  return project;
}

async function stageStoryboard(project) {
  say("3 · Storyboard", "Draw panels, review failures, optionally fix, then approve boards.");
  const note = await ask("Optional direction note for panels (Enter for none): ");
  if (!(await confirm("Draw storyboard panels for every shot?"))) {
    console.log("   skipped panel generation.");
  } else {
    await api(`/projects/${project.id}/panels/generate`, {
      method: "POST",
      body: { note: note || undefined },
    });
    project = await waitUntilIdle(project.id, "storyboard panels");
  }

  let fails = failingPanels(project);
  if (fails.length) {
    console.log(`   vision review flagged: ${fails.join(", ")}`);
    for (const shotId of fails) {
      const version = currentVersion(project.panels[shotId]);
      const observed = version?.review?.observed ?? "";
      const fixDefault = version?.review?.fixInstruction ?? "";
      console.log(`\n   ${shotId}`);
      if (observed) console.log(`   observed: ${observed}`);
      const choice = (await ask("   [f]ix with a note · [a]ccept as-is · [s]kip: ")).toLowerCase();
      if (choice === "a") {
        project = await api(`/projects/${project.id}/panels/${shotId}/accept`, { method: "POST", body: {} });
      } else if (choice === "f") {
        const instruction =
          (await ask(`   Fix instruction${fixDefault ? ` [${fixDefault}]` : ""}: `)) || fixDefault;
        if (!instruction) {
          console.log("   no instruction — skipped.");
          continue;
        }
        await api(`/projects/${project.id}/panels/${shotId}/fix`, {
          method: "POST",
          body: { instruction },
        });
        project = await waitUntilIdle(project.id, `${shotId} fix`);
      }
    }
    fails = failingPanels(project);
    if (fails.length) console.log(`   still failing: ${fails.join(", ")}`);
  } else {
    console.log("   no failing panel reviews on file.");
  }

  if (!(await confirm("Approve boards and unlock Render?"))) {
    throw new Error("Stopped before approving boards.");
  }
  project = await api(`/projects/${project.id}/gates/boards`, { method: "POST", body: { approved: true } });
  console.log("   boards approved.");
  return project;
}

async function stageRender(project) {
  say("4 · Render", "Paint delivery-quality frames from approved panels (no second review loop).");
  const note = await ask("Optional direction note for renders (Enter for none): ");
  if (!(await confirm("Render final frames for every shot?"))) {
    console.log("   skipped renders.");
  } else {
    await api(`/projects/${project.id}/renders/generate`, {
      method: "POST",
      body: { note: note || undefined },
    });
    project = await waitUntilIdle(project.id, "final renders");
  }

  if (!(await confirm("Approve shots and unlock Library / zip?"))) {
    throw new Error("Stopped before approving shots.");
  }
  project = await api(`/projects/${project.id}/gates/shots`, { method: "POST", body: { approved: true } });
  console.log("   shots approved.");
  return project;
}

async function stageLibrary(project) {
  say("5 · Library", "Download the delivery pack (keyframes, library, storyboards, usage-log).");
  const defaultOut = path.resolve(`./${(project.plan?.title ?? "shot-pack").replace(/[^\w.-]+/g, "-")}.zip`);
  const out = (await ask(`Save zip to [${defaultOut}]: `)) || defaultOut;
  if (!(await confirm(`Download export to\n   ${path.resolve(out)}\nContinue?`))) {
    console.log("   skipped download. Open Library in the web app anytime.");
    return project;
  }
  const res = await api(`/projects/${project.id}/export.zip`, { raw: true });
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(out, buf);
  console.log(`   wrote ${buf.length} bytes → ${path.resolve(out)}`);
  return project;
}

/* --------------------------------- main ----------------------------------- */

async function main() {
  console.log("Shot Pipeline Agent");
  console.log(`API: ${API}`);
  try {
    const cfg = await api("/config");
    if (!cfg.hasKey) {
      console.error("\nServer has no OPENAI_API_KEY. Set it on the Story Book host and restart.");
      process.exitCode = 1;
      return;
    }
    console.log(`Models: image=${cfg.imageModel} · review=${cfg.visionModel}`);
  } catch (err) {
    console.error(`\nCannot reach Story Book API at ${API}`);
    console.error(err instanceof Error ? err.message : err);
    console.error("Start the app server, or set STORY_BOOK_API_URL to your deploy.");
    process.exitCode = 1;
    return;
  }

  const pdfArg = process.argv[2];
  let project = await stagePlanner(pdfArg);
  project = await stageReferences(project);
  project = await stageStoryboard(project);
  project = await stageRender(project);
  project = await stageLibrary(project);

  say("Done", `Project ${project.id} is ready. Re-open it in the web app or re-run this agent later.`);
}

main()
  .catch((err) => {
    console.error(`\n${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => rl.close());
