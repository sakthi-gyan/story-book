import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Project } from "./api";
import { isWorking } from "./derive";

/* ------------------------------ notifications ----------------------------- */

const NotifyContext = createContext<(message: string) => void>(() => {});

export function NotifyProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null);
  const notify = useCallback((text: string) => setMessage({ text, key: Date.now() }), []);
  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={message?.key}
        open={message !== null}
        autoHideDuration={8000}
        onClose={(_event, reason) => {
          if (reason !== "clickaway") setMessage(null);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="error" variant="filled" onClose={() => setMessage(null)} sx={{ maxWidth: 640 }}>
          {message?.text}
        </Alert>
      </Snackbar>
    </NotifyContext.Provider>
  );
}

/** Show an error message at the bottom of the screen. */
export function useNotify(): (message: string) => void {
  return useContext(NotifyContext);
}

/* --------------------------------- project -------------------------------- */

/**
 * The project, kept live. The server pushes an event on every change and the query refetches;
 * while work is running a slow poll backs that up in case the event stream drops.
 */
export function useProject(id: string | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["project", id],
    queryFn: () => api.project(id!),
    enabled: id !== null,
    refetchInterval: (q) => (q.state.data && isWorking(q.state.data) ? 5000 : false),
  });

  useEffect(() => {
    if (!id) return;
    const source = new EventSource(`/api/projects/${id}/events`);
    source.onmessage = () => void client.invalidateQueries({ queryKey: ["project", id] });
    return () => source.close();
  }, [id, client]);

  return query;
}

/**
 * Run a server action. The returned project replaces the cached one straight away, and a
 * failure is shown as a notification. Resolves to true when the action succeeded.
 */
export function useRun() {
  const client = useQueryClient();
  const notify = useNotify();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (action: () => Promise<Project | void>): Promise<boolean> => {
      setPending(true);
      try {
        const project = await action();
        if (project) client.setQueryData(["project", project.id], project);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err));
        return false;
      } finally {
        setPending(false);
      }
    },
    [client, notify],
  );

  return { run, pending };
}
