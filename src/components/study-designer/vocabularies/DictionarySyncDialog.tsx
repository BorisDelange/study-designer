import { useEffect, useId, useRef, useState } from "react";
import { FileArchive, GitBranch, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import {
  DEFAULT_BRANCH,
  INDICATE_REPO,
  planChangesNothing,
  planDictionarySync,
  repoName,
  type DataDictionary,
  type DictionaryContent,
  type DictionarySyncPlan,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { readDictionarySource, type DictionarySource } from "@/lib/study-designer/vocabularies/dictionary-source";
import { applyDictionarySync, listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { describeError, useVocabLabels, VocabErrorLine, type VocabError } from "./labels";
import { randomUUID } from "@/lib/random-uuid";

/** What the dialog opens on: a dictionary to update, or a new one (optionally a suggested repository, read at once). */
export type SyncTarget = { kind: "update"; dictionary: DataDictionary } | { kind: "new"; repo?: { url: string; branch: string } };

interface DictionarySyncDialogProps {
  target: SyncTarget | null;
  onClose: () => void;
  onDone: () => void;
}

const LISTED = 8;

/**
 * Add a data dictionary, or update one: read its repository (or its ZIP), show
 * what would be added, updated and removed, then apply.
 */
export default function DictionarySyncDialog({ target, onClose, onDone }: DictionarySyncDialogProps) {
  const { t, locale } = useVocabLabels();
  const ids = { url: useId(), branch: useId(), name: useId() };
  const zipInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"repo" | "zip">("repo");
  const [url, setUrl] = useState(INDICATE_REPO);
  const [branch, setBranch] = useState(DEFAULT_BRANCH);
  const [name, setName] = useState("");
  const [source, setSource] = useState<DictionarySource | null>(null);
  const [content, setContent] = useState<DictionaryContent | null>(null);
  const [plan, setPlan] = useState<DictionarySyncPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<VocabError | null>(null);
  // Bumped on each opening: a read finishing after the dialog closed is dropped.
  const opening = useRef(0);

  const dictionary = target?.kind === "update" ? target.dictionary : null;
  const open = target !== null;

  const read = async (next: DictionarySource) => {
    const token = opening.current;
    setBusy(true);
    setError(null);
    try {
      const [read, existing] = await Promise.all([
        readDictionarySource(next),
        dictionary ? listDictionaryConceptSets(dictionary.id) : Promise.resolve([]),
      ]);
      if (token !== opening.current) return;
      setSource(next);
      setContent(read);
      setPlan(planDictionarySync(existing, read.conceptSets));
      if (!dictionary) {
        setName(read.title ?? (next.kind === "repo" ? repoName(next.url) : next.file.name.replace(/\.zip$/i, "")));
      }
    } catch (err) {
      if (token === opening.current) setError(describeError(t, err));
    } finally {
      if (token === opening.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (!target) return;
    opening.current++;
    setContent(null);
    setPlan(null);
    setSource(null);
    setError(null);
    setName("");
    setBusy(false);
    const repo = target.kind === "update"
      ? (target.dictionary.sourceRepo ? { url: target.dictionary.sourceRepo, branch: target.dictionary.branch ?? DEFAULT_BRANCH } : null)
      : target.repo ?? null;
    setKind(target.kind === "update" && !repo ? "zip" : "repo");
    setUrl(repo?.url ?? INDICATE_REPO);
    setBranch(repo?.branch ?? DEFAULT_BRANCH);
    // Updating a repository dictionary, or installing a suggested one, starts by reading it.
    if (repo) void read({ kind: "repo", ...repo });
    // Once per opening: `read` is recreated every render and is left out of the dependencies.
  }, [target]);

  const apply = async () => {
    if (!content || !plan || !source) return;
    setBusy(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const into: DataDictionary = dictionary ?? {
        id: randomUUID(),
        name: name.trim() || content.title || t("sd.vocabularies.dictionariesTitle"),
        ...(source.kind === "repo" ? { sourceRepo: source.url.trim(), branch: source.branch.trim() || DEFAULT_BRANCH } : {}),
        createdAt: now,
        syncedAt: now,
        conceptSetCount: 0,
        unitConversionCount: 0,
        recommendedUnitCount: 0,
      };
      await applyDictionarySync(into, plan, content);
      onDone();
      onClose();
    } catch (err) {
      setError(describeError(t, err));
    } finally {
      setBusy(false);
    }
  };

  const label = (s: Parameters<typeof getConceptSetName>[0]) => getConceptSetName(s, locale);
  const upToDate = !!plan && planChangesNothing(plan) && (content?.commit == null || content.commit === dictionary?.commit);

  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next && !busy) onClose(); }}
      kind="settings"
      title={dictionary ? t("sd.dictionaries.updateTitle", { name: dictionary.name }) : t("sd.dictionaries.addTitle")}
      description={dictionary ? undefined : t("sd.dictionaries.addDesc")}
      onConfirm={plan ? () => { void apply(); } : kind === "repo" ? () => { void read({ kind: "repo", url, branch }); } : undefined}
      confirmLabel={plan ? (dictionary ? t("sd.dictionaries.applyUpdate") : t("sd.dictionaries.applyAdd")) : t("sd.dictionaries.read")}
      confirmDisabled={busy || (!plan && !url.trim()) || (!!plan && !!dictionary && upToDate)}
      busy={busy}
    >
      {!plan && (
        <div className="space-y-4">
          {!dictionary && (
            <Tabs value={kind} onValueChange={(v) => setKind(v as "repo" | "zip")}>
              <TabsList>
                <TabsTrigger value="repo" className="gap-1.5 px-3"><GitBranch size={14} />{t("sd.dictionaries.sourceRepo")}</TabsTrigger>
                <TabsTrigger value="zip" className="gap-1.5 px-3"><FileArchive size={14} />{t("sd.dictionaries.sourceZip")}</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          {kind === "repo" ? (
            <>
              <div className="space-y-2">
                <Label htmlFor={ids.url} className="text-foreground/80">{t("sd.dictionaries.repoUrl")}</Label>
                <Input id={ids.url} value={url} onChange={(e) => setUrl(e.target.value)} disabled={!!dictionary || busy} />
                <p className="text-xs text-muted-foreground">{t("sd.dictionaries.repoUrlHint")}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor={ids.branch} className="text-foreground/80">{t("sd.dictionaries.branch")}</Label>
                <Input id={ids.branch} value={branch} onChange={(e) => setBranch(e.target.value)} disabled={!!dictionary || busy} />
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center">
              <FileArchive size={20} className="text-muted-foreground" />
              <Button variant="outline" disabled={busy} onClick={() => zipInput.current?.click()}>
                {t("sd.dictionaries.pickZip")}
              </Button>
              <p className="text-xs text-muted-foreground">{t("sd.dictionaries.pickZipHint")}</p>
              <input
                ref={zipInput}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void read({ kind: "zip", file });
                }}
              />
            </div>
          )}
          {busy && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 size={14} className="animate-spin" />
              {t("sd.dictionaries.reading")}
            </p>
          )}
        </div>
      )}

      {plan && content && (
        <div className="space-y-4">
          {!dictionary && (
            <div className="space-y-2">
              <Label htmlFor={ids.name} className="text-foreground/80">{t("sd.dictionaries.name")}</Label>
              <Input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            <Badge>{t("sd.dictionaries.planAdded", { count: plan.added.length })}</Badge>
            <Badge variant="secondary">{t("sd.dictionaries.planUpdated", { count: plan.updated.length })}</Badge>
            <Badge variant="outline" className={plan.removed.length ? "text-destructive" : undefined}>
              {t("sd.dictionaries.planRemoved", { count: plan.removed.length })}
            </Badge>
            <Badge variant="outline">{t("sd.dictionaries.planUnchanged", { count: plan.unchanged })}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("sd.dictionaries.planUnits", { conversions: content.unitConversions.length, units: content.recommendedUnits.length })}
            {content.commit && <span className="font-mono"> · {content.commit.slice(0, 7)}</span>}
          </p>
          {dictionary && upToDate && <p className="text-xs text-muted-foreground">{t("sd.dictionaries.upToDate")}</p>}
          {dictionary && plan.updated.length > 0 && (
            <ChangeList
              title={t("sd.dictionaries.listUpdated")}
              items={plan.updated.map((u) => {
                const to = u.incoming.set.metadata?.version;
                return `${label(u.incoming.set)}${u.fromVersion && to && u.fromVersion !== to ? ` (${u.fromVersion} → ${to})` : ""}`;
              })}
            />
          )}
          {plan.removed.length > 0 && (
            <ChangeList title={t("sd.dictionaries.listRemoved")} items={plan.removed.map((s) => label(s.set))} />
          )}
        </div>
      )}

      <VocabErrorLine error={error} />
    </DialogShell>
  );
}

function ChangeList({ title, items }: { title: string; items: string[] }) {
  const { t } = useVocabLabels();
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-foreground">{title}</p>
      <ul className="space-y-0.5 text-xs text-muted-foreground">
        {items.slice(0, LISTED).map((item, i) => <li key={i} className="truncate">{item}</li>)}
        {items.length > LISTED && <li>{t("sd.dictionaries.listMore", { count: items.length - LISTED })}</li>}
      </ul>
    </div>
  );
}
