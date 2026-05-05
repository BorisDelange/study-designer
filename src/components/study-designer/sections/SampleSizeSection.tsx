import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { SampleSizeSection as SampleSizeData } from "@/lib/study-designer/types";
import { Calculator, ChevronDown, ChevronRight } from "lucide-react";

// Standard normal quantile (inverse CDF) — Abramowitz & Stegun approximation
function qnorm(p: number): number {
  if (p <= 0 || p >= 1) return NaN;
  if (p < 0.5) return -qnorm(1 - p);
  const t = Math.sqrt(-2 * Math.log(1 - p));
  const c0 = 2.515517, c1 = 0.802853, c2 = 0.010328;
  const d1 = 1.432788, d2 = 0.189269, d3 = 0.001308;
  return t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
}

type TestType = "two_proportions" | "two_means" | "chi_squared";

function calculateN(test: TestType, alpha: number, power: number, params: Record<string, number>): { perGroup: number; total: number } | null {
  const za = qnorm(1 - alpha / 2);
  const zb = qnorm(power);

  if (test === "two_proportions") {
    const p1 = params.p1 ?? 0;
    const p2 = params.p2 ?? 0;
    if (p1 === p2) return null;
    const pBar = (p1 + p2) / 2;
    const n = Math.ceil(((za * Math.sqrt(2 * pBar * (1 - pBar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2) / ((p1 - p2) ** 2));
    return { perGroup: n, total: n * 2 };
  }

  if (test === "two_means") {
    const d = params.effectSize ?? 0;
    if (d === 0) return null;
    const n = Math.ceil(2 * ((za + zb) / d) ** 2);
    return { perGroup: n, total: n * 2 };
  }

  if (test === "chi_squared") {
    const w = params.effectSize ?? 0;
    if (w === 0) return null;
    const n = Math.ceil(((za + zb) / w) ** 2);
    return { perGroup: n, total: n };
  }

  return null;
}

export default function SampleSizeSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.sampleSize;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  const [calcOpen, setCalcOpen] = useState(false);
  const [testType, setTestType] = useState<TestType>("two_proportions");
  const [alpha, setAlpha] = useState(0.05);
  const [power, setPower] = useState(0.80);
  const [p1, setP1] = useState(0.3);
  const [p2, setP2] = useState(0.5);
  const [effectSize, setEffectSize] = useState(0.5);
  const [result, setResult] = useState<{ perGroup: number; total: number } | null>(null);

  function update(changes: Partial<SampleSizeData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "sampleSize",
      data: { ...data, ...changes },
    });
  }

  function handleCalculate() {
    const params: Record<string, number> = testType === "two_proportions" ? { p1, p2 } : { effectSize };
    setResult(calculateN(testType, alpha, power, params));
  }

  function handleInsert() {
    if (!result) return;
    const testLabel = testType === "two_proportions" ? t("sd.sampleSize.test.twoProportions") : testType === "two_means" ? t("sd.sampleSize.test.twoMeans") : t("sd.sampleSize.test.chiSquared");
    const line = `${testLabel} — α=${alpha}, ${t("sd.sampleSize.power")}=${power * 100}% → N=${result.perGroup} ${t("sd.sampleSize.nPerGroup")}, N=${result.total} ${t("sd.sampleSize.nTotal")}`;
    update({ content: data.content ? data.content + "\n\n" + line : line });
  }

  const testOptions = [
    { value: "two_proportions", label: t("sd.sampleSize.test.twoProportions") },
    { value: "two_means", label: t("sd.sampleSize.test.twoMeans") },
    { value: "chi_squared", label: t("sd.sampleSize.test.chiSquared") },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.sampleSize.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.sampleSize.desc")}</p>
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <MarkdownEditor label={t("sd.sampleSize.contentLabel")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} minRows={8} />
      </div>

      {/* Calculator */}
      {!readOnly && (
        <div className="rounded-lg border border-border bg-card">
          <button
            onClick={() => setCalcOpen(!calcOpen)}
            className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-foreground hover:bg-muted/30 transition-colors"
          >
            <Calculator className="h-4 w-4 text-violet-500" />
            {t("sd.sampleSize.calculator")}
            {calcOpen ? <ChevronDown className="h-3.5 w-3.5 ml-auto text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 ml-auto text-muted-foreground" />}
          </button>

          {calcOpen && (
            <div className="border-t border-border px-4 py-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.testType")}</label>
                  <select
                    value={testType}
                    onChange={(e) => { setTestType(e.target.value as TestType); setResult(null); }}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                  >
                    {testOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.alpha")}</label>
                  <input type="number" step="0.01" min="0.001" max="0.5" value={alpha} onChange={(e) => setAlpha(parseFloat(e.target.value) || 0.05)} className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500" />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.power")}</label>
                  <input type="number" step="0.01" min="0.5" max="0.999" value={power} onChange={(e) => setPower(parseFloat(e.target.value) || 0.80)} className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500" />
                </div>
              </div>

              {testType === "two_proportions" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.p1")}</label>
                    <input type="number" step="0.01" min="0" max="1" value={p1} onChange={(e) => setP1(parseFloat(e.target.value) || 0)} className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500" />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.p2")}</label>
                    <input type="number" step="0.01" min="0" max="1" value={p2} onChange={(e) => setP2(parseFloat(e.target.value) || 0)} className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500" />
                  </div>
                </div>
              )}

              {(testType === "two_means" || testType === "chi_squared") && (
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-muted-foreground">{t("sd.sampleSize.effectSize")}</label>
                  <input type="number" step="0.01" min="0.01" value={effectSize} onChange={(e) => setEffectSize(parseFloat(e.target.value) || 0)} className="h-8 w-full max-w-xs rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500" />
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  onClick={handleCalculate}
                  className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  <Calculator className="h-3 w-3" />
                  {t("sd.sampleSize.calculate")}
                </button>

                {result && (
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-foreground">
                      N = <span className="text-violet-600 dark:text-violet-400">{result.perGroup}</span> {t("sd.sampleSize.nPerGroup")} — <span className="text-violet-600 dark:text-violet-400">{result.total}</span> {t("sd.sampleSize.nTotal")}
                    </span>
                    <button
                      onClick={handleInsert}
                      className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                    >
                      {t("sd.sampleSize.insertResult")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
