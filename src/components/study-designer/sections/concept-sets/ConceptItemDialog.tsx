import { useMemo, useState } from "react";
import { MapPin, PenLine, Search } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  cleanConceptItem,
  cleanCustomConceptItem,
  conceptItemFromVocabulary,
  createCustomConceptItem,
} from "@/lib/study-designer/concept-set-items";
import { checkCustomConceptId, isCustomConceptId, parseConceptIdInput } from "@/lib/study-designer/custom-concepts";
import type { AthenaConcept } from "@/lib/study-designer/vocabularies/athena";
import type { ConceptSetItem } from "@/lib/study-designer/types";
import { ConceptFields, ConceptFlags, CustomConceptFields, type ConceptFieldValues, type ConceptFlag } from "./ConceptFields";
import VocabularyConceptPicker from "./VocabularyConceptPicker";

/** How a concept is entered: found in the imported vocabularies, typed by hand, or a local one. */
type Mode = "search" | "manual" | "custom";

type Flags = Pick<ConceptSetItem, ConceptFlag>;
const NO_FLAGS: Flags = { isExcluded: false, includeDescendants: false, includeMapped: false };

interface ConceptItemDialogProps {
  open: boolean;
  /** The concept to edit; a fresh empty one to add. */
  initial: ConceptSetItem | null;
  isNew: boolean;
  /** The set's other concepts: their ids cannot be taken again. */
  otherItems: ConceptSetItem[];
  /** The id proposed for a new local concept (null: the local band is used up). */
  nextCustomId: number | null;
  onSave: (item: ConceptSetItem) => void;
  onClose: () => void;
  locale: string;
  t: (key: string) => string;
}

/**
 * Add or edit one concept of a set. A new one is found in the imported OHDSI
 * vocabularies, typed by hand, or created as a local concept (id in the OMOP
 * local band, a reduced form). An existing one opens in the form of its kind.
 */
export default function ConceptItemDialog({
  open,
  initial,
  isNew,
  otherItems,
  nextCustomId,
  onSave,
  onClose,
  locale,
  t,
}: ConceptItemDialogProps) {
  const initialMode = (item: ConceptSetItem | null): Mode =>
    isNew ? "search" : item && isCustomConceptId(item.concept.conceptId) ? "custom" : "manual";

  const [seen, setSeen] = useState<ConceptSetItem | null>(initial);
  const [mode, setMode] = useState<Mode>(initialMode(initial));
  const [draft, setDraft] = useState<ConceptSetItem | null>(initial);
  const [customDraft, setCustomDraft] = useState<ConceptSetItem>(() => initial ?? createCustomConceptItem(nextCustomId));
  const [picked, setPicked] = useState<AthenaConcept | null>(null);
  const [pickFlags, setPickFlags] = useState<Flags>(NO_FLAGS);
  // Another concept to edit replaces the drafts (React's "adjust state on prop change").
  if (initial !== seen) {
    setSeen(initial);
    setMode(initialMode(initial));
    setDraft(initial);
    setCustomDraft(initial && !isNew ? initial : createCustomConceptItem(nextCustomId));
    setPicked(null);
    setPickFlags(NO_FLAGS);
  }

  const takenIds = useMemo(
    () => otherItems.map((i) => parseConceptIdInput(i.concept.conceptId)).filter((n): n is number => n !== null),
    [otherItems],
  );
  const inSet = useMemo(() => new Set(takenIds), [takenIds]);

  if (!draft) return null;

  const setFields = (changes: Partial<ConceptFieldValues>) =>
    setDraft((d) => (d ? { ...d, concept: { ...d.concept, ...changes } } : d));
  const setFlag = (flag: ConceptFlag, value: boolean) => setDraft((d) => (d ? { ...d, [flag]: value } : d));
  const setCustomFields = (changes: Partial<ConceptFieldValues>) =>
    setCustomDraft((d) => ({ ...d, concept: { ...d.concept, ...changes } }));

  const idCheck = checkCustomConceptId(customDraft.concept.conceptId, takenIds);
  // An empty field is not an error yet: the button stays disabled until it is filled.
  const idError = !idCheck.ok && idCheck.error !== "empty" ? idCheck.error : null;

  const same = (a: ConceptSetItem, b: ConceptSetItem) => JSON.stringify(a) === JSON.stringify(b);
  let confirmDisabled: boolean;
  let save: () => void;
  if (mode === "search") {
    confirmDisabled = picked === null;
    save = () => { if (picked) onSave(conceptItemFromVocabulary(picked, pickFlags)); };
  } else if (mode === "custom") {
    const clean = cleanCustomConceptItem(customDraft);
    confirmDisabled = !idCheck.ok || !clean.concept.conceptName || (!isNew && initial !== null && same(clean, cleanCustomConceptItem(initial)));
    save = () => onSave(clean);
  } else {
    const c = draft.concept;
    const empty = !c.conceptName.trim() && !c.conceptId.trim();
    const unchanged = initial !== null && same(cleanConceptItem(draft), cleanConceptItem(initial));
    confirmDisabled = (!isNew && unchanged) || empty;
    save = () => onSave(cleanConceptItem(draft));
  }

  const manualForm = (
    <div className="space-y-4">
      <ConceptFields concept={draft.concept} onChange={setFields} t={t} />
      <ConceptFlags item={draft} onChange={setFlag} t={t} />
    </div>
  );
  const customForm = (
    <CustomConceptFields
      concept={customDraft.concept}
      onChange={setCustomFields}
      idError={idError}
      nextId={nextCustomId}
      t={t}
    />
  );

  const title = isNew
    ? t("sd.conceptSets.addConcept")
    : mode === "custom" ? t("sd.conceptSets.custom.editTitle") : t("sd.conceptSets.editConcept");

  return (
    <DialogShell
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      kind="form"
      className={isNew ? "sm:max-w-4xl" : "sm:max-w-xl"}
      title={title}
      onConfirm={save}
      confirmLabel={isNew ? t("sd.conceptSets.add") : undefined}
      confirmDisabled={confirmDisabled}
      dirtyTracked={!isNew}
    >
      {!isNew ? (
        mode === "custom" ? customForm : manualForm
      ) : (
        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList>
            <TabsTrigger value="search" className="gap-1.5 px-3"><Search size={14} />{t("sd.conceptSets.tab.search")}</TabsTrigger>
            <TabsTrigger value="manual" className="gap-1.5 px-3"><PenLine size={14} />{t("sd.conceptSets.tab.manual")}</TabsTrigger>
            <TabsTrigger value="custom" className="gap-1.5 px-3"><MapPin size={14} />{t("sd.conceptSets.tab.custom")}</TabsTrigger>
          </TabsList>
          {/* Kept mounted, so a search survives a look at another tab. */}
          <TabsContent value="search" forceMount className="space-y-3 data-[state=inactive]:hidden">
            <VocabularyConceptPicker picked={picked} onPick={setPicked} inSet={inSet} locale={locale} t={t} />
            {picked && (
              <div className="space-y-2" data-testid="picked-concept">
                <p className="text-sm">
                  <span className="text-muted-foreground">{t("sd.conceptSets.search.picked")}</span>{" "}
                  <span className="font-medium">{picked.conceptName}</span>{" "}
                  <span className="font-mono text-xs text-muted-foreground">
                    ({picked.vocabularyId} {picked.conceptCode} · {picked.conceptId})
                  </span>
                </p>
                <ConceptFlags idPrefix="picked" item={pickFlags} onChange={(flag, value) => setPickFlags((f) => ({ ...f, [flag]: value }))} t={t} />
              </div>
            )}
          </TabsContent>
          <TabsContent value="manual">{manualForm}</TabsContent>
          <TabsContent value="custom">{customForm}</TabsContent>
        </Tabs>
      )}
    </DialogShell>
  );
}
