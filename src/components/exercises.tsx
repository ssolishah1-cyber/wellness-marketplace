import { useQuery } from "@tanstack/react-query";
import { Dumbbell, Flower2, HeartPulse, Zap } from "lucide-react";
import { loadExerciseDb, type DbExercise } from "@/lib/exerciseDb";
import { Sheet } from "./nutrition";

export const useExerciseDb = (enabled = true) =>
  useQuery({ queryKey: ["exercise-db"], queryFn: loadExerciseDb, staleTime: Infinity, enabled });

const CATEGORY_ICON = { strength: Dumbbell, cardio: HeartPulse, plyometrics: Zap, stretching: Flower2 };

/** Small decorative tile for the exercise type. */
export function ExerciseIcon({ category, className = "" }: { category: DbExercise["category"]; className?: string }) {
  const Icon = CATEGORY_ICON[category];
  return <span aria-hidden="true" className={`grid place-items-center bg-brand-50 text-brand-700 ${className}`}><Icon className="h-5 w-5" /></span>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ExerciseSheet({ exercise: e, why, onClose }: { exercise: DbExercise; why?: string[]; onClose: () => void }) {
  return (
    <Sheet title={e.name} onClose={onClose}>
      <div className="grid gap-3 text-sm">
        <p className="text-xs text-ink-muted">{cap(e.level)} · {cap(e.category)} · {cap(e.equipment)} · {e.primaryMuscles.map(cap).join(", ")}</p>
        {why && why.length > 0 && <ul className="grid gap-1 rounded-xl bg-brand-50 p-3 text-xs text-brand-700">{why.map((w) => <li key={w}>{w}</li>)}</ul>}
        <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">{e.instructions.map((s) => <li key={s}>{s}</li>)}</ol>
        <p className="text-[11px] text-ink-muted">Start light, breathe out on the effort and stop if anything hurts.</p>
      </div>
    </Sheet>
  );
}

export { cap };
