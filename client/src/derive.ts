import type { ImageVersion, Project, Reference, Scene, Shot, ShotImage, ShotImageKind } from "./api";

export function currentVersion(item: { versions: ImageVersion[]; current: number } | undefined): ImageVersion | null {
  return item?.versions[item.current] ?? null;
}

export function shotList(project: Project): { shot: Shot; scene: Scene }[] {
  return project.plan?.scenes.flatMap((scene) => scene.shots.map((shot) => ({ shot, scene }))) ?? [];
}

export function isBusy(image: ShotImage | undefined): boolean {
  return image?.status === "generating" || image?.status === "reviewing";
}

export interface ShotStats {
  total: number;
  /** Shots with an image. */
  drawn: number;
  /** Shots with no image yet. */
  missing: number;
  busy: number;
  /** Shots whose current image failed its review. */
  failing: number;
  /** Shots whose current image passed its review. */
  passing: number;
}

export function shotStats(project: Project, kind: ShotImageKind): ShotStats {
  const stats: ShotStats = { total: 0, drawn: 0, missing: 0, busy: 0, failing: 0, passing: 0 };
  for (const { shot } of shotList(project)) {
    const image = project[kind][shot.id];
    const version = currentVersion(image);
    stats.total++;
    if (version) stats.drawn++;
    else stats.missing++;
    if (isBusy(image)) stats.busy++;
    if (version?.review?.verdict === "fail") stats.failing++;
    if (version?.review?.verdict === "pass") stats.passing++;
  }
  return stats;
}

export interface ReferenceStats {
  total: number;
  ready: number;
  missing: number;
  busy: number;
}

export function referenceStats(project: Project): ReferenceStats {
  const refs = project.references;
  return {
    total: refs.length,
    ready: refs.filter((r) => r.status === "ready" && currentVersion(r)).length,
    missing: refs.filter((r) => !currentVersion(r) && r.status !== "generating").length,
    busy: refs.filter((r) => r.status === "generating").length,
  };
}

/** True while the server is doing anything for this project. */
export function isWorking(project: Project): boolean {
  return (
    project.status === "parsing" ||
    project.references.some((r) => r.status === "generating") ||
    Object.values(project.panels).some(isBusy) ||
    Object.values(project.renders).some(isBusy)
  );
}

/** References for one shot: its cast, then its location. Mirrors the server's matching. */
export function shotReferences(project: Project, shot: Shot): Reference[] {
  const key = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/^the /, "");
  const refs: Reference[] = [];
  for (const name of shot.cast) {
    const ref = project.references.find((r) => r.kind !== "location" && key(r.name) === key(name));
    if (ref && !refs.includes(ref)) refs.push(ref);
  }
  const location = project.references.find((r) => r.kind === "location" && key(r.name) === key(shot.location));
  if (location) refs.push(location);
  return refs;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
