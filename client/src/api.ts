import type { AppConfig, GateName, Project, ProjectSummary, ShotImageKind } from "../../server/src/schema";

export type * from "../../server/src/schema";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (typeof body?.error === "string") message = body.error;
    } catch {
      // Not JSON; keep the status line.
    }
    throw new Error(message);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

function post<T>(path: string, body: unknown = {}): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function upload<T>(path: string, field: string, file: File): Promise<T> {
  const form = new FormData();
  form.append(field, file);
  return request<T>(path, { method: "POST", body: form });
}

export const api = {
  config: () => request<AppConfig>("/config"),
  projects: () => request<ProjectSummary[]>("/projects"),
  project: (id: string) => request<Project>(`/projects/${id}`),
  createProject: (pdf: File) => upload<Project>("/projects", "pdf", pdf),
  deleteProject: (id: string) => request<void>(`/projects/${id}`, { method: "DELETE" }),
  retryParse: (id: string, note?: string) => post<Project>(`/projects/${id}/parse`, { note }),

  generateReferences: (id: string, ids?: string[], note?: string) =>
    post<Project>(`/projects/${id}/references/generate`, { ids, note }),
  uploadArt: (id: string, refId: string, image: File) =>
    upload<Project>(`/projects/${id}/references/${refId}/upload`, "image", image),

  setGate: (id: string, gate: GateName, approved: boolean) => post<Project>(`/projects/${id}/gates/${gate}`, { approved }),

  generateShots: (id: string, kind: ShotImageKind, shotIds?: string[], note?: string) =>
    post<Project>(`/projects/${id}/${kind}/generate`, { shotIds, note }),
  fixShot: (id: string, kind: ShotImageKind, shotId: string, instruction: string) =>
    post<Project>(`/projects/${id}/${kind}/${shotId}/fix`, { instruction }),
  reviewShot: (id: string, kind: ShotImageKind, shotId: string) => post<Project>(`/projects/${id}/${kind}/${shotId}/review`),
  acceptShot: (id: string, kind: ShotImageKind, shotId: string) =>
    post<Project>(`/projects/${id}/${kind}/${shotId}/accept`),
  setCurrent: (id: string, kind: ShotImageKind, shotId: string, index: number) =>
    post<Project>(`/projects/${id}/${kind}/${shotId}/current`, { index }),

  exportUrl: (id: string) => `/api/projects/${id}/export.zip`,
  /** Interactive CLI agent pack for people who prefer chat over the UI. */
  agentPackUrl: () => `/api/agent.zip`,
};

/** URL of an image stored in a project folder. */
export function fileUrl(projectId: string, relative: string): string {
  return `/files/${projectId}/${relative}`;
}
