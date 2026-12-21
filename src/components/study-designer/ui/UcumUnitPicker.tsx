import { useState, useEffect, useRef, useMemo } from "react";
import { ArrowRight, Library } from "lucide-react";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/ui/input";
import { listVocabularies, vocabularyConcepts } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { vocabulariesHref } from "../sections/concept-sets/VocabularyConceptPicker";

interface UcumUnit {
  concept_id: number;
  concept_name: string;
  concept_code: string;
  concept_class_id: string;
}

const FREQUENT_CODES = [
  "mmol/L", "mg/dL", "g/dL", "mg", "g", "kg", "mg/L", "g/L",
  "umol/L", "U/L", "mL", "L", "mm[Hg]", "/min", "Cel",
  "%", "10*9/L", "10*3/uL", "mm/h", "s", "min", "h", "d",
  "m", "cm", "mm", "kg/m2", "mL/min", "ng/mL", "pg/mL",
];

let ucumCache: UcumUnit[] | null = null;

/**
 * The units offered: the UCUM vocabulary's concepts, imported with the OHDSI vocabularies on the
 * Vocabularies page (nothing is bundled with the site). Null when UCUM is not imported.
 */
async function loadUcumUnits(): Promise<UcumUnit[] | null> {
  if (ucumCache) return ucumCache;
  const imported = await listVocabularies();
  if (!imported.some((v) => v.vocabularyId === "UCUM")) return null;
  const concepts = await vocabularyConcepts("UCUM");
  ucumCache = concepts.map((c) => ({ concept_id: c.conceptId, concept_name: c.conceptName, concept_code: c.conceptCode, concept_class_id: c.conceptClassId }));
  return ucumCache;
}

interface UcumUnitPickerProps {
  value: string;
  label?: string;
  onChange: (code: string, label: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  /** The page's language, for the link to the Vocabularies page. */
  locale: string;
  t: (key: string) => string;
}

export default function UcumUnitPicker({
  value,
  label,
  onChange,
  readOnly,
  placeholder,
  locale,
  t,
}: UcumUnitPickerProps) {
  const [units, setUnits] = useState<UcumUnit[]>([]);
  // UCUM not imported: said under the field, with the way to the Vocabularies page.
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadUcumUnits()
      .then((list) => {
        setMissing(list === null);
        setUnits(list ?? []);
      })
      .catch((e) => {
        console.warn("UCUM unit list unavailable", e);
        setMissing(true);
      });
  }, []);

  useEffect(() => {
    if (!open) {
      setEditing(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const frequentUnits = useMemo(
    () => units.filter((u) => FREQUENT_CODES.includes(u.concept_code)),
    [units],
  );

  const searchQuery = editing ? search : value;
  const filteredUnits = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const matches = units.filter(
      (u) =>
        u.concept_code.toLowerCase().includes(q) ||
        u.concept_name.toLowerCase().includes(q),
    );
    // Sort: exact code match → code starts with query → code contains query → name match
    matches.sort((a, b) => {
      const ac = a.concept_code.toLowerCase();
      const bc = b.concept_code.toLowerCase();
      const aExact = ac === q ? 0 : 1;
      const bExact = bc === q ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = ac.startsWith(q) ? 0 : 1;
      const bStarts = bc.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      const aContains = ac.includes(q) ? 0 : 1;
      const bContains = bc.includes(q) ? 0 : 1;
      if (aContains !== bContains) return aContains - bContains;
      return ac.length - bc.length;
    });
    return matches.slice(0, 50);
  }, [units, searchQuery]);

  function handleSelect(unit: UcumUnit) {
    onChange(unit.concept_code, unit.concept_name);
    setSearch("");
    setEditing(false);
    setOpen(false);
  }

  function handleInputChange(val: string) {
    setSearch(val);
    setEditing(true);
    onChange(val, val);
    if (!open) setOpen(true);
  }

  function handleFocus() {
    setOpen(true);
    if (value && !editing) {
      setSearch("");
      setEditing(true);
    }
  }

  const displayValue = editing ? search : value;
  const showFrequent = open && !displayValue.trim();
  const showFiltered = open && displayValue.trim() && filteredUnits.length > 0;

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="block text-sm font-medium text-foreground/80 mb-1">{label}</label>
      )}
      <input
        ref={inputRef}
        value={displayValue}
        onChange={(e) => handleInputChange(e.target.value)}
        onFocus={handleFocus}
        readOnly={readOnly}
        placeholder={placeholder || t("sd.conceptSets.retainedUnitPlaceholder")}
        className={cn(INPUT_CLASS, "px-2 text-xs")}
      />
      {missing && !readOnly && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground" data-testid="ucum-missing">
          <Library size={12} className="shrink-0" />
          {t("sd.conceptSets.ucumMissing")}
          <a href={vocabulariesHref(locale)} className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-2 hover:underline">
            {t("sd.conceptSets.search.openVocabularies")}
            <ArrowRight size={12} />
          </a>
        </p>
      )}
      {(showFrequent || showFiltered) && !readOnly && !missing && (
        <div className="absolute z-50 mt-1 w-full max-h-56 overflow-y-auto rounded-md border border-border bg-card shadow-lg">
          {showFrequent && (
            <>
              <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wide bg-muted/30">
                {t("sd.conceptSets.frequentUnits")}
              </div>
              {frequentUnits.map((u) => (
                <button
                  key={u.concept_code}
                  type="button"
                  onClick={() => handleSelect(u)}
                  className="w-full text-left px-2 py-1.5 text-xs hover:bg-accent transition-colors flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-foreground">{u.concept_code}</span>
                  <span className="text-muted-foreground truncate text-[10px]">{u.concept_name}</span>
                </button>
              ))}
              <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wide bg-muted/30 border-t border-border">
                {t("sd.conceptSets.allUnits")}
              </div>
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground">
                {t("sd.conceptSets.searchUcumHint")}
              </div>
            </>
          )}
          {showFiltered &&
            filteredUnits.map((u) => (
              <button
                key={u.concept_code}
                type="button"
                onClick={() => handleSelect(u)}
                className="w-full text-left px-2 py-1.5 text-xs hover:bg-accent transition-colors flex items-center justify-between gap-2"
              >
                <span className="font-medium text-foreground">{u.concept_code}</span>
                <span className="text-muted-foreground truncate text-[10px]">{u.concept_name}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
