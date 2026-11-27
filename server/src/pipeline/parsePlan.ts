import { extractText, getDocumentProxy } from "unpdf";
import { askVision, describeError, isBadRequest } from "../openai";
import { LOOKS_INSTRUCTIONS, PARSE_INSTRUCTIONS, looksInput } from "../prompts";
import { LooksSchema, PlanSchema, type Plan, type Project, type Reference } from "../schema";
import { readPlanPdf, save } from "../store";
import { withMeter } from "../usage";
import { allShots, nameKey, slug } from "./shots";

function parseExtra(note?: string | null): string {
  const trimmed = note?.trim();
  if (!trimmed) return "";
  return `\n\nExtra direction from the creator (apply when clarifying ambiguous details and locking looks; do not invent shots that are not in the PDF): ${trimmed}`;
}

async function extractPlan(pdf: Buffer, filename: string, note?: string | null): Promise<Plan> {
  const extra = parseExtra(note);
  try {
    return await askVision({
      schema: PlanSchema,
      name: "shot_plan",
      instructions: PARSE_INSTRUCTIONS,
      parts: [
        { type: "pdf", data: pdf, filename },
        { type: "text", text: `Extract this Shot Planner into the schema.${extra}` },
      ],
      label: "parse plan PDF",
    });
  } catch (err) {
    // Only fall back when the model refused the file itself; other errors (bad key, rate limit) are real.
    if (!isBadRequest(err)) throw err;
    console.warn(`PDF file input was rejected (${describeError(err)}); falling back to extracted text.`);
    const doc = await getDocumentProxy(new Uint8Array(pdf));
    const { text } = await extractText(doc, { mergePages: true });
    return askVision({
      schema: PlanSchema,
      name: "shot_plan",
      instructions: PARSE_INSTRUCTIONS,
      parts: [
        {
          type: "text",
          text: `The text below was extracted from the Shot Planner PDF. Table cells arrive one after another, row by row, in column order.${extra}\n\n${text}`,
        },
      ],
      label: "parse plan text fallback",
    });
  }
}

/** Compare what was extracted with the totals printed in the plan's own header. */
export function validatePlan(plan: Plan): string[] {
  const warnings: string[] = [];
  const shots = allShots(plan).map((s) => s.shot);
  if (!plan.scenes.length || !shots.length) {
    throw new Error("No scenes or shots were found in this PDF. Is it a Shot Planner?");
  }

  const compare = (label: string, printed: number | null, found: number) => {
    if (printed != null && printed !== found) {
      warnings.push(`The header says ${printed} ${label}, but ${found} were read from the tables.`);
    }
  };
  compare("scenes", plan.header.scenes, plan.scenes.length);
  compare("shots", plan.header.shots, shots.length);
  compare("dialogue lines", plan.header.dialogueLines, shots.filter((s) => s.dialogue).length);
  compare(
    "seconds of running time",
    plan.header.runningTimeSec,
    shots.reduce((sum, s) => sum + s.seconds, 0),
  );

  const seen = new Set<string>();
  for (const shot of shots) {
    if (seen.has(shot.id)) warnings.push(`Shot id ${shot.id} appears more than once.`);
    seen.add(shot.id);
  }
  return warnings;
}

interface Draft {
  ref: Reference;
  /** What the art director model is told about this entry. */
  text: string;
}

function blankReference(fields: Pick<Reference, "id" | "kind" | "name" | "role" | "description" | "flag">): Reference {
  return {
    ...fields,
    look: fields.description,
    traits: [],
    status: "pending",
    error: null,
    versions: [],
    current: 0,
    views: [],
  };
}

/**
 * One reference per character and location in the plan, plus one for anything the shots use
 * that the plan's tables never describe (in the sample: "villagers").
 */
function draftReferences(plan: Plan): Draft[] {
  const drafts: Draft[] = [];
  const ids = new Set<string>();
  const uniqueId = (base: string) => {
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    return id;
  };
  const shots = allShots(plan).map((s) => s.shot);
  const shotList = (list: typeof shots) => `${list.length} ${list.length === 1 ? "shot" : "shots"}`;

  for (const c of plan.characters) {
    drafts.push({
      ref: blankReference({
        id: uniqueId(`char-${slug(c.name)}`),
        kind: "character",
        name: c.name,
        role: c.role,
        description: c.look,
        flag: null,
      }),
      text: `Role: ${c.role}. Look in the plan: ${c.look}`,
    });
  }

  const known = new Set(plan.characters.map((c) => nameKey(c.name)));
  const extras = new Map<string, { name: string; shots: typeof shots }>();
  for (const shot of shots) {
    for (const name of shot.cast) {
      const key = nameKey(name);
      if (!key || known.has(key)) continue;
      const entry = extras.get(key) ?? { name, shots: [] };
      entry.shots.push(shot);
      extras.set(key, entry);
    }
  }
  for (const extra of extras.values()) {
    drafts.push({
      ref: blankReference({
        id: uniqueId(`group-${slug(extra.name)}`),
        kind: "group",
        name: extra.name,
        role: `In ${shotList(extra.shots)}`,
        description: "Named in the shots but not described in the plan.",
        flag: `Not in the plan's Characters table. Appears in ${shotList(extra.shots)} (${extra.shots.map((s) => s.id).join(", ")}), so this look was invented to fit the film. Check it before approving.`,
      }),
      text: `Not described in the plan. Seen in these shots: ${extra.shots.map((s) => s.action).join(" / ")}`,
    });
  }

  for (const l of plan.locations) {
    drafts.push({
      ref: blankReference({
        id: uniqueId(`loc-${slug(l.name)}`),
        kind: "location",
        name: l.name,
        role: "",
        description: l.description,
        flag: null,
      }),
      text: `Description in the plan: ${l.description}`,
    });
  }

  const knownPlaces = new Set(plan.locations.map((l) => nameKey(l.name)));
  const extraPlaces = new Map<string, { name: string; shots: typeof shots }>();
  for (const shot of shots) {
    const key = nameKey(shot.location);
    if (!key || knownPlaces.has(key)) continue;
    const entry = extraPlaces.get(key) ?? { name: shot.location, shots: [] };
    entry.shots.push(shot);
    extraPlaces.set(key, entry);
  }
  for (const extra of extraPlaces.values()) {
    drafts.push({
      ref: blankReference({
        id: uniqueId(`loc-${slug(extra.name)}`),
        kind: "location",
        name: extra.name,
        role: "",
        description: "Used by the shots but not described in the plan.",
        flag: `Not in the plan's Locations table. Used by ${shotList(extra.shots)} (${extra.shots.map((s) => s.id).join(", ")}), so this look was invented to fit the film. Check it before approving.`,
      }),
      text: `Not described in the plan. Seen in these shots: ${extra.shots.map((s) => s.action).join(" / ")}`,
    });
  }

  return drafts;
}

/**
 * Input step: read the PDF into a plan, check it against its own header, then lock one style
 * line for the film and one look for every character, group and location.
 * Optional creator note is applied during parse and when locking looks.
 */
export async function parseProject(project: Project, note?: string | null): Promise<void> {
  project.status = "parsing";
  project.statusDetail = "Reading the plan";
  project.error = null;
  save(project);

  try {
    const plan = await withMeter(project, "parse", async () =>
      extractPlan(await readPlanPdf(project), project.pdfName, note),
    );
    const warnings = validatePlan(plan);
    project.plan = plan;
    project.planWarnings = warnings;
    project.statusDetail = "Locking the look of every character and place";
    save(project);

    const drafts = draftReferences(plan);
    const looksText =
      looksInput(
        plan,
        drafts.map((d) => ({ id: d.ref.id, kind: d.ref.kind, name: d.ref.name, text: d.text })),
      ) + parseExtra(note);
    const looks = await withMeter(project, "looks", () =>
      askVision({
        schema: LooksSchema,
        name: "locked_looks",
        instructions: LOOKS_INSTRUCTIONS,
        parts: [{ type: "text", text: looksText }],
        label: "lock character & location looks",
      }),
    );
    const byId = new Map(looks.entries.map((e) => [e.id, e]));
    for (const { ref } of drafts) {
      const entry = byId.get(ref.id);
      if (!entry?.look.trim()) throw new Error(`No look was returned for ${ref.name}. Retry reading the plan.`);
      ref.look = entry.look.trim();
      ref.traits = entry.traits.map((t) => t.trim()).filter(Boolean);
    }

    project.styleLine = looks.styleLine.trim();
    project.references = drafts.map((d) => d.ref);
    project.panels = {};
    project.renders = {};
    for (const { shot } of allShots(plan)) {
      project.panels[shot.id] = { shotId: shot.id, status: "idle", error: null, versions: [], current: 0 };
      project.renders[shot.id] = { shotId: shot.id, status: "idle", error: null, versions: [], current: 0 };
    }
    project.gates = { references: false, boards: false, shots: false };
    project.status = "ready";
    project.statusDetail = null;
  } catch (err) {
    project.status = "error";
    project.statusDetail = null;
    project.error = describeError(err);
  }
  save(project);
}
