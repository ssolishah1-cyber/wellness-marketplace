// Records narrated demo videos of the app (portrait 1080×1920, captions burned in).
//
// Needs: a demo-mode site on BASE_URL (npm run build:site, then serve dist-site),
// ffmpeg with libass, Chromium for Playwright, and Piper text-to-speech:
//   PIPER=/path/to/piper PIPER_VOICE=/path/to/en-us-lessac-medium.onnx node scripts/demo-videos.mjs [video-id ...]
// Output: demo-videos/<id>.mp4

import { chromium } from "playwright-core";
import { execFileSync, spawnSync } from "child_process";
import { mkdirSync, rmSync, writeFileSync, readdirSync } from "fs";
import path from "path";

const BASE = process.env.BASE_URL || "http://localhost:5050/app";
const PIPER = process.env.PIPER;
const VOICE = process.env.PIPER_VOICE;
const OUT = path.resolve("demo-videos");
const WORK = path.resolve(process.env.WORK_DIR || "demo-videos/.work");
// Phone-width layout (under the 768px tablet breakpoint), enlarged 1.5× to 1080×1920 at the end.
const W = 720, H = 1280;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- page helpers ----------
const INIT = (persona) => `
  try { localStorage.setItem("market-demo-persona", ${JSON.stringify(persona)}); localStorage.setItem("market-demo-guide-hidden", "1"); } catch {}
  addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = \`
      html { font-size: 18px; }
      .bg-slate-900.px-4.py-2.text-xs { display: none !important; }
      ::-webkit-scrollbar { display: none; }
      .tap-dot { position: fixed; z-index: 99999; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%;
        background: rgba(28,122,75,.35); border: 3px solid rgba(28,122,75,.85); pointer-events: none; animation: tap .7s ease-out forwards; }
      @keyframes tap { from { transform: scale(.4); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }\`;
    document.head.appendChild(s);
  });
  addEventListener("pointerdown", (e) => {
    const d = document.createElement("div"); d.className = "tap-dot";
    d.style.left = e.clientX + "px"; d.style.top = e.clientY + "px";
    document.body.appendChild(d); setTimeout(() => d.remove(), 800);
  }, true);`;

const titleCard = (title, subtitle) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;
  background:linear-gradient(160deg,#1c7a4b,#0b3a23);color:#fff;font-family:system-ui,sans-serif;text-align:center">
  <div style="padding:32px"><div style="font-size:22px;letter-spacing:.2em;opacity:.8;font-weight:700">FITOLOGIKA</div>
  <div style="font-size:44px;font-weight:800;line-height:1.1;margin:18px 0">${title}</div>
  <div style="font-size:20px;opacity:.85">${subtitle}</div></div></body></html>`)}`;

const go = async (p, route) => { await p.goto(BASE + route); await pause(1400); };
const scrollTo = async (p, target) => {
  await p.evaluate((t) => {
    const el = typeof t === "string" ? document.querySelector(t) : null;
    const y = el ? el.getBoundingClientRect().top + scrollY - 90 : t;
    scrollTo({ top: y, behavior: "smooth" });
  }, target);
  await pause(900);
};
const tap = async (loc) => { await loc.scrollIntoViewIfNeeded(); await pause(250); await loc.click(); await pause(500); };
const type = async (loc, text) => { await loc.click(); await loc.fill(""); await loc.pressSequentially(text, { delay: 55 }); await pause(300); };
const nav = (p, href) => p.locator(`nav a[href="/app${href}"]`).last();

// ---------- the videos ----------
const VIDEOS = [
  {
    id: "1-getting-started", persona: "member", title: "Getting started", subtitle: "Your personal setup in a minute",
    scenes: [
      { say: "Welcome to Fitologika: nutrition, fitness and wellness in one app, tailored to you.", act: async (p) => { await p.goto(titleCard("Getting started", "Your personal setup in a minute")); } },
      { say: "After you sign up, a short setup asks for your name, age, height and weight, in pounds and feet.", act: async (p) => {
        await go(p, "/welcome");
        await type(p.locator("#w-name"), "Jordan");
        await tap(p.getByRole("button", { name: "Female" }));
        await type(p.locator("#w-age"), "38"); await type(p.locator("#w-height-ft"), "5"); await type(p.locator("#w-height-in"), "6"); await type(p.locator("#w-weight"), "182");
      } },
      { say: "Next, pick your goal, and how active you are day to day.", act: async (p) => {
        await tap(p.getByRole("button", { name: /Continue/ }));
        await tap(p.getByRole("button", { name: "Lose weight" })); await type(p.locator("#w-goal"), "165");
        await tap(p.getByRole("button", { name: /Light/ }));
      } },
      { say: "Choose a health focus, such as blood sugar, blood pressure, gut comfort or weight loss, and any food preferences. Your health focus is only saved with your consent.", act: async (p) => {
        await tap(p.getByRole("button", { name: /Continue/ }));
        await tap(p.getByRole("button", { name: /Weight loss/ }));
        const consent = p.locator("#health-consent"); if (!(await consent.isChecked())) await tap(consent);
        await tap(p.getByRole("button", { name: "Vegetarian", exact: true }));
      } },
      { say: "Then tell us your fitness level, whether you train at home or at the gym, and how many days a week.", act: async (p) => {
        await tap(p.getByRole("button", { name: /Continue/ }));
        await tap(p.getByRole("button", { name: "Beginner" })); await tap(p.getByRole("button", { name: "At home" })); await tap(p.getByRole("button", { name: "3", exact: true }));
      } },
      { say: "Fitologika suggests your daily targets for calories, protein, carbs, fat and water. You can change any of them.", act: async (p) => {
        await tap(p.getByRole("button", { name: /Continue/ })); await pause(600);
      } },
      { say: "Save, and you land on your personal dashboard, ready to go.", act: async (p) => {
        await tap(p.getByRole("button", { name: /Save my goals/ })); await pause(1200);
      } },
    ],
  },
  {
    id: "2-nutrition", persona: "member", title: "Track your nutrition", subtitle: "Meals, water, coach tips and progress",
    scenes: [
      { say: "Here's how to track your day with Fitologika.", act: async (p) => { await p.goto(titleCard("Track your nutrition", "Meals, water, coach tips and progress")); } },
      { say: "The calorie ring shows what you've eaten and what's left, with protein, carbs and fat beside it.", act: async (p) => { await go(p, "/"); } },
      { say: "Your nutrition coach gives one practical tip, based only on what you've logged today. It's never sponsored.", act: async (p) => { await scrollTo(p, 'section[aria-label="Coach"]'); } },
      { say: "Tap a glass to log your water.", act: async (p) => {
        await scrollTo(p, 'section[aria-label="Water"]');
        await tap(p.locator('section[aria-label="Water"] button[aria-pressed="false"]').first());
      } },
      { say: "Meal ideas match your health focus and food preferences. Log one with a single tap.", act: async (p) => {
        await scrollTo(p, 'section[aria-label="Meal ideas"]');
        await tap(p.locator('section[aria-label="Meal ideas"]').getByRole("button", { name: /^Log / }).first());
      } },
      { say: "In Meals, add food from quick picks, or enter anything else yourself.", act: async (p) => {
        await tap(nav(p, "/meals")); await pause(500);
        await tap(p.getByRole("button", { name: "Add food" }).first());
      } },
      { say: "Pick a meal, and your totals update instantly.", act: async (p) => {
        await tap(p.getByRole("dialog").getByRole("button", { name: /Chicken quinoa bowl/ })); await pause(800);
      } },
      { say: "In Progress, log your weight and follow your trend toward your goal, along with your calories for the week.", act: async (p) => {
        await tap(nav(p, "/progress"));
        await type(p.locator("#weight"), "180.4"); await tap(p.getByRole("button", { name: /Log weight/ }));
        await scrollTo(p, 600);
      } },
    ],
  },
  {
    id: "3-fitness", persona: "member", title: "Workouts made for you", subtitle: "Build a workout, weekly plan, 700+ exercises",
    scenes: [
      { say: "Let's look at Fitness: workouts made for you.", act: async (p) => { await p.goto(titleCard("Workouts made for you", "Build a workout, weekly plan, 700+ exercises")); } },
      { say: "The Fitness tab is your training hub. Start with Build a workout: choose a body area and how much time you have.", act: async (p) => { await go(p, "/workouts"); } },
      { say: "For example, abs and core in ten minutes.", act: async (p) => {
        const b = p.locator('section[aria-label="Build a workout"]');
        await tap(b.getByRole("button", { name: /^Abs & core/ })); await tap(b.getByRole("button", { name: "10 min" }));
      } },
      { say: "Fitologika picks the exercises for your level, your equipment and your health focus.", act: async (p) => {
        await tap(p.getByRole("button", { name: "Start" })); await pause(1500);
      } },
      { say: "Every exercise has start and finish photos, and clear step by step instructions.", act: async (p) => {
        await tap(p.locator("ol > li.card button").first()); await pause(1500);
      } },
      { say: "Want a different mix? Tap shuffle.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Shuffle" })); await pause(800);
      } },
      { say: "When you're done, mark the workout as complete.", act: async (p) => {
        await tap(p.getByRole("button", { name: "Mark as done" })); await pause(600);
      } },
      { say: "Your weekly plan schedules strength, cardio and mobility on the days you chose.", act: async (p) => {
        await tap(nav(p, "/workouts")); await pause(500);
        await scrollTo(p, 'section[aria-label="This week"]');
        await tap(p.locator('section[aria-label="This week"] button:not([aria-label*="Rest day"])').first());
        await scrollTo(p, 'section[aria-label="This week"]');
      } },
      { say: "And the exercise library has more than seven hundred exercises to search and browse.", act: async (p) => {
        await tap(p.getByRole("link", { name: /Exercise library/ })); await pause(1200);
        await type(p.locator("#ex-search"), "squat"); await pause(800);
      } },
    ],
  },
  {
    id: "4-health-focus-and-learn", persona: "member", title: "Guidance for your health", subtitle: "Condition guides and twice-weekly articles",
    scenes: [
      { say: "Fitologika tailors guidance to your health focus.", act: async (p) => { await p.goto(titleCard("Guidance for your health", "Condition guides and twice-weekly articles")); } },
      { say: "On Home, For you shows a tip for each health focus you chose, based on what you've logged today.", act: async (p) => { await go(p, "/"); await scrollTo(p, 'section[aria-label="For you"]'); } },
      { say: "Each guide explains what to eat more of, what to go easy on, and helpful daily habits, with trusted sources.", act: async (p) => {
        await tap(p.locator('section[aria-label="For you"] a[href="/app/health/diabetes"]')); await pause(800); await scrollTo(p, 420);
      } },
      { say: "It also suggests meal ideas for that focus, which you can log in one tap.", act: async (p) => { await scrollTo(p, 1100); } },
      { say: "In Learn, our care team publishes new articles every Tuesday and Friday.", act: async (p) => {
        await tap(nav(p, "")); await pause(600);
        await scrollTo(p, 'section[aria-label="Learn"]');
        await tap(p.locator('section[aria-label="Learn"]').getByRole("link", { name: "All articles" })); await pause(800);
      } },
      { say: "Articles are short and practical. Fitologika offers general wellness education, not medical advice.", act: async (p) => {
        await tap(p.locator('a[href^="/app/learn/"]').first()); await pause(900); await scrollTo(p, 500);
      } },
    ],
  },
  {
    id: "5-wellness-market", persona: "member", title: "The Wellness Market", subtitle: "Reviewed partners, clearly labelled",
    scenes: [
      { say: "Next, the Wellness Market.", act: async (p) => { await p.goto(titleCard("The Wellness Market", "Reviewed partners, clearly labelled")); } },
      { say: "The Market brings together reviewed partners for telehealth, wellness products, coaching, fitness and education.", act: async (p) => { await go(p, "/market"); } },
      { say: "Sponsored partners are always clearly labelled, and your health data is never used to choose what you see.", act: async (p) => { await scrollTo(p, 700); } },
      { say: "Browse by category.", act: async (p) => {
        await scrollTo(p, 'a[href="/app/market/category/telehealth"]');
        await tap(p.locator('a[href="/app/market/category/telehealth"]').first()); await pause(900);
      } },
      { say: "Each listing explains how it works, who it's for, and the price.", act: async (p) => {
        await tap(p.locator('a[href^="/app/market/listing/"]').first()); await pause(900); await scrollTo(p, 500);
      } },
      { say: "Have a question? Send it straight to the provider. It's only shared with your consent.", act: async (p) => {
        await tap(p.getByRole("button", { name: "Ask a question" }));
        await type(p.getByLabel("Your name"), "Jordan");
        await type(p.getByRole("textbox", { name: /^Message/ }), "Do you offer evening appointments?");
        const consent = p.getByRole("dialog").locator('input[type="checkbox"]').first();
        if (await consent.count()) await tap(consent);
      } },
    ],
  },
  {
    id: "6-admin-clients-and-access", persona: "admin", title: "Admin: clients and access", subtitle: "Give access, follow clients' progress",
    scenes: [
      { say: "Now the admin side: managing clients and access.", act: async (p) => { await p.goto(titleCard("Admin: clients and access", "Give access, follow clients' progress")); } },
      { say: "Admins open the Admin panel from the top of the app. The overview shows sign-ups, active clients, workouts, and anything waiting for review.", act: async (p) => { await go(p, "/admin"); await scrollTo(p, 300); } },
      { say: "In Clients and roles, give someone access with their email. They become an admin or reviewer as soon as they sign up.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Clients & roles" })); await pause(600);
        await type(p.locator("#invite-email"), "coach@fitologika.com");
        await p.locator("#invite-role").selectOption("reviewer"); await pause(400);
        await tap(p.getByRole("button", { name: "Give access" })); await pause(600);
      } },
      { say: "Open any client to follow their progress: days logged, calories, weight trend, workouts and health focus. Every view is recorded in the activity log.", act: async (p) => {
        await tap(p.getByRole("button", { name: "Open member@example.com" })); await pause(1000); await scrollTo(p, 450);
      } },
      { say: "From here you can download a client's food log, or give a free plan to testers and partners.", act: async (p) => { await scrollTo(p, 0); await pause(400); await scrollTo(p, 1500); } },
      { say: "Roles change with one tap, and every change appears in the activity log.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Clients", exact: true })); await pause(700);
        const row = p.locator("div.card > div", { hasText: "jamie@example.com" });
        await tap(row.getByRole("button", { name: "reviewer", exact: true }));
        await scrollTo(p, 99999);
      } },
    ],
  },
  {
    id: "7-admin-market-ads-articles", persona: "admin", title: "Admin: articles, Market and ads", subtitle: "Publish, review, sell and track",
    scenes: [
      { say: "Finally, running the content and the Market.", act: async (p) => { await p.goto(titleCard("Admin: articles, Market and ads", "Publish, review, sell and track")); } },
      { say: "In Articles, the planner shows the next Tuesdays and Fridays, so you never miss a slot.", act: async (p) => {
        await go(p, "/admin"); await tap(p.getByRole("button", { name: "Articles", exact: true })); await pause(600);
      } },
      { say: "Write an article, preview it, then publish now or schedule it for later.", act: async (p) => {
        await tap(p.getByRole("button", { name: "New article" }));
        await type(p.locator("#art-title"), "5 easy ways to drink more water");
        await type(p.locator("#art-summary"), "Simple habits that keep you hydrated all day.");
        await p.locator("#art-body").fill("Staying hydrated helps energy and focus.\n\n## Try these\n- Keep a bottle at your desk\n- Drink a glass with every meal\n- Add lemon or berries for flavour");
        await pause(500); await tap(p.getByRole("button", { name: "Preview" })); await pause(800);
        await tap(p.getByRole("button", { name: /Schedule|Publish now/ })); await pause(600);
      } },
      { say: "New listings from businesses wait in the Review queue. Open one, tick the review checklist, and publish it to the Market.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Review queue" })); await pause(700);
        const first = p.locator("div.card.divide-y > button").first();
        if (await first.count()) {
          await pause(900);
          await tap(first); await pause(600);
          await scrollTo(p, "h3, h2");
          const boxes = await p.locator("text=Review checklist").locator("..").locator("input[type=checkbox]").all();
          if (boxes[0]) { await boxes[0].scrollIntoViewIfNeeded(); await pause(500); }
          for (const cb of boxes) { await cb.check(); await pause(450); }
          await pause(700);
          await tap(p.getByRole("button", { name: "Publish", exact: true })); await pause(900);
        }
      } },
      { say: "Sell ads as featured listings, Market banners or category sponsors, each with dates, price, and its own views and clicks.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Ads", exact: true })); await pause(800); await scrollTo(p, 350);
      } },
      { say: "Add brands and categories, and reorder or hide them whenever you like.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Categories", exact: true })); await pause(800);
      } },
      { say: "And in Subscriptions, switch payments on when your plans go live, and track subscribers and free book requests. That's Fitologika.", act: async (p) => {
        await scrollTo(p, 0); await tap(p.getByRole("button", { name: "Subscriptions", exact: true })); await pause(900); await scrollTo(p, 500);
      } },
    ],
  },
];

// ---------- audio, captions, assembly ----------
const ffprobeDur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());

function speak(text, file) {
  // Say "Doctor" in full and keep the brand name pronounced as one word.
  const spoken = text.replace(/\bDr\.\s/g, "Doctor ").replace(/Fitologika/g, "Fito-logika");
  const r = spawnSync(PIPER, ["-m", VOICE, "-f", file, "--sentence_silence", "0.25"], { input: spoken });
  if (r.status !== 0) throw new Error("piper failed: " + r.stderr);
  return ffprobeDur(file);
}

const assTime = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = (s % 60).toFixed(2).padStart(5, "0");
  return `${h}:${String(m).padStart(2, "0")}:${sec}`;
};
/** Split a line into caption chunks of up to ~70 characters, timed by length. */
function captionChunks(text, start, dur) {
  const words = text.split(" ");
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 70 && cur) { chunks.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let t = start;
  return chunks.map((c) => { const d = (c.length / total) * dur; const ev = { start: t, end: t + d, text: c }; t += d; return ev; });
}
function writeAss(file, events) {
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\n\n[V4+ Styles]\n` +
    `Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Cap,DejaVu Sans,46,&H00FFFFFF,&H00FFFFFF,&H00000000,&H9E0B2417,1,0,0,0,100,100,0,0,3,14,0,2,70,70,250,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  writeFileSync(file, head + events.map((e) => `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},Cap,,0,0,0,,${e.text.replace(/\n/g, " ")}`).join("\n") + "\n");
}

async function record(browser, v) {
  const dir = path.join(WORK, v.id);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  // 1. Narration first, so each scene lasts as long as its voice-over.
  const lines = v.scenes.map((s, i) => { const f = path.join(dir, `line-${i}.wav`); return { file: f, dur: speak(s.say, f) }; });
  // 2. Record.
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, recordVideo: { dir, size: { width: W, height: H } } });
  await ctx.addInitScript(INIT(v.persona));
  const p = await ctx.newPage();
  const t0 = Date.now();
  const marks = [];
  for (const [i, s] of v.scenes.entries()) {
    const start = (Date.now() - t0) / 1000;
    await s.act(p);
    const left = lines[i].dur + 0.5 - ((Date.now() - t0) / 1000 - start);
    if (left > 0) await pause(left * 1000);
    marks.push({ start, end: (Date.now() - t0) / 1000 });
  }
  await pause(800);
  await ctx.close();
  const webm = readdirSync(dir).find((f) => f.endsWith(".webm"));
  // 3. Audio: each line padded to its scene length, then joined.
  const inputs = lines.flatMap((l) => ["-i", l.file]);
  const filt = lines.map((l, i) => `[${i}:a]apad=whole_dur=${(marks[i].end - marks[i].start).toFixed(3)}[a${i}]`).join(";") +
    ";" + lines.map((_, i) => `[a${i}]`).join("") + `concat=n=${lines.length}:v=0:a=1[out]`;
  const audio = path.join(dir, "voice.wav");
  execFileSync("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", filt, "-map", "[out]", audio]);
  // 4. Captions.
  const ass = path.join(dir, "captions.ass");
  writeAss(ass, v.scenes.flatMap((s, i) => captionChunks(s.say, marks[i].start, lines[i].dur)));
  // 5. Final MP4.
  mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, `${v.id}.mp4`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", path.join(dir, webm), "-i", audio, "-vf", `scale=1080:1920:flags=lanczos,ass=${ass},fps=30`, "-c:v", "libx264",
    "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out]);
  console.log(`✓ ${out} (${ffprobeDur(out).toFixed(1)} s)`);
}

if (!PIPER || !VOICE) throw new Error("Set PIPER and PIPER_VOICE (see the top of this file).");
const only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
for (const v of VIDEOS) if (!only.length || only.includes(v.id)) {
  try { await record(browser, v); } catch (e) { console.log(`✗ ${v.id}: ${e.message.split("\n")[0]}`); }
}
await browser.close();
