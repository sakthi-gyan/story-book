import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { api, type Project } from "../api";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

type LineKind = "out" | "err" | "cmd" | "sys";

interface Line {
  id: number;
  kind: LineKind;
  text: string;
}

type PromptKind = "text" | "confirm" | "choice" | "file" | "idle" | "busy";

interface Prompt {
  kind: PromptKind;
  question: string;
  defaultYes?: boolean;
  choices?: { key: string; label: string }[];
}

type Stage = "boot" | "planner" | "refs" | "boards" | "render" | "library" | "done" | "stopped";

function currentVersion(item: { versions: { review?: { verdict: string; observed: string; fixInstruction: string } | null }[]; current: number } | undefined) {
  if (!item?.versions?.length) return null;
  return item.versions[item.current] ?? null;
}

function isBusyProject(project: Project): boolean {
  if (project.status === "parsing") return true;
  if (project.references.some((r) => r.status === "generating")) return true;
  for (const bag of [project.panels, project.renders]) {
    for (const image of Object.values(bag ?? {})) {
      if (image?.status === "generating" || image?.status === "reviewing") return true;
    }
  }
  return false;
}

async function waitIdle(projectId: string, onTick: (p: Project) => void): Promise<Project> {
  for (;;) {
    await new Promise((r) => setTimeout(r, 2200));
    const project = await api.project(projectId);
    onTick(project);
    if (!isBusyProject(project)) return project;
  }
}

let lineSeq = 0;

/** In-browser terminal that runs the same confirm-before-each-step agent flow as cli.mjs. */
export function AgentLiveTerminal() {
  const [lines, setLines] = useState<Line[]>([]);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [input, setInput] = useState("");
  const [stage, setStage] = useState<Stage>("boot");
  const [running, setRunning] = useState(false);
  const projectRef = useRef<Project | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const waiters = useRef<{
    resolve: (value: string) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const push = (text: string, kind: LineKind = "out") => {
    setLines((prev) => [...prev, { id: ++lineSeq, kind, text }]);
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines, prompt]);

  const ask = (next: Prompt): Promise<string> =>
    new Promise((resolve, reject) => {
      waiters.current = { resolve, reject };
      setPrompt(next);
      setInput("");
      queueMicrotask(() => inputRef.current?.focus());
    });

  const confirm = async (question: string, defaultYes = true) => {
    const hint = defaultYes ? "Y/n" : "y/N";
    const answer = (await ask({ kind: "confirm", question: `${question} [${hint}]`, defaultYes })).toLowerCase();
    if (!answer) return defaultYes;
    if (["y", "yes"].includes(answer)) return true;
    if (["n", "no", "skip"].includes(answer)) return false;
    return defaultYes;
  };

  const submitAnswer = (raw: string) => {
    const value = raw.trim();
    push(`› ${value || "(enter)"}`, "cmd");
    const waiter = waiters.current;
    waiters.current = null;
    setPrompt(null);
    setInput("");
    waiter?.resolve(value);
  };

  const stopRun = (message: string) => {
    push(message, "sys");
    setStage("stopped");
    setRunning(false);
    setPrompt(null);
    waiters.current?.reject(new Error(message));
    waiters.current = null;
  };

  const runAgent = async () => {
    if (running) return;
    setRunning(true);
    setLines([]);
    setStage("boot");
    projectRef.current = null;

    try {
      push("Shot Pipeline Agent · live session", "sys");
      push("Same stages as the downloadable CLI — confirms before each step.", "sys");

      const cfg = await api.config();
      if (!cfg.hasKey) {
        push("Server has no OPENAI_API_KEY. Set it on the host and restart.", "err");
        setStage("stopped");
        setRunning(false);
        return;
      }
      push(`Models: image=${cfg.imageModel} · review=${cfg.visionModel}`, "sys");

      /* —— 1 Planner —— */
      setStage("planner");
      push("");
      push("── 1 · Shot Planner ─────────────────────────────────");
      push("Upload the approved Shot Planner PDF and read it into a project.");
      const fileName = await ask({ kind: "file", question: "Choose a Shot Planner PDF (browser file picker)" });
      push(`Selected: ${fileName}`, "out");
      const file = fileRef.current?.files?.[0];
      if (!file) throw new Error("No PDF selected.");
      if (!(await confirm(`Upload and parse “${file.name}”?`))) {
        stopRun("Stopped before upload.");
        return;
      }
      let project = await api.createProject(file);
      push(`project id: ${project.id}`);
      setPrompt({ kind: "busy", question: "Waiting for PDF parse…" });
      project = await waitIdle(project.id, () => undefined);
      setPrompt(null);

      if (project.status === "error") {
        push(`parse error: ${project.error ?? "unknown"}`, "err");
        const note = await ask({ kind: "text", question: "Optional note for a re-read (Enter to skip)" });
        if (!(await confirm("Re-read the plan?"))) {
          stopRun("Stopped after parse error.");
          return;
        }
        await api.retryParse(project.id, note || undefined);
        setPrompt({ kind: "busy", question: "Waiting for re-read…" });
        project = await waitIdle(project.id, () => undefined);
        setPrompt(null);
      }

      const plan = project.plan;
      if (plan) {
        const shots = plan.scenes.reduce((n, s) => n + s.shots.length, 0);
        push(`Title: ${plan.title}`);
        push(`Logline: ${plan.logline}`);
        push(`${plan.scenes.length} scenes · ${shots} shots · ${plan.characters.length} characters · ${plan.locations.length} locations`);
      }
      if (!(await confirm("Plan looks right — continue to References?"))) {
        stopRun("Stopped after plan review.");
        return;
      }
      projectRef.current = project;

      /* —— 2 References —— */
      setStage("refs");
      push("");
      push("── 2 · References ──────────────────────────────────");
      for (const r of project.references) {
        push(`· ${r.kind}: ${r.name}${r.role ? ` (${r.role})` : ""}`);
      }
      const refNote = await ask({ kind: "text", question: "Optional direction note for sheets (Enter for none)" });
      if (await confirm("Generate all reference sheets now?")) {
        await api.generateReferences(project.id, undefined, refNote || undefined);
        setPrompt({ kind: "busy", question: "Drawing references…" });
        project = await waitIdle(project.id, () => undefined);
        setPrompt(null);
      } else {
        push("skipped generation.");
      }
      const missing = project.references.filter((r) => !(r.status === "ready" && currentVersion(r)));
      push(`ready: ${project.references.length - missing.length}/${project.references.length}`);
      if (missing.length && (await confirm("Generate missing sheets again?", false))) {
        await api.generateReferences(
          project.id,
          missing.map((r) => r.id),
          refNote || undefined,
        );
        setPrompt({ kind: "busy", question: "Drawing missing references…" });
        project = await waitIdle(project.id, () => undefined);
        setPrompt(null);
      }
      if (!(await confirm("Approve references and unlock Storyboard?"))) {
        stopRun("Stopped before approving references.");
        return;
      }
      project = await api.setGate(project.id, "references", true);
      push("references approved.");
      projectRef.current = project;

      /* —— 3 Storyboard —— */
      setStage("boards");
      push("");
      push("── 3 · Storyboard ──────────────────────────────────");
      const boardNote = await ask({ kind: "text", question: "Optional direction note for panels (Enter for none)" });
      if (await confirm("Draw storyboard panels for every shot?")) {
        await api.generateShots(project.id, "panels", undefined, boardNote || undefined);
        setPrompt({ kind: "busy", question: "Drawing + reviewing panels…" });
        project = await waitIdle(project.id, () => undefined);
        setPrompt(null);
      } else {
        push("skipped panel generation.");
      }

      const fails = Object.entries(project.panels)
        .filter(([, image]) => currentVersion(image)?.review?.verdict === "fail")
        .map(([id]) => id);
      if (fails.length) {
        push(`vision review flagged: ${fails.join(", ")}`);
        for (const shotId of fails) {
          const version = currentVersion(project.panels[shotId]);
          push("");
          push(shotId);
          if (version?.review?.observed) push(`observed: ${version.review.observed}`);
          const choice = (
            await ask({
              kind: "choice",
              question: `${shotId}: fix, accept, or skip?`,
              choices: [
                { key: "f", label: "fix" },
                { key: "a", label: "accept" },
                { key: "s", label: "skip" },
              ],
            })
          ).toLowerCase();
          if (choice === "a" || choice === "accept") {
            project = await api.acceptShot(project.id, "panels", shotId);
            push("accepted.");
          } else if (choice === "f" || choice === "fix") {
            const instruction =
              (await ask({
                kind: "text",
                question: `Fix instruction${version?.review?.fixInstruction ? ` [${version.review.fixInstruction}]` : ""}`,
              })) ||
              version?.review?.fixInstruction ||
              "";
            if (!instruction) {
              push("no instruction — skipped.");
              continue;
            }
            await api.fixShot(project.id, "panels", shotId, instruction);
            setPrompt({ kind: "busy", question: `Fixing ${shotId}…` });
            project = await waitIdle(project.id, () => undefined);
            setPrompt(null);
          }
        }
      } else {
        push("no failing panel reviews on file.");
      }

      if (!(await confirm("Approve boards and unlock Render?"))) {
        stopRun("Stopped before approving boards.");
        return;
      }
      project = await api.setGate(project.id, "boards", true);
      push("boards approved.");
      projectRef.current = project;

      /* —— 4 Render —— */
      setStage("render");
      push("");
      push("── 4 · Render ──────────────────────────────────────");
      const renderNote = await ask({ kind: "text", question: "Optional direction note for renders (Enter for none)" });
      if (await confirm("Render final frames for every shot?")) {
        await api.generateShots(project.id, "renders", undefined, renderNote || undefined);
        setPrompt({ kind: "busy", question: "Painting finals…" });
        project = await waitIdle(project.id, () => undefined);
        setPrompt(null);
      } else {
        push("skipped renders.");
      }
      if (!(await confirm("Approve shots and unlock Library / zip?"))) {
        stopRun("Stopped before approving shots.");
        return;
      }
      project = await api.setGate(project.id, "shots", true);
      push("shots approved.");
      projectRef.current = project;

      /* —— 5 Library —— */
      setStage("library");
      push("");
      push("── 5 · Library ─────────────────────────────────────");
      if (await confirm("Download the delivery zip to your computer?")) {
        const a = document.createElement("a");
        a.href = api.exportUrl(project.id);
        a.download = "";
        a.click();
        push("download started — check your browser downloads.");
      } else {
        push("skipped download. Open Library in the app anytime.");
      }

      push("");
      push(`Done. Project ${project.id} is ready in Recent projects.`, "sys");
      setStage("done");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.startsWith("Stopped")) push(message, "err");
      setStage("stopped");
    } finally {
      setRunning(false);
      setPrompt(null);
      waiters.current = null;
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && prompt && prompt.kind !== "busy" && prompt.kind !== "file") {
      event.preventDefault();
      submitAnswer(input);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: { xs: 520, md: 640 },
        borderRadius: 3,
        overflow: "hidden",
        border: `1px solid ${tokens.line}`,
        bgcolor: "#0B1220",
        boxShadow: tokens.shadowLift,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          px: 1.75,
          py: 1.1,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          bgcolor: "rgba(255,255,255,0.03)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box sx={{ display: "flex", gap: 0.55 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#FF5F57" }} />
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#FEBC2E" }} />
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#28C840" }} />
          </Box>
          <Typography sx={{ ml: 1, fontSize: "0.75rem", color: "rgba(255,255,255,0.55)", fontWeight: 600 }}>
            shot-agent · live
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography sx={{ fontSize: "0.68rem", color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            {stage}
          </Typography>
          <Button
            size="small"
            variant="contained"
            color="primary"
            disabled={running}
            onClick={() => void runAgent()}
            startIcon={
              running ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <DualToneIcon name="play-circle-bold-duotone" size={16} color="currentColor" />
              )
            }
            sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 700 }}
          >
            {running ? "Running" : lines.length ? "Run again" : "Start live agent"}
          </Button>
        </Box>
      </Box>

      <Box
        ref={scrollRef}
        sx={{
          flex: 1,
          overflow: "auto",
          px: 2,
          py: 1.5,
          fontSize: "0.8rem",
          lineHeight: 1.55,
          color: "rgba(255,255,255,0.86)",
        }}
      >
        {lines.length === 0 && !running && (
          <Typography sx={{ color: "rgba(255,255,255,0.45)", fontSize: "0.8rem" }}>
            Press “Start live agent” to walk the full pipeline here. You will confirm before each stage — same flow as the
            downloadable CLI.
          </Typography>
        )}
        {lines.map((line) => (
          <Box
            key={line.id}
            component="div"
            sx={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              color:
                line.kind === "err"
                  ? "#FF8A80"
                  : line.kind === "cmd"
                    ? tokens.accentLight
                    : line.kind === "sys"
                      ? "rgba(255,255,255,0.45)"
                      : "rgba(255,255,255,0.86)",
            }}
          >
            {line.text || " "}
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          borderTop: "1px solid rgba(255,255,255,0.08)",
          px: 1.75,
          py: 1.25,
          bgcolor: "rgba(0,0,0,0.25)",
        }}
      >
        {prompt?.kind === "busy" ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, color: tokens.accentLight }}>
            <CircularProgress size={14} sx={{ color: tokens.accentLight }} />
            <Typography sx={{ fontSize: "0.8rem" }}>{prompt.question}</Typography>
          </Box>
        ) : prompt?.kind === "file" ? (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
            <Typography sx={{ flex: 1, minWidth: 160, fontSize: "0.78rem", color: "rgba(255,255,255,0.7)" }}>
              {prompt.question}
            </Typography>
            <Button
              size="small"
              variant="contained"
              color="primary"
              component="label"
              startIcon={<DualToneIcon name="upload-minimalistic-bold-duotone" size={16} color="currentColor" />}
              sx={{ borderRadius: 1.5 }}
            >
              Choose PDF
              <input
                ref={fileRef}
                hidden
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) submitAnswer(file.name);
                }}
              />
            </Button>
          </Box>
        ) : prompt ? (
          <Box>
            <Typography sx={{ fontSize: "0.78rem", color: "rgba(255,255,255,0.65)", mb: 0.75 }}>{prompt.question}</Typography>
            {prompt.kind === "choice" && prompt.choices && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mb: 1 }}>
                {prompt.choices.map((c) => (
                  <Button
                    key={c.key}
                    size="small"
                    variant="outlined"
                    onClick={() => submitAnswer(c.key)}
                    sx={{
                      borderColor: "rgba(255,255,255,0.2)",
                      color: "#fff",
                      borderRadius: 1.5,
                      textTransform: "none",
                    }}
                  >
                    {c.label}
                  </Button>
                ))}
              </Box>
            )}
            {prompt.kind === "confirm" && (
              <Box sx={{ display: "flex", gap: 0.75, mb: 1 }}>
                <Button size="small" variant="contained" color="primary" onClick={() => submitAnswer("y")} sx={{ borderRadius: 1.5 }}>
                  Yes
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => submitAnswer("n")}
                  sx={{ borderColor: "rgba(255,255,255,0.2)", color: "#fff", borderRadius: 1.5 }}
                >
                  No
                </Button>
              </Box>
            )}
            <Box
              component="input"
              ref={inputRef}
              value={input}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={prompt.kind === "confirm" ? "y / n — or press Enter for default" : "Type a reply and press Enter"}
              sx={{
                width: "100%",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 1.5,
                bgcolor: "rgba(255,255,255,0.04)",
                color: "#fff",
                px: 1.25,
                py: 1,
                fontSize: "0.8rem",
                fontFamily: "inherit",
                outline: "none",
                "&:focus": { borderColor: tokens.accent },
              }}
            />
          </Box>
        ) : (
          <Typography sx={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.35)" }}>
            {running ? "Working…" : "Terminal ready"}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
