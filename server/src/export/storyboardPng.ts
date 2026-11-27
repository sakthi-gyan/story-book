import sharp from "sharp";
import type { Plan, Project, Scene, Shot } from "../schema";
import { currentVersion, ensureLocalFile } from "../store";

const COLS = 2;
const CELL_W = 720;
const IMAGE_H = 405; // 16:9
const CAPTION_H = 118;
const GAP = 28;
const PAD = 48;
const HEADER_H = 72;

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length >= maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    clipped[maxLines - 1] = `${clipped[maxLines - 1].replace(/\s+\S*$/, "")}…`;
    return clipped;
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s+\S*$/, "")}…`;
  }
  return lines;
}

function dialogueLine(shot: Shot): string {
  if (!shot.dialogue) return "(No dialogue.)";
  return `${shot.dialogue.speaker}: “${shot.dialogue.line}”`;
}

function captionSvg(shot: Shot, width: number, height: number): Buffer {
  const action = wrapLines(`${shot.framing} · ${shot.action}`, 52, 2);
  const dialogue = wrapLines(dialogueLine(shot), 52, 2);
  const actionTspans = action
    .map((line, i) => `<tspan x="0" dy="${i === 0 ? 0 : 16}">${escapeXml(line)}</tspan>`)
    .join("");
  const dialogueTspans = dialogue
    .map((line, i) => `<tspan x="0" dy="${i === 0 ? 0 : 16}">${escapeXml(line)}</tspan>`)
    .join("");
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <text x="0" y="22" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="700" fill="#102033">${escapeXml(shot.id)}</text>
  <text x="0" y="46" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#445566">${actionTspans}</text>
  <text x="0" y="86" font-family="Helvetica, Arial, sans-serif" font-size="13" font-style="italic" fill="#1A2B3C">${dialogueTspans}</text>
</svg>`;
  return Buffer.from(svg);
}

function headerSvg(plan: Plan, scene: Scene, width: number): Buffer {
  const title = `${plan.title.toUpperCase()}  ·  ${scene.id}  ·  ${scene.title.toUpperCase()}`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${HEADER_H}" viewBox="0 0 ${width} ${HEADER_H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <text x="0" y="36" font-family="Helvetica, Arial, sans-serif" font-size="22" font-weight="700" fill="#102033">${escapeXml(title)}</text>
  <text x="0" y="58" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#667788">${escapeXml(`${scene.setting} · ${scene.timeOfDay}`)}</text>
</svg>`;
  return Buffer.from(svg);
}

async function panelBuffer(project: Project, shotId: string): Promise<Buffer | null> {
  const panel = currentVersion(project.panels[shotId] ?? { versions: [], current: 0 });
  const render = currentVersion(project.renders[shotId] ?? { versions: [], current: 0 });
  const version = panel ?? render;
  if (!version) return null;
  const file = await ensureLocalFile(project, version.file);
  return sharp(file)
    .resize(CELL_W, IMAGE_H, { fit: "cover", position: "centre" })
    .png()
    .toBuffer();
}

/** Compose a scene storyboard sheet: 2-up grid with captions under each panel. */
export async function buildSceneStoryboardPng(project: Project, plan: Plan, scene: Scene): Promise<Buffer> {
  const shots = scene.shots;
  const rows = Math.max(1, Math.ceil(shots.length / COLS));
  const width = PAD * 2 + COLS * CELL_W + (COLS - 1) * GAP;
  const height = PAD + HEADER_H + GAP / 2 + rows * (IMAGE_H + CAPTION_H + GAP) - GAP + PAD;

  const composites: { input: Buffer; left: number; top: number }[] = [
    {
      input: await sharp(headerSvg(plan, scene, width - PAD * 2)).png().toBuffer(),
      left: PAD,
      top: PAD,
    },
  ];

  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i]!;
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const left = PAD + col * (CELL_W + GAP);
    const top = PAD + HEADER_H + GAP / 2 + row * (IMAGE_H + CAPTION_H + GAP);

    const image = await panelBuffer(project, shot.id);
    if (image) {
      composites.push({ input: image, left, top });
    } else {
      const placeholder = await sharp({
        create: {
          width: CELL_W,
          height: IMAGE_H,
          channels: 3,
          background: { r: 226, g: 232, b: 236 },
        },
      })
        .png()
        .toBuffer();
      composites.push({ input: placeholder, left, top });
    }

    const caption = await sharp(captionSvg(shot, CELL_W, CAPTION_H)).png().toBuffer();
    composites.push({ input: caption, left, top: top + IMAGE_H });
  }

  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}
