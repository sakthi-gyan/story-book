import PDFDocument from "pdfkit";
import type { Plan, Project, Scene, Shot } from "../schema";
import { currentVersion } from "../store";

function verdictLabel(shot: Shot, project: Project): { verdict: string; notes: string } {
  const panel = project.panels[shot.id];
  const version = panel ? currentVersion(panel) : null;
  const review = version?.review;
  if (!review) {
    const note = version?.note?.trim();
    return {
      verdict: version ? "READY" : "MISSING",
      notes: note || (version ? "Panel drawn; no vision review on file." : "No storyboard panel yet."),
    };
  }
  const failed = review.checks.filter((c) => !c.pass);
  const verdict = review.verdict === "pass" ? (failed.length ? "APPROVE, CHECK" : "APPROVE") : "REVISE";
  const parts: string[] = [];
  if (review.observed.trim()) parts.push(review.observed.trim());
  for (const check of failed) {
    parts.push(`${check.label}: ${check.reason}`);
  }
  if (review.verdict === "fail" && review.fixInstruction.trim()) {
    parts.push(`Fix: ${review.fixInstruction.trim()}`);
  }
  if (version?.note?.trim() && version.origin === "fix") {
    parts.push(`Applied note: ${version.note.trim()}`);
  }
  return { verdict, notes: parts.join(" ") || "No notes." };
}

function sceneResultLine(scene: Scene, project: Project): string {
  const rows = scene.shots.map((shot) => verdictLabel(shot, project));
  const missing = rows.filter((r) => r.verdict === "MISSING").length;
  const revise = rows.filter((r) => r.verdict === "REVISE").length;
  const checks = rows.filter((r) => r.verdict.includes("CHECK")).length;
  if (missing) return `Result: ${missing} panel${missing === 1 ? "" : "s"} still missing.`;
  if (revise) return `Result: board needs revision on ${revise} panel${revise === 1 ? "" : "s"}.`;
  if (checks) return `Result: board approved with ${checks} note${checks === 1 ? "" : "s"} carried into finals.`;
  return "Result: board approved.";
}

/** Build a Track-02-style storyboard review PDF for one scene. */
export function buildSceneReviewPdf(project: Project, plan: Plan, scene: Scene): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 54 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fillColor("#1A2B3C").font("Helvetica-Bold").fontSize(9).text("STORYBOARD REVIEW · AI VISION NOTES", {
      characterSpacing: 1.2,
    });
    doc.moveDown(0.6);
    doc.fontSize(16).text(`Storyboard review: ${scene.id} · ${scene.title}`);
    doc.moveDown(0.35);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#445566")
      .text(
        "Notes from the vision review, checked panel by panel against the Shot Planner and the character references. Later fixes and regenerate notes are included when present.",
        { lineGap: 2 },
      );
    doc.moveDown(1);

    const colPanel = 54;
    const colVerdict = 150;
    const colNotes = 240;
    const notesWidth = doc.page.width - colNotes - 54;

    doc.fillColor("#1A2B3C").font("Helvetica-Bold").fontSize(9);
    doc.text("PANEL", colPanel, doc.y, { continued: false });
    const headerY = doc.y - 11;
    doc.text("VERDICT", colVerdict, headerY);
    doc.text("NOTES", colNotes, headerY);
    doc
      .moveTo(54, doc.y + 4)
      .lineTo(doc.page.width - 54, doc.y + 4)
      .strokeColor("#C5CDD6")
      .lineWidth(0.8)
      .stroke();
    doc.moveDown(0.8);

    for (const shot of scene.shots) {
      const { verdict, notes } = verdictLabel(shot, project);
      const top = doc.y;
      if (top > doc.page.height - 100) {
        doc.addPage();
      }
      const rowTop = doc.y;
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#1A2B3C").text(shot.id, colPanel, rowTop, { width: 90 });
      doc.font("Helvetica-Bold").fontSize(9).fillColor(verdict.startsWith("REVISE") ? "#B71D18" : "#007867");
      doc.text(verdict, colVerdict, rowTop, { width: 80 });
      doc.font("Helvetica").fontSize(9).fillColor("#334455").text(notes, colNotes, rowTop, { width: notesWidth, lineGap: 1.5 });
      const bottom = Math.max(doc.y, rowTop + 14);
      doc.y = bottom + 10;
      doc
        .moveTo(54, doc.y - 4)
        .lineTo(doc.page.width - 54, doc.y - 4)
        .strokeColor("#E6EBF0")
        .lineWidth(0.6)
        .stroke();
    }

    doc.moveDown(1.2);
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#1A2B3C").text("Across the board");
    doc.moveDown(0.4);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#334455")
      .text(
        [
          `${plan.title} · ${scene.setting} · ${scene.timeOfDay}.`,
          sceneResultLine(scene, project),
          project.gates.boards ? "Storyboard gate is approved in the app." : "Storyboard gate is not approved yet.",
        ].join("\n"),
        { lineGap: 3 },
      );

    doc.moveDown(2);
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#8899AA")
      .text(`${plan.title} · exported ${new Date().toISOString().slice(0, 10)}`, 54, doc.page.height - 48, {
        width: doc.page.width - 108,
        align: "left",
      });

    doc.end();
  });
}
