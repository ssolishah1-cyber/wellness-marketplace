// Records the narrated documentation videos (landscape 1920×1080, captions burned in):
// architecture, code, database, the user app, the admin panel, and operations.
//
// Same requirements as scripts/demo-videos.mjs: a demo-mode site on BASE_URL
// (npm run build:site && node scripts/serve-site.mjs), ffmpeg with libass, Chromium, Piper.
//   PIPER=... PIPER_VOICE=... node scripts/docs-videos.mjs [video-id ...]
// Output: demo-videos/docs/<id>.mp4

import { chromium } from "playwright-core";
import { execFileSync, spawnSync } from "child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "fs";
import path from "path";

const BASE = process.env.BASE_URL || "http://localhost:5050";
const SITE_DIR = process.env.SITE_DIR || "dist-site";
const PIPER = process.env.PIPER;
const VOICE = process.env.PIPER_VOICE;
const OUT = path.resolve("demo-videos/docs");
const WORK = path.resolve("demo-videos/.work-docs");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- stage page: slides on the left, the live app on the right ----------
const STAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #f1f5f0; color: #13241b; font-family: "DejaVu Sans", system-ui, sans-serif; }
#bar { height: 64px; background: linear-gradient(90deg,#13603a,#1c7a4b); color: #fff; display: flex; align-items: center; gap: 18px; padding: 0 44px; font-size: 22px; }
#bar b { letter-spacing: .14em; } #bar span { opacity: .85; }
#main { position: absolute; top: 64px; left: 0; right: 0; bottom: 0; padding: 40px 60px 150px; }
#text { position: absolute; left: 60px; top: 40px; bottom: 150px; overflow: hidden; }
h1 { font-size: 50px; line-height: 1.12; margin: 0 0 26px; }
ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 18px; }
li { font-size: 30px; line-height: 1.35; padding-left: 40px; position: relative; opacity: 0; animation: in .6s ease-out forwards; }
li::before { content: ""; position: absolute; left: 4px; top: 15px; width: 14px; height: 14px; border-radius: 50%; background: #2e9a63; }
@keyframes in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
#content { margin-top: 6px; font-size: 26px; animation: in .6s ease-out both; }
#phone { position: absolute; right: 70px; top: 34px; border-radius: 34px; border: 12px solid #13241b; background: #fff; box-shadow: 0 30px 70px rgba(0,0,0,.25); overflow: hidden; display: none; }
#phone.desktop { border-radius: 16px; border-width: 8px; }
#phone iframe { border: 0; display: block; }
.title-card { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; background: linear-gradient(160deg,#1c7a4b,#0b3a23); color: #fff; }
.title-card .k { font-size: 26px; letter-spacing: .25em; opacity: .8; font-weight: 700; }
.title-card .t { font-size: 76px; font-weight: 800; margin: 22px 0; }
.title-card .s { font-size: 32px; opacity: .85; }
pre.code { background: #0f1d16; color: #d8f3e3; border-radius: 16px; padding: 22px 26px; font: 21px/1.5 "DejaVu Sans Mono", monospace; margin: 0; overflow: hidden; white-space: pre; }
pre.code .n { color: #5e7a6b; display: inline-block; width: 52px; user-select: none; }
pre.code .c { color: #7fa38f; } pre.code .s { color: #f5c06b; } pre.code .k { color: #7cc4ff; }
.file { font: 22px "DejaVu Sans Mono", monospace; color: #43554b; margin-bottom: 12px; }
table.t { border-collapse: collapse; width: 100%; font-size: 24px; background: #fff; border-radius: 14px; overflow: hidden; }
table.t th { background: #1c7a4b; color: #fff; text-align: left; padding: 12px 18px; font-size: 22px; }
table.t td { padding: 11px 18px; border-top: 1px solid #d8e2d9; vertical-align: top; }
table.t td:first-child { font-weight: 700; white-space: nowrap; }
.grid { display: grid; gap: 22px; }
.box { background: #fff; border: 2px solid #d8e2d9; border-radius: 18px; padding: 18px 22px; }
.box h3 { margin: 0 0 8px; font-size: 27px; color: #13603a; }
.box p, .box div { margin: 0; font-size: 22px; line-height: 1.4; color: #43554b; }
.box.hl { border-color: #1c7a4b; background: #eef8f1; }
.arrow { display: grid; place-items: center; font-size: 46px; color: #1c7a4b; font-weight: 800; }
.pill { display: inline-block; background: #e8eee7; border-radius: 999px; padding: 4px 14px; margin: 4px 6px 4px 0; font: 20px "DejaVu Sans Mono", monospace; }
</style></head><body>
<div id="bar"><b>FITOLOGIKA</b><span id="series">Documentation</span></div>
<div id="main"><div id="text"></div></div>
<div id="phone"><iframe id="app"></iframe></div>
<script>
window.setScene = (s) => {
  const text = document.getElementById("text"), phone = document.getElementById("phone");
  document.querySelector(".title-card")?.remove();
  if (s.titleCard) {
    const d = document.createElement("div"); d.className = "title-card";
    d.innerHTML = '<div><div class="k">' + s.titleCard.kicker + '</div><div class="t">' + s.titleCard.title + '</div><div class="s">' + s.titleCard.sub + '</div></div>';
    document.body.appendChild(d); return;
  }
  phone.style.display = s.phone ? "block" : "none";
  text.style.right = s.phone ? (s.phone.w + 150) + "px" : "60px";
  const step = s.dur * 0.75 / Math.max(1, (s.bullets || []).length);
  text.innerHTML = (s.title ? "<h1>" + s.title + "</h1>" : "") +
    (s.bullets ? "<ul>" + s.bullets.map((b, i) => '<li style="animation-delay:' + (0.3 + i * step).toFixed(2) + 's">' + b + "</li>").join("") + "</ul>" : "") +
    (s.html ? '<div id="content">' + s.html + "</div>" : "");
};
window.setPhone = (w, h, desktop) => {
  const phone = document.getElementById("phone"), f = document.getElementById("app");
  f.width = w; f.height = h; phone.className = desktop ? "desktop" : "";
};
</script></body></html>`;

// ---------- slide content helpers ----------
const box = (title, body, hl = false) => `<div class="box${hl ? " hl" : ""}"><h3>${title}</h3><p>${body}</p></div>`;
const table = (head, rows) => `<table class="t"><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
const pills = (xs) => xs.map((x) => `<span class="pill">${x}</span>`).join("");

function highlight(line) {
  let s = esc(line);
  if (/^\s*(\/\/|--)/.test(line)) return `<span class="c">${s}</span>`;
  s = s.replace(/(&quot;|"|'|`)([^"'`]*?)\1/g, '<span class="s">$1$2$1</span>');
  return s.replace(/\b(export|const|function|return|import|from|create|policy|table|on|for|using|with|check|select|insert|update|where|and|or|not|if|else|async|await|interface|type)\b/g, '<span class="k">$1</span>');
}
/** Shows `count` lines of a project file starting at the first line containing `anchor`. */
function code(file, anchor, count) {
  const lines = readFileSync(file, "utf8").split("\n");
  const start = Math.max(0, lines.findIndex((l) => l.includes(anchor)));
  const body = lines.slice(start, start + count).map((l, i) => `<span class="n">${start + i + 1}</span>${highlight(l.length > 110 ? l.slice(0, 108) + " …" : l)}`).join("\n");
  return `<div class="file">${file}</div><pre class="code">${body}</pre>`;
}

// ---------- the videos ----------
const PHONE = { w: 460, h: 818 };
const DESKTOP = { w: 1150, h: 790, desktop: true };

const VIDEOS = [
  {
    id: "1-big-picture", series: "Documentation · Part 1 of 6 · The big picture",
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 1", title: "The big picture", sub: "What the app is, the services it runs on, and who owns what" },
        say: "This is the Fitologika documentation series. In part one, you'll see the big picture: what Fitologika is, the services it runs on, who owns each account, and how a change goes from an idea to the app on people's phones." },
      { title: "What Fitologika is", bullets: [
          "<b>The user app:</b> nutrition, workouts, health-focus guides, articles and the Wellness Market",
          "<b>The admin panel:</b> inside the same app, visible only to admins and reviewers",
          "<b>One code base, two places:</b> a website at <b>/app</b>, and the iPhone and Android apps",
        ], say: "Fitologika is one app with three parts. First, the user app: nutrition tracking, workouts, health-focus guides, articles, and the Wellness Market. Second, the admin panel. It lives inside the same app, and only appears for people with the admin or reviewer role. Third, the same code runs in two places: as a website, and as the iPhone and Android apps. When we change the code once, every version gets the change." },
      { title: "How the pieces connect", html: `<div class="grid" style="grid-template-columns:1fr 90px 1fr 90px 1fr;align-items:center">
          ${box("GitHub", "The code. One repository holds the app, the database scripts and these docs.")}
          <div class="arrow">→</div>
          <div class="grid">${box("Vercel", "Builds and hosts the website at /app. Updates itself about two minutes after a change.")}${box("Codemagic", "Builds the iPhone app in the cloud and uploads it to Apple. No Mac needed.")}</div>
          <div class="arrow">→</div>
          <div class="grid">${box("Website", "Works in any browser.")}${box("App Store / Google Play", "Apple reviews each version before release.")}</div>
        </div>
        <div style="margin-top:26px">${box("Supabase: the engine behind everything", "Database, sign-in and passwords, image storage, and small server functions. Every screen reads and writes its data here, directly and securely.", true)}</div>`,
        say: "Here's how the pieces connect. The code lives on GitHub. From there, Vercel builds and hosts the website, and updates it automatically about two minutes after every change. Codemagic builds the iPhone app in the cloud and uploads it to Apple, where each version is reviewed before release. Behind all of them sits Supabase, the engine. It's the database, the sign-in system with passwords and email confirmation, the image storage, and a couple of small server functions. Every screen in the app reads and writes its data from Supabase." },
      { title: "Supporting services", bullets: [
          "<b>Exercise library:</b> 180+ exercises with steps, written in-house and built into the app",
          "<b>Email:</b> Supabase's built-in email today; <b>Resend</b> recommended for real volume",
          "<b>Payments:</b> Apple and Google subscriptions through <b>RevenueCat</b>, built but switched off",
          "<b>Partners:</b> TriggerMD, XIMMD and others link out from the Market",
        ], say: "A few supporting services complete the picture. The exercise library, with more than one hundred and eighty exercises written in-house, is built into the app, so there's no outside service to pay for or depend on. Emails, like sign-up confirmations and password resets, currently go through Supabase's built-in email, which only sends a few messages an hour. Connecting Resend fixes that before launch. Subscriptions use Apple and Google payments through a service called RevenueCat. That part is built, but switched off until the plans are approved. And the Market links out to partners such as TriggerMD and XIMMD." },
      { title: "Accounts and owners", html: table(["Service", "What it's for", "Account"], [
          ["GitHub", "The code", "ssolishah1-cyber / wellness-marketplace (transfer to Ben)"],
          ["Vercel", "Website hosting", "Team: wellness-jumpstart"],
          ["Supabase", "Database, sign-in, storage", "Organization POWERVATE LLC, project wellness-jumpstart (Pro)"],
          ["Codemagic", "Phone app builds", "Soli's account (move to Ben)"],
          ["Apple Developer", "App Store", "Love Angel Healthcare LLC"],
          ["Google Play", "Android", "Not set up yet"],
          ["RevenueCat · Resend", "Payments · email", "Not set up yet"],
        ]), say: "These are the accounts behind Fitologika. The code is on GitHub, and should be transferred to Ben's own account. The website is on Vercel, in the Wellness Jumpstart team. The database is on Supabase, in the POWERVATE organization on the Pro plan. Phone builds run on Codemagic. The App Store account belongs to Love Angel Healthcare LLC. Google Play, RevenueCat and Resend are still to be set up. The handover document in the docs folder explains how to move every account into Ben's name, while keeping Soli as a team member." },
      { title: "How a change goes live", bullets: [
          "<b>1.</b> The code changes on GitHub (the main branch)",
          "<b>2.</b> Vercel rebuilds the website automatically, about 2 minutes",
          "<b>3.</b> Database changes are numbered scripts, run once in Supabase",
          "<b>4.</b> Phone apps: start a Codemagic build, test in TestFlight, submit to Apple, release",
        ], say: "Here's how a change goes live. First, the code is changed and saved to the main branch on GitHub. Second, Vercel notices and rebuilds the website automatically, in about two minutes. Third, if the change needs the database, it comes as a numbered script that's run once in the Supabase SQL editor. Fourth, for the phone apps, you start a build in Codemagic, test it on your phone through TestFlight, submit it to Apple, and release it once it's approved." },
      { title: "Security and privacy", bullets: [
          "Every one of the <b>22 database tables</b> has row-level security switched on",
          "People only ever see <b>their own</b> meals, weight, workouts and health focus",
          "Admins can open a client's record to help them; <b>every view is logged</b>",
          "Reviewers handle the Market only, with no client data",
          "Only the <b>public</b> key is in the app; the build refuses a secret key",
        ], say: "Security is built into the database itself, not just the screens. Every one of the twenty two tables has row level security switched on, so people only ever see their own meals, weight, workouts and health focus. Admins can open a client's record to support them, and every one of those views is written to an activity log. Reviewers handle the Market only, and never see client data. The app only contains the public database key, and the build stops if anyone accidentally puts a secret key in its place. Health data is never used for ads or to rank the Market." },
      { title: "What about GoHighLevel?", bullets: [
          "<b>Fitologika is not connected to GoHighLevel today.</b> No GHL workflows or automations run for it",
          "Clients, roles, articles, Market and subscriptions all run in Supabase and the admin panel",
          "If wanted: a Supabase webhook can send new sign-ups or Market questions to a GHL inbound webhook",
          "GHL automations (emails, SMS, pipelines) then start from those events",
        ], say: "A common question: what about GoHighLevel? Fitologika is not connected to GoHighLevel today. There are no GHL workflows or automations running for it. Clients, roles, articles, the Market and subscriptions all run in Supabase and the admin panel. If you want GHL in the loop, it can be added cleanly. Supabase can send an event, for example a new sign-up or a question to a provider, to a GHL inbound webhook. From there, your GHL automations, like emails, text messages or pipelines, take over." },
      { title: "Where to find everything", bullets: [
          "<b>docs/HANDOVER.md:</b> accounts, ownership transfer, keys",
          "<b>docs/ADMIN_GUIDE.md:</b> running the admin panel and ads",
          "<b>docs/APP_STORE_LAUNCH.md:</b> builds, store listing, subscriptions setup",
          "<b>docs/EXTENDING.md:</b> adding features safely",
          "Parts 2 to 6: the code, the database, the user app, the admin panel, running the app",
        ], say: "Everything in this series is also written down in the docs folder of the code. The handover document covers accounts and ownership. The admin guide covers running the admin panel. The App Store launch guide covers builds, the store listing and subscriptions. And the extending guide explains how to add features safely. The next videos go deeper: part two, the code; part three, the database; part four, the user app screen by screen; part five, the admin panel tab by tab; and part six, running and releasing the app." },
    ],
  },
  {
    id: "2-the-code", series: "Documentation · Part 2 of 6 · The code",
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 2", title: "The code", sub: "How the app is built, folder by folder" },
        say: "In part two, we'll open the code: the tools it's built with, how the folders are organized, and where each feature lives." },
      { title: "Built with", bullets: [
          "<b>TypeScript and React:</b> every screen is a React component",
          "<b>Vite:</b> turns the code into the website and the phone app files",
          "<b>Tailwind CSS:</b> styling and the green Fitologika look",
          "<b>React Query:</b> loads data from the database and keeps it fresh",
          "<b>Capacitor:</b> wraps the web app as iPhone and Android apps, with reminders, sharing and vibration",
          "<b>Vitest and Playwright:</b> automated tests",
        ], say: "Fitologika is written in TypeScript, using React for the screens. Vite turns the code into the website and the phone app files. Tailwind handles the styling. React Query loads data from the database and keeps it up to date on screen. Capacitor wraps the same web app as real iPhone and Android apps, and adds phone features such as reminders, the share sheet, and vibration on taps. And Vitest and Playwright run the automated tests." },
      { title: "The folders", html: `<pre class="code">${esc(`wellness-marketplace/
├── src/
│   ├── pages/          every screen (Home, Meals, Fitness, Market, Profile…)
│   │   └── admin/      the admin panel tabs
│   ├── components/     shared building blocks (cards, charts, forms, locks)
│   ├── lib/            the logic and data: plans, workouts, health guides, admin
│   └── integrations/   the connection to Supabase
├── supabase/
│   ├── migrations/     the database, as numbered scripts 001 to 012
│   └── functions/      small server functions (emails, payments)
├── ios/  android/      the phone app projects (Capacitor)
├── public/             icons, app manifest, the exercise library
├── scripts/  tests/  docs/
└── app.config.json  codemagic.yaml  vercel.json`)}</pre>`,
        say: "Here's the layout. The src folder holds the app. Inside it, pages has one file per screen, and pages slash admin holds the admin panel tabs. Components are the shared building blocks, like cards, charts and forms. Lib holds the logic and data: plans and prices, workouts, health guides, and the admin functions. Next to src, the supabase folder holds the database as numbered scripts, plus the small server functions. The ios and android folders are the phone app projects. Public holds icons and the exercise library. And at the top are three settings files: app config, codemagic, and vercel." },
      { title: "Screens and locks", html: code("src/App.tsx", '<Route path="/" element', 22),
        say: "This file, App dot tsx, is the map of the app. Each line is one screen and its web address: Home, Meals, Progress, Profile, Fitness, Learn, the Market, and the admin panel. Notice the word Gate. It locks a screen to the plan that includes it: Meals and Progress need nutrition, the workout screens need fitness, and Learn and the guides need education. While payments are switched off, every gate is open." },
      { title: "The data layer, and demo mode", html: code("src/lib/api.ts", "export interface MarketApi", 20),
        say: "Screens never talk to the database directly. They call a small set of functions, like this Market list here: list categories, list published listings, record a click, send an inquiry. Each list has two versions. The real one talks to Supabase. The demo one keeps sample data in memory, and follows the same rules. When the app has no database keys, it runs in demo mode automatically. That's what the demo videos and the automated tests use, so nobody's real data is ever touched." },
      { title: "Connecting to the database", html: code("src/integrations/supabase/client.ts", "const url", 19),
        say: "This is the connection to Supabase. It uses two public values: the project address and the publishable key. On phones, the sign-in session is stored in the app's own secure storage, and links from emails, like confirming an account, open straight back into the app. If the two values are missing, the app switches to demo mode." },
      { title: "A safety check in the build", html: code("vite.config.ts", "function assertPublicKey", 14),
        say: "Here's a safety net. When the app is built, this check looks at the database key. If someone pastes a secret key, or the service role key, where the public key belongs, the build stops with a clear error. Secret keys can never end up inside the app." },
      { title: "Where each feature lives", html: table(["Feature", "Main files"], [
          ["Nutrition", "pages/HomePage, MealsPage, ProgressPage · lib/nutrition/"],
          ["Health guides", "lib/nutrition/health.ts · pages/ConditionPage"],
          ["Fitness", "lib/fitness.ts, quickWorkout.ts, exerciseDb.ts · public/exercises.json"],
          ["Learn", "lib/articles.ts · pages/LearnPage"],
          ["Market and ads", "pages/MarketHome, CategoryPage, ListingPage, VendorPortal · components/ads"],
          ["Admin panel", "pages/admin/* · lib/admin.ts"],
          ["Plans and payments", "lib/plans.ts, access.ts, purchases.ts · pages/PlansPage"],
          ["Phone features", "lib/native.ts (reminders, sharing, links)"],
        ]), say: "This table maps each feature to its files. Nutrition is the Home, Meals and Progress pages, with the logic in lib slash nutrition. The health guides are in health dot ts. Fitness combines the weekly plan, the build-a-workout logic, and the exercise library file. Learn, the Market, the admin panel, plans and payments, and phone features each have their own files too. If you ever need to change something, this tells you where to look." },
      { title: "Example: plans and prices", html: code("src/lib/plans.ts", "export const PLANS", 26),
        say: "Here's an example. All plans and prices are in one file: plans dot ts. Starter at nine ninety nine, Visionary at nineteen ninety nine, and Max at twenty nine ninety nine, with what each includes. Below them, the three, six and twelve month discounts, and a function that rounds discounted totals up to a store price ending in ninety nine cents. To change a price, change it here, and in App Store Connect." },
      { title: "Example: workout safety rules", html: code("src/lib/exerciseDb.ts", "export function exerciseFit", 26),
        say: "And here are the workout safety rules. For each exercise, this decides whether it suits the person, and how well. Gym machines are excluded for people who train at home. Beginners only get beginner moves. High impact jumping is removed for beginners, and for the blood pressure and gut comfort focuses. Static holds are removed for blood pressure. Then each health focus moves the most helpful exercises to the top." },
      { title: "The settings files", bullets: [
          "<b>app.config.json:</b> app name Fitologika, app ID com.fitologika.app, company Love Angel Healthcare LLC",
          "<b>codemagic.yaml:</b> the iPhone and Android build steps",
          "<b>vercel.json:</b> website build, security headers, and /app routing",
          "<b>capacitor.config.ts:</b> phone app settings like the launch screen",
        ], say: "Four settings files control the build. App config holds the app's name, its permanent app ID, and the company shown in the privacy policy. Codemagic dot yaml lists the steps for building the iPhone and Android apps. Vercel dot json controls the website build and its security settings. And capacitor config holds phone app settings, such as the launch screen." },
      { title: "Tests", bullets: [
          "<b>84 automated tests</b> check prices, locks, workouts, health guides, ads, admin and privacy rules",
          "<b>Browser tests</b> click through the real app: setup, meals, Market, admin, ads, articles",
          "Run them with <b>npm test</b>; Codemagic runs them before every phone build",
        ], say: "The code is protected by tests. Eighty four automated tests check prices, plan locks, workout rules, health guides, ads, admin permissions and privacy rules. Browser tests click through the real app, from setup to meals, the Market, the admin panel, ads and articles. Codemagic runs the tests before every phone build, so a broken change never reaches the App Store." },
      { title: "Making a change safely", bullets: [
          "Describe the change to Claude in this project, with screenshots if helpful",
          "Claude edits the code, runs the tests, and saves it to GitHub",
          "The website updates itself; for phones, run a new Codemagic build",
          "Recipes for common changes: <b>docs/EXTENDING.md</b>",
        ], say: "So how do you change something? The easiest way is to open this project with Claude and describe the change in plain words, with a screenshot if it helps. Claude edits the code, runs the tests, and saves the change to GitHub. The website updates itself, and for the phone apps you start a new Codemagic build. Recipes for common changes, like adding a health focus or a new ad type, are in the extending guide." },
    ],
  },
  {
    id: "3-the-database", series: "Documentation · Part 3 of 6 · The database",
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 3", title: "The database", sub: "Supabase: tables, security, functions and how to look inside" },
        say: "In part three, we'll look inside the database: what Supabase provides, every table, how security works, and how to look at the data yourself." },
      { title: "What Supabase provides", bullets: [
          "<b>Database:</b> Postgres, with 22 tables",
          "<b>Authentication:</b> accounts, passwords, email confirmation and password resets",
          "<b>Storage:</b> the marketplace-images folder for listing photos and logos",
          "<b>Functions:</b> notify-inquiry (emails) and revenuecat-webhook (payments)",
          "<b>Pro plan:</b> never pauses, with daily backups",
        ], say: "Supabase provides five things. A Postgres database with twenty two tables. Authentication: accounts, passwords, email confirmation and password resets. Storage, where listing photos and brand logos are kept. Two small server functions: one to email a business when someone asks a question, and one to receive payment updates from RevenueCat. And it's on the Pro plan, so the project never pauses, and it's backed up every day." },
      { title: "The 22 tables", html: `<div class="grid" style="grid-template-columns:1fr 1fr 1fr">
          ${box("People and access", pills(["profiles", "user_roles", "role_invites", "admin_audit_log"]))}
          ${box("Nutrition and fitness", pills(["food_entries", "water_logs", "weight_logs", "workout_logs"]))}
          ${box("Content", pills(["articles", "article_stats"]))}
          ${box("The Market", pills(["marketplace_categories", "marketplace_brands", "marketplace_vendors", "marketplace_listings", "marketplace_reviews", "marketplace_clicks", "marketplace_inquiries"]))}
          ${box("Ads", pills(["marketplace_ads", "marketplace_ad_stats"]))}
          ${box("Business", pills(["subscriptions", "book_claims", "app_settings"]))}
        </div>`,
        say: "Here are all twenty two tables, in six groups. People and access: profiles, roles, invitations, and the admin activity log. Nutrition and fitness: food, water, weight and workout logs. Content: articles and their read counts. The Market: categories, brands, businesses, listings, the review history, click counts, and questions sent to providers. Ads and their statistics. And the business side: subscriptions, free book requests, and app settings, which holds the payments switch." },
      { title: "A person's profile", bullets: [
          "Name and daily targets: calories, protein, carbs, fat, water",
          "Start and goal weight (stored in kilograms, shown in pounds)",
          "Health focus, plus the date they gave consent",
          "Food preferences; fitness level, home or gym, days per week",
          "Setup finished date; weekly email choice",
        ], say: "Each person has one profile row. It holds their name and daily targets for calories, protein, carbs, fat and water. Their start and goal weight, which are stored in kilograms and shown in pounds. Their health focus, with the date they gave consent, because a health focus can only be saved with consent. Their food preferences, fitness level, home or gym, and training days. A profile is created automatically the moment someone signs up." },
      { title: "Security: row-level rules", html: code("supabase/migrations/003_nutrition.sql", 'create policy "own profile"', 9) +
          `<p style="margin-top:20px;font-size:26px">Each rule says who may read or change each row. <b>user_id = auth.uid()</b> means "only the signed-in owner".</p>`,
        say: "Security lives in the database as row level rules. Here's what they look like. Each rule says who may read or change a row. user id equals auth dot uid means: only the person who owns this row, signed in as themselves. So even if someone found the public key, they couldn't read anyone else's data. Signed-out visitors get nothing at all." },
      { title: "Roles and staff", bullets: [
          "<b>admin:</b> everything, including client records, roles and payments",
          "<b>reviewer:</b> the Market only (listings, ads, articles), never client data",
          "Roles live in <b>user_roles</b>; give them in Admin → Clients & roles",
          "Invites by email wait in <b>role_invites</b> until that person signs up and confirms",
          "Role changes and client views are written to <b>admin_audit_log</b>",
        ], say: "There are two staff roles. Admins can do everything, including opening client records, changing roles, and the payments switch. Reviewers handle the Market, ads and articles, and never see client data. Roles are stored in the user roles table, and you give them in the admin panel. If you invite an email that hasn't signed up yet, the invite waits until that person signs up and confirms their email, and then the role is applied automatically. Every role change and every client view is recorded in the activity log." },
      { title: "How the Market protects itself", bullets: [
          "Listing statuses: <b>draft → pending review → approved / published</b>, or rejected, expired",
          "Businesses can only save drafts or send for review, never publish",
          "Editing a live listing sends it back to review automatically",
          "Every status change is logged in <b>marketplace_reviews</b>",
          "Clicks and ad views are anonymous daily totals",
        ], say: "The Market has rules built into the database too. A listing moves from draft, to pending review, to approved or published, or it can be rejected or expire. Businesses can only save drafts or send them for review. They can never publish themselves. If a business edits a listing that's already live, it automatically goes back to review. Every status change is logged. And clicks and ad views are stored only as anonymous daily totals." },
      { title: "Database functions", html: table(["Function", "What it does"], [
          ["delete_my_account", "Deletes a person's account and all their data"],
          ["admin_app_stats · admin_list_users", "Admin overview totals and the client list"],
          ["admin_client_detail", "A client's full record (logged every time)"],
          ["admin_invite · admin_set_role", "Give or remove admin and reviewer roles"],
          ["admin_set_subscription · admin_subscription_stats", "Free plans; subscribers and commission"],
          ["list_live_ads · record_ad_event", "Ads to show; anonymous views and clicks"],
          ["record_article_read · record_marketplace_click", "Anonymous read and click counts"],
        ]), say: "Some actions run as functions inside the database, so their rules can't be bypassed. Delete my account removes a person and all their data. The admin functions provide the overview, the client list, a client's full record, which is logged every time, and roles and free plans. Every admin function checks that the caller really is an admin before doing anything. Others count ad views, clicks and article reads, anonymously." },
      { title: "Migrations: the database as scripts", html: table(["Script", "What it added"], [
          ["001–002", "The Market, roles, image storage, link checks"],
          ["003–005", "Nutrition tables, setup flag, account deletion"],
          ["006–007", "Health focus, workouts, the admin panel"],
          ["008–009", "Ads, client records, more health focuses, starter resources"],
          ["010–012", "Invites, articles, Market tidy-up, subscriptions"],
        ]) + `<p style="margin-top:18px;font-size:25px"><b>setup_all.sql</b> = all of them in one, for a brand-new project. New changes are always a <b>new numbered file</b>; old ones are never edited.</p>`,
        say: "The whole database is described by twelve numbered scripts, called migrations. The first ones set up the Market and roles, then nutrition, then health focus and workouts, then the admin panel, ads, articles, and finally subscriptions. Setup all dot sql combines all of them, to create a brand-new copy of the database, for example for a white label client. The golden rule: a change is always a new numbered file. Scripts that have already run are never edited." },
      { title: "Looking at the data yourself", bullets: [
          "<b>Table Editor:</b> browse any table like a spreadsheet",
          "<b>SQL Editor:</b> run the update scripts",
          "<b>Authentication → Users:</b> see accounts, add a user, send a password reset",
          "<b>Storage:</b> listing images · <b>Logs:</b> errors · <b>Backups:</b> daily restore points",
          "Changing data directly skips the app's checks, so prefer the admin panel",
        ], say: "To look inside, open the Supabase dashboard. The Table Editor shows any table like a spreadsheet. The SQL Editor is where update scripts are run. Authentication, Users, shows every account, and lets you add a user or send a password reset. Storage holds listing images, Logs show errors, and Backups hold the daily restore points. One caution: changing data directly in the dashboard skips the app's checks, so use the admin panel whenever you can." },
      { title: "Keys and settings", bullets: [
          "<b>Project URL and publishable key:</b> public, set in Vercel and Codemagic",
          "<b>Secret and service-role keys:</b> stay in Supabase, never shared or pasted",
          "<b>Auth → URL configuration:</b> the website address and com.fitologika.app://** for the phone app",
          "<b>Auth → SMTP:</b> connect Resend for reliable email",
        ], say: "Finally, keys and settings. The project address and the publishable key are public. They're set in Vercel and Codemagic, and are safe inside the app. The secret and service role keys stay in Supabase, and are never pasted anywhere else. In authentication settings, the URL configuration lists the website and the phone app's link, so emails open the right place. And the SMTP setting is where Resend gets connected for reliable email." },
    ],
  },
  {
    id: "4-the-user-app", series: "Documentation · Part 4 of 6 · The user app", persona: "member", frame: PHONE,
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 4", title: "The user app", sub: "Every screen, step by step" },
        say: "In part four, we'll walk through the user app, screen by screen, the way a client uses it." },
      { title: "Signing up", bullets: [
          "Sign up at <b>/app/signup</b>: email, password, 18+ and terms",
          "A confirmation email opens the app",
          "Then a 5-step setup: about you, goal, health and food, fitness, targets",
        ], app: async (f) => { await appGo(f, "/welcome"); },
        say: "A new client signs up with their email and a password, confirms they're over eighteen and accept the terms, and confirms their email with one tap. Then a five step setup asks about them: name, age, height and weight; their goal and activity level; their health focus and food preferences; their fitness level; and finally it suggests daily targets they can adjust." },
      { title: "Home", bullets: [
          "Calorie ring with protein, carbs and fat",
          "Nutrition coach: one tip from today's log, never sponsored",
          "For you: a tip for each health focus",
        ], app: async (f) => { await tapIn(f.locator('nav a[href="/app"]').last()); await pause(900); },
        say: "Home is the daily dashboard. The calorie ring shows what's been eaten and what's left, with protein, carbs and fat beside it. The nutrition coach gives one practical tip based only on today's log. Below that, For you shows a tip for each health focus the client chose." },
      { title: "Home, continued", bullets: [
          "Water: tap a glass to log it",
          "Today's workout from the weekly plan",
          "The latest article, meal ideas, and the logging streak",
        ], app: async (f, p) => { await scrollFrame(p, 650); await pause(1200); await scrollFrame(p, 1350); },
        say: "Scrolling down: the water tracker, where each tap logs a glass. Today's workout from the weekly plan. The latest article from Learn. Meal ideas that fit the client's diet and health focus, which log in one tap. And the streak of days logged." },
      { title: "Meals", bullets: [
          "Pick any day of the week",
          "Add food: quick picks, or type your own with calories and macros",
          "Remove an item with the bin icon",
        ], app: async (f) => {
          await tapIn(f.locator('nav a[href="/app/meals"]').last()); await pause(900);
          await tapIn(f.getByRole("button", { name: "Add food" }).first());
          await tapIn(f.getByRole("button", { name: "Enter something else" }));
          await typeIn(f.locator("#food-name"), "Turkey sandwich"); await typeIn(f.locator("#food-kcal"), "420");
          await typeIn(f.locator("#food-p"), "28");
          await tapIn(f.getByRole("dialog").getByRole("button", { name: "Add food" }));
        },
        say: "Meals shows each day by breakfast, lunch, snack and dinner. Tap Add food to pick from quick picks, or choose Enter something else to type any food with its calories and macros. Here, a turkey sandwich with four hundred and twenty calories. Any item can be removed with the bin icon, and the week strip at the top moves between days." },
      { title: "Progress", bullets: [
          "Log today's weight in pounds",
          "Weight trend toward the goal",
          "Calories for the last 7 days",
        ], app: async (f, p) => {
          await tapIn(f.locator('nav a[href="/app/progress"]').last()); await pause(900);
          await typeIn(f.locator("#weight"), "179.6"); await tapIn(f.getByRole("button", { name: /Log weight/ }));
          await scrollFrame(p, 700);
        },
        say: "Progress is where clients log their weight, in pounds, and see their trend toward their goal weight, plus their calories for the last seven days compared to their target." },
      { title: "Fitness", bullets: [
          "Build a workout: pick an area and 10, 20 or 30 minutes",
          "★ marks areas recommended for the health focus",
          "Exercises with steps, shuffle and mark as done",
        ], app: async (f) => {
          await tapIn(f.locator('nav a[href="/app/workouts"]').last()); await pause(900);
          const b = f.locator('section[aria-label="Build a workout"]');
          await tapIn(b.getByRole("button", { name: /^Legs/ })); await tapIn(b.getByRole("button", { name: "20 min" }));
          await tapIn(f.getByRole("button", { name: "Start" })); await pause(1500);
          await tapIn(f.locator("ol > li.card button").first()); await pause(1500);
        },
        say: "The Fitness tab starts with Build a workout. The client picks a body area, with a star on areas recommended for their health focus, and a length of ten, twenty or thirty minutes. Fitologika chooses exercises for their level, equipment and health focus. Each one opens to show start and finish photos and step by step instructions. Shuffle gives a new mix, and Mark as done logs the workout." },
      { title: "Weekly plan and library", bullets: [
          "A week of strength, cardio and mobility on the chosen days",
          "Each exercise can be swapped for a similar one",
          "Exercise library: 180+ exercises, search and filters",
        ], app: async (f, p) => {
          await tapIn(f.locator('nav a[href="/app/workouts"]').last()); await pause(900);
          await tapIn(f.locator('section[aria-label="This week"] button:not([aria-label*="Rest day"])').first());
          await scrollFrame(p, 650); await pause(800);
          await tapIn(f.getByRole("link", { name: /Exercise library/ })); await pause(1200);
          await tapIn(f.getByRole("button", { name: "Stretch & mobility" }));
        },
        say: "Below, the weekly plan schedules strength, cardio and mobility on the days the client chose. Each exercise can be swapped for a similar one. The exercise library has more than one hundred and eighty exercises, with search, type and muscle filters, ranked for the client's level and health focus." },
      { title: "Health guides and Learn", bullets: [
          "Guides for 8 health focuses: eat more, go easy on, habits, sources",
          "Meal ideas for each focus",
          "Learn: new articles every Tuesday and Friday",
        ], app: async (f, p) => {
          await appGo(f, "/health/heart_health"); await pause(600); await scrollFrame(p, 500); await pause(900);
          await appGo(f, "/learn"); await pause(600);
        },
        say: "Each health focus has a guide: what to eat more of, what to go easy on, daily habits, meal ideas, and trusted sources. There are eight: blood sugar, blood pressure, gut comfort, focus and energy, stress and sleep, weight loss, heart health, and general wellness. And Learn lists the articles from the care team, with new ones every Tuesday and Friday." },
      { title: "The Wellness Market", bullets: [
          "Partners, ads and categories, always labelled Sponsored",
          "Listings show how it works, eligibility and price",
          "Ask a question (with consent) or visit the partner's website",
        ], app: async (f, p) => {
          await tapIn(f.locator('nav a[href="/app/market"]').last()); await pause(1000);
          await scrollFrame(p, 900); await pause(700);
          await tapIn(f.locator('a[href^="/app/market/listing/"]').first()); await pause(900);
          await scrollFrame(p, 400);
        },
        say: "The Market shows partners, banners and categories, with sponsored items always labelled. A listing explains how it works, who it's for, and the price. From there, clients can visit the partner's website, or ask the provider a question, which is only shared with their consent." },
      { title: "Profile", bullets: [
          "Goals: edit, or recalculate with the setup",
          "Health and preferences; pounds or kilograms",
          "Privacy, reminders (phone app), change password",
          "Download my data · Delete my account · Help, Privacy, Terms",
        ], app: async (f, p) => {
          await tapIn(f.locator('header a[href="/app/profile"]')); await pause(900);
          await scrollFrame(p, 500); await pause(1200); await scrollFrame(p, 1300); await pause(1200); await scrollFrame(p, 2400);
        },
        say: "Profile, from the round button at the top. Here clients edit their goals, or recalculate them with the setup. They change their health focus and preferences, and switch between pounds and kilograms. Privacy shows that the care team can view their logs, and that health data never shapes the Market. In the phone app, reminders for logging and water live here too. And at the bottom: download my data, delete my account, change password, and help, privacy and terms." },
      { title: "Plans", bullets: [
          "Starter $9.99 · Visionary $19.99 · Max $29.99 per month",
          "Save 20%, 40% or 50% with 3, 6 or 12 months",
          "7-day free trial; Max includes a free physical book",
          "Hidden until payments are switched on",
        ], app: async (f) => { await appGo(f, "/plans"); await pause(800); },
        say: "Finally, the plans screen. Starter is nine ninety nine a month, for nutrition or fitness. Visionary, nineteen ninety nine, has both. Max, twenty nine ninety nine, adds the guides and articles, and a free physical copy of Dr. Ben's book. Three, six and twelve months save twenty, forty or fifty percent, and every plan starts with a seven day free trial. This screen stays hidden until payments are switched on in the admin panel." },
    ],
  },
  {
    id: "5-the-admin-panel", series: "Documentation · Part 5 of 6 · The admin panel", persona: "admin", frame: DESKTOP,
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 5", title: "The admin panel", sub: "Every tab, step by step" },
        say: "In part five, we'll go through the admin panel, tab by tab. It works on a computer or a phone. Here it's shown on a computer." },
      { title: "Opening the admin panel", bullets: [
          "Sign in with an admin account; tap <b>Admin</b> at the top",
          "Admins see every tab; reviewers see the Market tabs only",
        ], app: async (f) => { await appGo(f, "/admin"); await pause(800); },
        say: "Sign in with an admin account, and tap Admin at the top of the app. Admins see every tab. Reviewers only see the Market tabs: articles, the review queue, listings, ads, businesses, brands, categories and analytics." },
      { title: "Overview", bullets: [
          "Users, finished setup, active this week",
          "Meals and workouts logged; waiting for review",
          "Sign-ups per day; anonymous health-focus totals (under 5 hidden)",
        ], app: async (f, p) => { await scrollFrame(p, 500); await pause(1200); await scrollFrame(p, 0); },
        say: "The Overview shows the health of the business at a glance: total users and new sign-ups, how many finished setup, how many were active this week, meals and workouts logged, and anything waiting for review. Below, sign-ups per day, and anonymous totals of each health focus. Any total under five is hidden, so nobody can be singled out." },
      { title: "Clients & roles: giving access", bullets: [
          "Enter an email, choose Admin or Reviewer, <b>Give access</b>",
          "Existing accounts get it now; new ones when they sign up",
          "Search clients; download the whole list as a spreadsheet (CSV)",
        ], app: async (f) => {
          await tapIn(f.getByRole("button", { name: "Clients & roles" })); await pause(700);
          await typeIn(f.locator("#invite-email"), "nurse@fitologika.com"); await f.locator("#invite-role").selectOption("reviewer");
          await tapIn(f.getByRole("button", { name: "Give access" })); await pause(800);
        },
        say: "In Clients and roles, give someone access by typing their email, choosing admin or reviewer, and tapping Give access. If they already have an account, they get access straight away. If not, the invite waits until they sign up and confirm their email. Below that, search for any client, and download the whole client list as a spreadsheet." },
      { title: "A client's record", bullets: [
          "30-day totals: days logged, calories, protein, workouts, water",
          "Weight, health focus, food preferences, daily targets",
          "Food log, workouts, questions to providers; download CSV or JSON",
          "<b>Give a free plan</b> to testers or partners · every view is logged",
        ], app: async (f, p) => {
          await tapIn(f.getByRole("button", { name: "Open member@example.com" })); await pause(1000);
          await scrollFrame(p, 600); await pause(1500); await scrollFrame(p, 1300);
        },
        say: "Open a client to see their full record: thirty day totals for days logged, calories, protein, workouts and water; their current, starting and goal weight; their health focus, food preferences and targets; and their food log, workouts and questions to providers. You can download the food log as a spreadsheet, or everything as a file. Give a free plan sets up a plan for testers and partners. Every time an admin opens a record, it's written to the activity log." },
      { title: "Roles and the activity log", bullets: [
          "Tap <b>reviewer</b> or <b>admin</b> on a client to switch the role",
          "You can't remove your own admin role by accident",
          "Activity log: role changes and client views, with dates",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Clients", exact: true })); await pause(700);
          const row = f.locator("div.card > div", { hasText: "priya@example.com" });
          await tapIn(row.getByRole("button", { name: "reviewer", exact: true }));
          await scrollFrame(p, 99999);
        },
        say: "Back in the client list, tap reviewer or admin on anyone to switch their role on or off. You can't remove your own admin role, so the panel can never be locked by mistake. At the bottom, the activity log lists every role change and client view, with the date." },
      { title: "Subscriptions", bullets: [
          "<b>Payments switch:</b> OFF means everything is free",
          "Paying subscribers, free trials, books to ship",
          "Commission this month ($0.50 / $0.75 / $1.00 per paying subscriber)",
          "Price table for every plan and period · free book requests",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Subscriptions", exact: true })); await pause(900); await scrollFrame(p, 600);
        },
        say: "Subscriptions is admin only. At the top, the payments switch. While it's off, everything in the app is free. Switch it on only once the plans are approved in the App Store. Below, paying subscribers, free trials, the commission for the month, and books to ship. The table shows every plan and period with its price. And Max subscribers' free book requests appear here, with a button to mark them shipped." },
      { title: "Articles", bullets: [
          "Planner: the next Tuesdays and Fridays, filled or empty",
          "Write: title, summary, text, cover image, health focus tags",
          "Formatting: blank line = paragraph, ## heading, - bullet, **bold**",
          "Publish now, schedule, or save as draft · read counts",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Articles", exact: true })); await pause(800);
          await tapIn(f.getByRole("button", { name: "New article" }));
          await typeIn(f.locator("#art-title"), "Sleep and your appetite");
          await f.locator("#art-body").fill("Short sleep makes you hungrier the next day.\n\n## Three habits\n- Same bedtime every night\n- No caffeine after 2 pm\n- A lighter dinner");
          await pause(700); await tapIn(f.getByRole("button", { name: "Preview" })); await pause(1200);
          await tapIn(f.getByRole("button", { name: "Save as draft" })); await pause(600);
        },
        say: "Articles has a planner showing the next Tuesdays and Fridays, so you can see which slots are empty. To write one, give it a title, a one line summary, and the text. The formatting is simple: a blank line starts a paragraph, two hash signs make a heading, a dash makes a bullet, and two stars make text bold. Add a cover image and the health focuses it's for, then preview it. Publish now, schedule it for a date, or save it as a draft. Each article shows how many times it's been read." },
      { title: "Review queue", bullets: [
          "New and edited listings from businesses wait here",
          "Tick the review checklist: evidence, pricing, disclosures",
          "<b>Publish</b>, approve for later, request changes, or reject with a reason",
          "Add review notes; full history of every decision",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Review queue" })); await pause(800);
          await tapIn(f.locator("div.card.divide-y > button").first()); await pause(900);
          for (const cb of await f.locator("text=Review checklist").locator("..").locator("input[type=checkbox]").all()) { await cb.check(); await pause(400); }
          await pause(600);
        },
        say: "The review queue holds new and edited listings from businesses. Open one to see everything it says. Tick the review checklist: claims supported by evidence, pricing checked, and disclosures present. Then publish it, approve it for later, request changes, or reject it with a reason the business will see. You can add review notes, and the full history of every decision is kept." },
      { title: "All listings", bullets: [
          "Every listing in every status; filter by status",
          "<b>New listing:</b> add products, services, programs, providers, courses and events yourself",
          "Fields: category, brand, price, link, images, how it works, eligibility, evidence, disclaimer",
          "<b>Expire outdated listings</b> removes ones past their end date",
        ], app: async (f, p) => {
          await tapIn(f.getByRole("button", { name: "All listings" })); await pause(800);
          await tapIn(f.getByRole("button", { name: "New listing" })); await pause(700); await scrollFrame(p, 700); await pause(900); await scrollFrame(p, 1500);
        },
        say: "All listings shows every listing in every status, with a filter. New listing lets you add a product, service, program, provider, course or event yourself. The form covers the category and brand, the price, the link to the partner's site, images, how it works, who it's for, ingredients, shipping and refund details, evidence, and a disclaimer. Expire outdated listings removes any listing past its end date." },
      { title: "Ads", bullets: [
          "Types: featured listing, Market banner, category sponsor",
          "Dates, priority, price, payment status, internal notes",
          "Status: live, scheduled, ended, paused, not showing",
          "Views, clicks and click rate for each ad",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Ads", exact: true })); await pause(800);
          await tapIn(f.getByRole("button", { name: "New ad" })); await pause(800); await scrollFrame(p, 600);
        },
        say: "Ads sells space in the Market. There are three types: a featured listing pinned to the top, a large banner on the Market's front page, and a category sponsor. Each ad has start and end dates, a priority, a price and payment status, and internal notes. The list shows whether each ad is live, scheduled, ended, paused, or not showing, and its views, clicks and click rate, which you can share with the advertiser." },
      { title: "Businesses, brands and categories", bullets: [
          "<b>Vendors:</b> approve or suspend businesses that applied",
          "<b>Brands:</b> new brand, edit, feature, affiliation disclosure",
          "<b>Categories:</b> add, rename, reorder, hide",
          "<b>Market analytics:</b> clicks and questions per listing",
        ], app: async (f, p) => {
          await scrollFrame(p, 0); await tapIn(f.getByRole("button", { name: "Vendors", exact: true })); await pause(900);
          await tapIn(f.getByRole("button", { name: "Brands", exact: true })); await pause(900);
          await tapIn(f.getByRole("button", { name: "Categories", exact: true })); await pause(900);
          await tapIn(f.getByRole("button", { name: /Market analytics/ })); await pause(900);
        },
        say: "Vendors lists the businesses that applied to the Market, to approve or suspend. Brands is where TriggerMD, XIMMD and partner brands are edited, featured, or created, with an affiliation disclosure for brands Ben owns. Categories can be added, renamed, reordered or hidden. And Market analytics shows the clicks and questions for each listing. That's the whole admin panel." },
    ],
  },
  {
    id: "6-running-the-app", series: "Documentation · Part 6 of 6 · Running and releasing",
    scenes: [
      { titleCard: { kicker: "FITOLOGIKA DOCUMENTATION · PART 6", title: "Running and releasing", sub: "Routines, updates, payments, email, security and costs" },
        say: "In the final part, we'll cover running Fitologika day to day: routines, releasing updates, switching on payments, email, security, and costs." },
      { title: "A simple routine", bullets: [
          "<b>Daily:</b> glance at the Overview and the review queue",
          "<b>Tuesday and Friday:</b> publish an article (or schedule a week ahead)",
          "<b>Weekly:</b> ads ending soon, book requests, new businesses",
          "<b>Monthly:</b> subscribers and commission in Subscriptions",
        ], say: "A simple routine keeps things running. Daily, glance at the overview and the review queue. Every Tuesday and Friday, publish an article, or schedule them a week ahead. Weekly, check ads that are ending, free book requests, and new businesses waiting for approval. Monthly, check subscribers and commission in the subscriptions tab." },
      { title: "Releasing an app update", bullets: [
          "<b>1.</b> The change is saved on GitHub (the website updates itself)",
          "<b>2.</b> Codemagic → Start new build → <b>iPhone → TestFlight</b> (about 30 minutes)",
          "<b>3.</b> Test it on your phone in TestFlight",
          "<b>4.</b> App Store Connect → new version → choose the build → Submit",
          "<b>5.</b> When approved: <b>Release This Version</b>",
        ], say: "To release an update to the phone app: first, the change is saved on GitHub, and the website updates itself. Second, in Codemagic, start a new build of iPhone to TestFlight, which takes about thirty minutes. Third, test it on your phone in TestFlight. Fourth, in App Store Connect, add a new version, choose the build, and submit it for review. Fifth, once Apple approves it, release it." },
      { title: "Apple review: what they check", bullets: [
          "The reviewer account must sign in and work",
          "No placeholder text: support email, no Draft banners",
          "Screenshots and description must match the app",
          "If rejected: read the message, fix it, reply or resubmit",
        ], say: "Apple checks a few things that often cause rejections. The reviewer account must sign in and work. There must be no placeholder text, so the support email must be set, and the privacy policy shouldn't say draft. The screenshots and description must match what the app really does. If a version is rejected, read Apple's message, fix the issue, and reply or resubmit." },
      { title: "Switching on payments", bullets: [
          "Ben signs the <b>Paid Applications agreement</b>, with bank and tax details",
          "Create the 16 subscription products in App Store Connect, each with a 1-week free trial",
          "Connect <b>RevenueCat</b>: products, three entitlements, the webhook",
          "Add the RevenueCat key in Codemagic, build, test with a sandbox tester",
          "Admin → Subscriptions → <b>Switch on</b>",
        ], say: "To switch on payments: Ben signs the Paid Applications agreement in App Store Connect, with bank and tax details. Then the sixteen subscription products are created, each with a one week free trial. RevenueCat is connected, with the products, three entitlements called nutrition, fitness and education, and the webhook. The RevenueCat key is added in Codemagic, a new build is tested with a sandbox tester, and finally payments are switched on in the admin panel. Every step is in the App Store launch guide." },
      { title: "Email, access and security", bullets: [
          "<b>Resend:</b> connect it in Supabase → Auth → SMTP before marketing starts",
          "Give and remove access in Admin → Clients & roles",
          "Two-step sign-in on every account: Apple, GitHub, Vercel, Supabase, Codemagic",
          "Never paste keys in chat or email; replace any that leak",
        ], say: "A few housekeeping items. Connect Resend in Supabase's SMTP settings before marketing starts, so every sign-up gets its confirmation email. Give and remove staff access in the admin panel. Turn on two-step sign-in for every account: Apple, GitHub, Vercel, Supabase and Codemagic. And never paste keys into chats or emails. If one leaks, replace it straight away." },
      { title: "Monitoring and backups", bullets: [
          "<b>Supabase:</b> Logs for errors; Backups for daily restore points",
          "<b>Vercel:</b> Deployments shows every website update, and can roll back",
          "<b>App Store Connect:</b> crashes, ratings and reviews",
        ], say: "For monitoring, Supabase logs show database errors, and backups hold daily restore points. Vercel's deployments page shows every website update, and can roll back to an earlier version in one click. And App Store Connect shows crashes, ratings and reviews from users." },
      { title: "Running costs (approximate)", html: table(["Service", "Cost", "Notes"], [
          ["Supabase Pro", "about $25 / month", "Database, sign-in, storage, backups"],
          ["Apple Developer", "$99 / year", "Love Angel Healthcare LLC"],
          ["Google Play", "$25 once", "When Android launches"],
          ["Vercel", "Free or Pro plan", "Website hosting"],
          ["Codemagic", "Free monthly build minutes", "Pay as you go beyond that"],
          ["Resend", "Free tier to start", "Paid plans for higher volume"],
          ["RevenueCat", "Free to start", "Small share of revenue above a threshold"],
        ]) + `<p style="margin-top:16px;font-size:22px;color:#43554b">Prices change; check each service's current pricing page.</p>`,
        say: "Here are the approximate running costs. Supabase Pro is about twenty five dollars a month. The Apple developer account is ninety nine dollars a year, and Google Play is twenty five dollars once. Vercel, Codemagic, Resend and RevenueCat all have free tiers to start, with paid plans as you grow. Prices change, so check each service's current pricing." },
      { title: "Getting help", bullets: [
          "Open this project with Claude and describe what you need, with screenshots",
          "Claude can change the app, run the tests, update the database and re-record these videos",
          "Written guides: the <b>docs</b> folder in the code",
        ], say: "And whenever you need help, open this project with Claude and describe what you need in plain words, with screenshots if helpful. Claude can change the app, run the tests, prepare database updates, and re-record these videos when the app changes. The written guides are in the docs folder. That's the end of the Fitologika documentation series. Thank you for watching." },
    ],
  },
];

// ---------- app helpers (work inside the phone frame) ----------
const appFrame = (p) => p.frames().find((f) => f.url().includes("/app"));
async function appGo(f, route) {
  await f.locator("body").evaluate((_, r) => { location.href = "/app" + r; }, route).catch(() => {});
  await pause(1500);
}
async function scrollFrame(p, y) {
  await appFrame(p)?.evaluate((t) => scrollTo({ top: t, behavior: "smooth" }), y);
  await pause(1000);
}
const tapIn = async (loc) => { await loc.scrollIntoViewIfNeeded(); await pause(300); await loc.click(); await pause(600); };
const typeIn = async (loc, text) => { await loc.click(); await loc.fill(""); await loc.pressSequentially(text, { delay: 50 }); await pause(300); };

const INIT = (persona) => `
  try { localStorage.setItem("market-demo-persona", ${JSON.stringify(persona || "member")}); localStorage.setItem("market-demo-guide-hidden", "1"); } catch {}
  if (location.pathname.startsWith("/app")) {
    addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = \`.bg-slate-900.px-4.py-2.text-xs { display: none !important; } ::-webkit-scrollbar { display: none; }
        .tap-dot { position: fixed; z-index: 99999; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
          background: rgba(28,122,75,.35); border: 3px solid rgba(28,122,75,.85); pointer-events: none; animation: tap .7s ease-out forwards; }
        @keyframes tap { from { transform: scale(.4); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }\`;
      document.head.appendChild(s);
    });
    addEventListener("pointerdown", (e) => {
      const d = document.createElement("div"); d.className = "tap-dot"; d.style.left = e.clientX + "px"; d.style.top = e.clientY + "px";
      document.body.appendChild(d); setTimeout(() => d.remove(), 800);
    }, true);
  }`;

// ---------- audio, captions, assembly ----------
const ffprobeDur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
function speak(text, file) {
  const spoken = text.replace(/\bDr\.\s/g, "Doctor ").replace(/Fitologika/g, "Fito-logika").replace(/\bGHL\b/g, "G H L")
    .replace(/\bCSV\b/g, "C S V").replace(/\bJSON\b/g, "jason").replace(/\bSMTP\b/g, "S M T P");
  const r = spawnSync(PIPER, ["-m", VOICE, "-f", file, "--sentence_silence", "0.3"], { input: spoken });
  if (r.status !== 0) throw new Error("piper failed: " + r.stderr);
  return ffprobeDur(file);
}
const assTime = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}`;
function captionChunks(text, start, dur) {
  const chunks = []; let cur = "";
  for (const w of text.split(" ")) { if ((cur + " " + w).trim().length > 90 && cur) { chunks.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let t = start;
  return chunks.map((c) => { const d = (c.length / total) * dur; const ev = { start: t, end: t + d, text: c }; t += d; return ev; });
}
function writeAss(file, events) {
  writeFileSync(file, `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\n` +
    `Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Cap,DejaVu Sans,38,&H00FFFFFF,&H00FFFFFF,&H00000000,&H9E0B2417,1,0,0,0,100,100,0,0,3,12,0,2,160,160,30,1\n\n[Events]\n` +
    `Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` +
    events.map((e) => `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},Cap,,0,0,0,,${e.text}`).join("\n") + "\n");
}

async function record(browser, v) {
  const dir = path.join(WORK, v.id);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const lines = v.scenes.map((s, i) => { const f = path.join(dir, `line-${i}.wav`); return { file: f, dur: speak(s.say, f) }; });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
  await ctx.addInitScript(INIT(v.persona));
  const p = await ctx.newPage();
  const t0 = Date.now();
  await p.goto(`${BASE}/docs-stage.html`);
  await p.evaluate((s) => { document.getElementById("series").textContent = s; }, v.series);
  if (v.frame) {
    await p.evaluate(({ w, h, desktop }) => window.setPhone(w, h, desktop), v.frame);
    await p.evaluate(() => { document.getElementById("app").src = "/app/"; });
    await pause(2000);
  }
  const marks = [];
  for (const [i, s] of v.scenes.entries()) {
    const start = (Date.now() - t0) / 1000;
    await p.evaluate((sc) => window.setScene(sc), {
      titleCard: s.titleCard, title: s.title, bullets: s.bullets, html: s.html, dur: lines[i].dur,
      phone: s.app ? v.frame : null,
    });
    if (s.app) {
      const f = p.frameLocator("#app");
      try { await s.app(f, p); } catch (e) { console.log(`  ! ${v.id} scene ${i}: ${e.message.split("\n")[0]}`); }
    }
    const left = lines[i].dur + 0.7 - ((Date.now() - t0) / 1000 - start);
    if (left > 0) await pause(left * 1000);
    marks.push({ start, end: (Date.now() - t0) / 1000 });
  }
  await pause(800);
  await ctx.close();
  const webm = readdirSync(dir).find((f) => f.endsWith(".webm"));
  const inputs = lines.flatMap((l) => ["-i", l.file]);
  const filt = lines.map((l, i) => `[${i}:a]apad=whole_dur=${(marks[i].end - marks[i].start).toFixed(3)}[a${i}]`).join(";") +
    ";" + lines.map((_, i) => `[a${i}]`).join("") + `concat=n=${lines.length}:v=0:a=1[out]`;
  const audio = path.join(dir, "voice.wav");
  execFileSync("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", filt, "-map", "[out]", audio]);
  const ass = path.join(dir, "captions.ass");
  writeAss(ass, v.scenes.flatMap((s, i) => captionChunks(s.say, marks[i].start, lines[i].dur)));
  mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, `${v.id}.mp4`);
  // Start the audio where the page first appeared (the recorder starts slightly before t0).
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", path.join(dir, webm), "-i", audio, "-vf", `ass=${ass},fps=30`, "-c:v", "libx264",
    "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out]);
  console.log(`✓ ${out} (${(ffprobeDur(out) / 60).toFixed(1)} min)`);
}

if (!PIPER || !VOICE) throw new Error("Set PIPER and PIPER_VOICE (see the top of this file).");
writeFileSync(path.join(SITE_DIR, "docs-stage.html"), STAGE);
const only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
for (const v of VIDEOS) if (!only.length || only.includes(v.id)) {
  try { await record(browser, v); } catch (e) { console.log(`✗ ${v.id}: ${e.message.split("\n")[0]}`); }
}
await browser.close();
