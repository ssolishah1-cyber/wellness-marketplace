// Where the suggested calorie, protein and water targets come from. Apple asks
// health apps to cite the sources of their calculations (guideline 1.4.1).
const SOURCES = [
  { label: "Mifflin-St Jeor equation (calories)", url: "https://pubmed.ncbi.nlm.nih.gov/2305711/" },
  { label: "NIDDK: Weight management", url: "https://www.niddk.nih.gov/health-information/weight-management" },
  { label: "Dietary Guidelines for Americans", url: "https://www.dietaryguidelines.gov/" },
];

export function TargetSources() {
  return (
    <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
      Suggested targets are estimates, not medical advice. Sources:{" "}
      {SOURCES.map((s, i) => (
        <span key={s.url}>{i > 0 && " · "}<a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700">{s.label}</a></span>
      ))}
    </p>
  );
}
