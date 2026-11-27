// Throwaway stand-in for the OpenAI API, used only to exercise the app's wiring without a key.
// Run: node server/scripts/fake-openai.mjs, then start the server with
// OPENAI_API_KEY=test OPENAI_BASE_URL=http://localhost:8791/v1
import { createHash } from "node:crypto";
import http from "node:http";
import sharp from "sharp";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S = (id, seconds, framing, camera, cast, location, action, dialogue, emotion, sound) => ({
  id, seconds, framing, camera, cast, location, action, dialogue, emotion, sound,
});
const D = (speaker, line, delivery) => ({ speaker, line, delivery });

/** Build a distinct stub plan from the uploaded PDF so different files are not confused. */
function planFromUpload(body) {
  let filename = "Untitled Plan.pdf";
  let pdfHash = "0000";
  let extraNote = "";
  for (const item of body.input ?? []) {
    for (const c of Array.isArray(item.content) ? item.content : []) {
      if (c.type === "input_file" && typeof c.file_data === "string") {
        if (c.filename) filename = c.filename;
        const b64 = c.file_data.includes(",") ? c.file_data.split(",")[1] : c.file_data;
        try {
          const bytes = Buffer.from(b64, "base64");
          pdfHash = createHash("sha256").update(bytes).digest("hex").slice(0, 8);
        } catch {
          /* ignore */
        }
      }
      if (c.type === "input_text" && typeof c.text === "string") {
        const m = /Extra direction from the creator:\s*(.+)/i.exec(c.text);
        if (m) extraNote = m[1].trim();
      }
    }
  }

  const baseTitle = filename.replace(/\.pdf$/i, "").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim() || "Untitled Plan";
  const title = extraNote ? `${baseTitle} (${extraNote.slice(0, 40)})` : baseTitle;
  const seed = Number.parseInt(pdfHash.slice(0, 4), 16) || 1;
  const locA = `Primary location ${pdfHash.slice(0, 4)}`;
  const locB = `Secondary location ${pdfHash.slice(4, 8)}`;
  const hero = `Lead ${seed % 90}`;
  const support = `Support ${(seed + 3) % 90}`;

  return {
    title,
    logline: `Stub plan for “${baseTitle}” (hash ${pdfHash}). Replace with a real OpenAI key to extract the actual Shot Planner.`,
    creatorIntent: extraNote
      ? `Creator note applied: ${extraNote}. Warm animated look.`
      : "Warm, clear animated look. Stub intent from the local OpenAI stand-in.",
    aspectRatio: "16:9",
    fps: 24,
    header: { scenes: 2, shots: 4, dialogueLines: 2, runningTimeSec: 16 },
    characters: [
      {
        name: hero,
        role: "Protagonist",
        look: `Distinct lead character for ${baseTitle}: mid tone clothing accented with colour #${pdfHash.slice(0, 6)}, clear silhouette.`,
        personality: "Curious, determined.",
      },
      {
        name: support,
        role: "Ally",
        look: `Supporting character for ${baseTitle}: contrasting palette to the lead, simple readable costume.`,
        personality: "Steady, practical.",
      },
    ],
    locations: [
      { name: locA, description: `Main setting derived from ${baseTitle}; open, readable landmarks.` },
      { name: locB, description: `Secondary setting for ${baseTitle}; contrasting mood to the main location.` },
    ],
    scenes: [
      {
        id: "S01",
        title: "Opening",
        setting: locA,
        timeOfDay: "morning",
        shots: [
          S("S01_SH01", 4, "Wide", "Static", [hero], locA, `Wide establishing of ${locA} for ${title}.`, null, "Calm", "Ambience"),
          S("S01_SH02", 4, "Medium", "Static", [hero, support], locA, `${hero} and ${support} meet in ${locA}.`, D(hero.toUpperCase(), "This is where it starts.", "clear, steady"), "Hope", "Soft score"),
        ],
      },
      {
        id: "S02",
        title: "Turn",
        setting: locB,
        timeOfDay: "dusk",
        shots: [
          S("S02_SH01", 4, "Wide", "Static", [hero], locB, `${hero} arrives at ${locB} at dusk.`, null, "Tension", "Wind"),
          S("S02_SH02", 4, "Close-up", "Slow push-in", [hero, support], locB, `${support} steadies ${hero}; the story turns.`, D(support.toUpperCase(), "We keep going.", "quiet, firm"), "Resolve", "Low drone"),
        ],
      },
    ],
  };
}

function inputText(body) {
  const parts = [];
  for (const item of body.input ?? []) {
    for (const c of Array.isArray(item.content) ? item.content : []) if (c.type === "input_text") parts.push(c.text);
  }
  return parts.join("\n");
}

function structured(body) {
  const name = body.text?.format?.name;
  const text = inputText(body);
  if (name === "shot_plan") return planFromUpload(body);
  if (name === "locked_looks") {
    const entries = [...text.matchAll(/^- id: (\S+) \| (\w+) \| ([^|]+) \| (.*)$/gm)].map(([, id, kind, entryName, rest]) => ({
      id,
      look: rest.includes("Not described")
        ? `A simple, distinct look for ${entryName.trim()} that fits the film.`
        : rest.replace(/^.*?(Look|Description) in the plan: /, ""),
      traits: kind === "location" ? ["landmark one", "landmark two", "landmark three"] : ["trait one", "trait two", "trait three", "signature prop"],
    }));
    return { styleLine: "Warm, hand-painted animation with soft gouache textures, gentle rounded shapes and golden natural light.", entries };
  }
  if (name === "art_look") return { look: "As shown in the supplied art: a look read from the uploaded image.", traits: ["from art one", "from art two", "from art three"] };
  if (name === "review") {
    const ids = [...text.matchAll(/^- id "([^"]+)":/gm)].map((m) => m[1]);
    const failIndex = Math.random() < 0.35 ? Math.floor(Math.random() * ids.length) : -1;
    return {
      observed: "A readable frame matching the stub plan's cast and setting.",
      results: ids.map((id, i) => ({
        id,
        pass: i !== failIndex,
        reason: i === failIndex ? "A locked trait is not visible in this framing." : "Matches what the plan asks for.",
      })),
      fixInstruction: failIndex >= 0 ? "Correct the failing locked trait so it matches the reference." : "",
    };
  }
  return {};
}

async function placeholder(size, label) {
  const [w, h] = (/^(\d+)x(\d+)$/.exec(size) ?? [0, 1536, 1024]).slice(1).map(Number);
  const hue = Math.floor(Math.random() * 360);
  const esc = (s) => s.replace(/[<&>]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="hsl(${hue} 45% 78%)"/>
    <circle cx="${w * 0.3}" cy="${h * 0.55}" r="${h * 0.22}" fill="hsl(${(hue + 40) % 360} 50% 60%)"/>
    <rect x="${w * 0.55}" y="${h * 0.3}" width="${w * 0.3}" height="${h * 0.5}" rx="20" fill="hsl(${(hue + 200) % 360} 40% 55%)"/>
    <text x="40" y="${h * 0.12}" font-family="Helvetica" font-size="${Math.round(h / 18)}" fill="#222">${esc(label).slice(0, 60)}</text>
    <text x="40" y="${h * 0.95}" font-family="Helvetica" font-size="${Math.round(h / 26)}" fill="#222">${w}x${h} ${new Date().toISOString().slice(11, 19)}</text>
  </svg>`;
  return (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.url === "/v1/responses") {
        const body = JSON.parse(raw.toString("utf8"));
        await sleep(600 + Math.random() * 1000);
        const parsed = structured(body);
        console.log("responses", body.model, body.text?.format?.name, parsed.title ?? "");
        return json(200, {
          id: "resp_fake",
          object: "response",
          created_at: Math.floor(Date.now() / 1000),
          status: "completed",
          model: body.model,
          output: [
            {
              id: "msg_fake",
              type: "message",
              role: "assistant",
              status: "completed",
              content: [{ type: "output_text", text: JSON.stringify(parsed), annotations: [] }],
            },
          ],
          usage: {
            input_tokens: 1800,
            output_tokens: 420,
            total_tokens: 2220,
            input_tokens_details: { cached_tokens: 600 },
          },
        });
      }
      if (req.url === "/v1/images/generations" || req.url === "/v1/images/edits") {
        let size, prompt, images = 0;
        if (req.url.endsWith("generations")) ({ size, prompt } = JSON.parse(raw.toString("utf8")));
        else {
          const text = raw.toString("latin1");
          size = /name="size"\r\n\r\n([^\r]+)/.exec(text)?.[1];
          prompt = /name="prompt"\r\n\r\n([^\r]+)/.exec(text)?.[1];
          images = (text.match(/name="image(\[\])?"; filename=/g) ?? []).length;
        }
        await sleep(1200 + Math.random() * 2000);
        console.log(req.url, size, `refs=${images}`, String(prompt).slice(0, 70));
        const label = /Shot (S\d+_SH\d+)/.exec(raw.toString("latin1"))?.[1] ?? String(prompt).split("\n")[0];
        const inputTokens = 900 + images * 420;
        const outputTokens = 1400;
        return json(200, {
          created: Math.floor(Date.now() / 1000),
          data: [{ b64_json: await placeholder(size ?? "1024x1024", `${label} refs=${images}`) }],
          usage: {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
            input_tokens_details: { text_tokens: 200, image_tokens: inputTokens - 200 },
          },
        });
      }
      json(404, { error: { message: `fake-openai: no route ${req.url}` } });
    } catch (err) {
      console.error(err);
      json(500, { error: { message: String(err) } });
    }
  })
  .listen(8791, () => console.log("fake OpenAI on http://localhost:8791/v1"));
