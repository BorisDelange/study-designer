/*
 * After Linkr's entity dialog tabs (apps/web/src/components/ui/entity-dialog-tabs.tsx),
 * written anew (Linkr's app is AGPL): the frame a create or edit dialog of a shared
 * entity wears, General (what names it) then Metadata (status, badges, version).
 */
import { useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { uiLabel } from "@/lib/ui-labels";

interface EntityDialogTabsProps {
  general: ReactNode;
  metadata: ReactNode;
  /** A domain tab of the entity's own (a cost table's sources), between General and Metadata. */
  extraTabs?: { value: string; label: string; content: ReactNode }[];
  /** A dot on General, for a required field still empty there. */
  generalIncomplete?: boolean;
}

/** The General, domain and Metadata tabs of an entity's dialog. */
export function EntityDialogTabs({ general, metadata, extraTabs = [], generalIncomplete }: EntityDialogTabsProps) {
  return (
    <DialogTabs
      tabs={[
        { value: "general", label: uiLabel("sd.entityTabs.general"), content: general, incomplete: generalIncomplete },
        ...extraTabs,
        { value: "metadata", label: uiLabel("sd.entityTabs.metadata"), content: metadata },
      ]}
    />
  );
}

export interface DialogTab {
  value: string;
  label: string;
  content: ReactNode;
  icon?: ReactNode;
  /** A dot on the tab, for a required field still empty there. */
  incomplete?: boolean;
}

/**
 * A dialog's tabs, the first open. Every panel is laid in the same grid cell, the hidden ones
 * invisible and inert, so the dialog takes the tallest panel's height from the start and
 * switching tabs never moves the triggers from under the pointer. Transparent too: a button's
 * own transition would otherwise show it a moment.
 */
export function DialogTabs({ tabs }: { tabs: DialogTab[] }) {
  const [tab, setTab] = useState(tabs[0]?.value ?? "");
  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-3">
      <TabsList className="w-full">
        {tabs.map((tb) => (
          <TabsTrigger key={tb.value} value={tb.value} className="flex-1 gap-1.5">
            {tb.icon}
            {tb.label}
            {tb.incomplete && <span aria-hidden className="size-1.5 rounded-full bg-destructive" />}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="grid">
        {tabs.map((tb) =>
          tb.value === tab ? (
            <div key={tb.value} role="tabpanel" aria-label={tb.label} className="flex min-w-0 flex-col gap-4 [grid-area:1/1]">
              {tb.content}
            </div>
          ) : (
            <div key={tb.value} aria-hidden inert className="pointer-events-none invisible flex opacity-0 min-w-0 flex-col gap-4 [grid-area:1/1]">
              {tb.content}
            </div>
          ),
        )}
      </div>
    </Tabs>
  );
}
