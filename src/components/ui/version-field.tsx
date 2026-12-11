/*
 * After Linkr's VersionField (apps/web/src/components/ui/version-field.tsx), written
 * anew (Linkr's app is AGPL): the input, then one button per bump, each showing the
 * version it would give, so choosing a bump never means doing the arithmetic.
 */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bumpVersion, type BumpType } from "@/lib/semver";

/** Widest first: a major bump is the biggest claim, so it reads left to right. */
const BUMPS: BumpType[] = ["major", "minor", "patch"];

interface VersionFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  labels: Record<BumpType, string>;
  placeholder?: string;
}

export function VersionField({ id, value, onChange, labels, placeholder = "1.0.0" }: VersionFieldProps) {
  return (
    <div className="grid w-full max-w-72 grid-cols-3 gap-1.5">
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="col-span-3 font-mono"
      />
      {BUMPS.map((type) => (
        <Button
          key={type}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange(bumpVersion(value, type))}
          className="h-auto flex-col gap-0 py-1.5"
        >
          <span className="text-xs font-medium">{labels[type]}</span>
          <span className="font-mono text-[10px] text-muted-foreground">{bumpVersion(value, type)}</span>
        </Button>
      ))}
    </div>
  );
}
