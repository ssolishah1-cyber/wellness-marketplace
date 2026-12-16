// Turns content/exercises.txt (our own exercise library, written in-house)
// into public/exercises.json, which the app loads.
//   node scripts/build-exercises.mjs
import { readFileSync, writeFileSync } from "fs";

const LEVEL = { b: "beginner", i: "intermediate" };
const TYPE = { s: "strength", c: "cardio", p: "plyometrics", t: "stretching" };
const EQUIPMENT = new Set(["body only", "bands", "dumbbell", "kettlebells", "exercise ball", "medicine ball", "foam roll", "barbell", "cable", "machine", "other"]);
const MUSCLES = new Set(["abdominals", "quadriceps", "hamstrings", "calves", "adductors", "abductors", "glutes", "lower back", "middle back", "lats", "traps", "neck", "chest", "shoulders", "biceps", "triceps", "forearms"]);
const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const slug = (s) => s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const seen = new Set();
const exercises = readFileSync("content/exercises.txt", "utf8").split("\n")
  .filter((l) => l.trim() && !l.startsWith("#"))
  .map((line) => {
    const cols = line.split("|").map((c) => c.trim());
    const fail = (why) => { throw new Error(`${why}: ${line}`); };
    if (cols.length !== 9) fail(`Expected 9 columns, got ${cols.length}`);
    const [name, level, type, equipment, force, mechanic, main, other, steps] = cols;
    const e = {
      id: slug(name), name, level: LEVEL[level], category: TYPE[type], equipment,
      force: force === "-" ? null : force, mechanic: mechanic === "-" ? null : mechanic,
      primaryMuscles: list(main), secondaryMuscles: list(other),
      instructions: steps.split(";").map((s) => s.trim()).filter(Boolean),
    };
    if (!e.level || !e.category) fail("Unknown level or type");
    if (!EQUIPMENT.has(equipment)) fail("Unknown equipment");
    if (![null, "push", "pull", "static"].includes(e.force) || ![null, "compound", "isolation"].includes(e.mechanic)) fail("Unknown force or mechanic");
    if (!e.primaryMuscles.length || [...e.primaryMuscles, ...e.secondaryMuscles].some((m) => !MUSCLES.has(m))) fail("Unknown muscle");
    if (e.instructions.length < 2) fail("Needs at least two steps");
    if (seen.has(e.id)) fail("Duplicate name");
    seen.add(e.id);
    return e;
  })
  .sort((a, b) => a.name.localeCompare(b.name));

writeFileSync("public/exercises.json", JSON.stringify({ source: "fitologika", exercises }));
console.log(`Wrote ${exercises.length} exercises to public/exercises.json`);
