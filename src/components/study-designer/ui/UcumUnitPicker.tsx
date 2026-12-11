import { useState, useEffect, useRef, useMemo } from "react";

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

async function loadUcumUnits(): Promise<UcumUnit[]> {
  if (ucumCache) return ucumCache;
  const res = await fetch("/data/ucum/ucum-units.json");
  ucumCache = await res.json();
  return ucumCache!;
}

interface UcumUnitPickerProps {
  value: string;
  label?: string;
  onChange: (code: string, label: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  t: (key: string) => string;
}

export default function UcumUnitPicker({
  value,
  label,
  onChange,
  readOnly,
  placeholder,
  t,
}: UcumUnitPickerProps) {
  const [units, setUnits] = useState<UcumUnit[]>([]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadUcumUnits()
      .then(setUnits)
      .catch((e) => console.warn("UCUM unit list unavailable", e));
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
        className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
      />
      {(showFrequent || showFiltered) && !readOnly && (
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
