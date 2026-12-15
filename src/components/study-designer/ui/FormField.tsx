import { useState, useRef, useEffect, useId } from "react";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/ui/input";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { Plus, X, GripVertical, type LucideIcon } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { useLabels } from "../context/StudyDesignerContext";
import { useConfirmDelete } from "./useConfirmDelete";
import { InfoTip } from "./InfoTip";
import { RequiredMark } from "@/components/ui/required-mark";

/** A list item as the delete dialog names it: its first words. */
function itemName(text: string): string {
  const one = text.trim().replace(/\s+/g, " ");
  return one.length > 60 ? `${one.slice(0, 60)}…` : one;
}

export function autoResize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

/**
 * A field's name, tied to its control by `htmlFor` (clicking it focuses the
 * control, and screen readers announce it). The info button sits beside the
 * label, not inside it, so it does not become part of the field's name.
 */
/** The look of a form field's input (38px high), shared so fields side by side line up. */
export function fieldInputClass(error?: unknown): string {
  return cn(INPUT_CLASS, !!error && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20");
}

/** A field title's icon, in its colour: it sets the title apart from headings typed in the field. */
export interface FieldIcon {
  icon: LucideIcon;
  /** A text colour class, e.g. `text-teal-500`. */
  color: string;
}

export function FieldLabel({ label, info, htmlFor, required, icon }: { label: string; info?: string; htmlFor?: string; required?: boolean; icon?: FieldIcon }) {
  // With an icon, the title of a block (one of several long fields): semibold, in the foreground.
  return (
    <div className={cn("flex items-center gap-1 text-sm font-medium text-foreground/80", icon && "gap-1.5 font-semibold text-foreground")}>
      {icon && <icon.icon aria-hidden className={cn("size-4 shrink-0", icon.color)} />}
      <label htmlFor={htmlFor}>
        {label}
        {required && <RequiredMark />}
      </label>
      {info && <FieldInfo text={info} />}
    </div>
  );
}

/** A field's info icon: what the field expects. Put it beside a label written by hand. */
export function FieldInfo({ text }: { text: string }) {
  const t = useLabels();
  return <InfoTip label={t("sd.info.field")}>{text}</InfoTip>;
}

/**
 * What every field wrapper accepts besides its value: `info` explains what the
 * field expects, in a tooltip beside its label. `tooltip` is its former name.
 */
interface FieldHelpProps {
  info?: string;
  /** An icon before the title, for a block among several long fields (`FieldIcon`). */
  icon?: FieldIcon;
  /** @deprecated use `info` */
  tooltip?: string;
}

function ReadOnlyValue({ value, empty }: { value: string; empty?: string }) {
  if (!value) {
    return <span className="text-sm text-muted-foreground/50 italic">{empty || "—"}</span>;
  }
  return <span className="text-sm text-foreground whitespace-pre-wrap">{value}</span>;
}

interface FormFieldProps extends FieldHelpProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
  readOnly?: boolean;
  error?: string;
  /** A red asterisk after the label, and `aria-required` on the field. */
  required?: boolean;
  /** The field a dialog opens on, when it is not its first (`DialogContent`). */
  primary?: boolean;
}

export function FormField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  info,
  tooltip,
  icon,
  className,
  readOnly,
  error,
  required,
  primary,
}: FormFieldProps) {
  const id = useId();
  if (readOnly) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        <ReadOnlyValue value={value} />
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel label={label} info={info ?? tooltip} htmlFor={id} required={required} />
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-required={required || undefined}
        aria-invalid={!!error || undefined}
        data-autofocus={primary || undefined}
        className={fieldInputClass(error)}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

interface FormTextareaProps extends FieldHelpProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
  readOnly?: boolean;
}

export function FormTextarea({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  info,
  tooltip,
  icon,
  className,
  readOnly,
}: FormTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  useEffect(() => {
    if (textareaRef.current) autoResize(textareaRef.current);
  }, [value]);

  if (readOnly) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        <ReadOnlyValue value={value} />
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel label={label} info={info ?? tooltip} htmlFor={id} icon={icon} />
      <textarea
        id={id}
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className={cn(TEXTAREA_CLASS, "min-h-0 overflow-hidden")}
      />
    </div>
  );
}

interface FormSelectProps extends FieldHelpProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
  /** The label and the list on one line, for a short choice that does not need a row of its own. */
  inline?: boolean;
}

export function FormSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  info,
  tooltip,
  icon,
  className,
  readOnly,
  inline,
}: FormSelectProps) {
  const id = useId();
  const layout = inline ? "flex flex-wrap items-center gap-x-3 gap-y-1.5" : "space-y-2";
  if (readOnly) {
    const selected = options.find((o) => o.value === value);
    return (
      <div className={cn(inline ? layout : "space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        <ReadOnlyValue value={selected?.label || ""} />
      </div>
    );
  }

  return (
    <div className={cn(layout, className)}>
      <FieldLabel label={label} info={info ?? tooltip} htmlFor={id} icon={icon} />
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT_CLASS, inline ? "w-auto min-w-56" : "w-full")}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface FormDateProps extends FieldHelpProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  readOnly?: boolean;
}

export function FormDate({ label, value, onChange, info, tooltip, className, readOnly }: FormDateProps) {
  return (
    <FormField
      label={label}
      value={value}
      onChange={onChange}
      type="date"
      info={info ?? tooltip}
      className={className}
      readOnly={readOnly}
    />
  );
}

interface FormDynamicListProps extends FieldHelpProps {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  addLabel: string;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
}

export function FormDynamicList({
  label,
  items,
  onChange,
  addLabel,
  placeholder,
  info,
  tooltip,
  icon,
  className,
  readOnly,
}: FormDynamicListProps) {
  const t = useLabels();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  if (readOnly) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        {items.length === 0 ? (
          <ReadOnlyValue value="" />
        ) : (
          <ul className="space-y-0.5">
            {items.map((item, i) => (
              <li key={i} className="text-sm text-foreground flex gap-2">
                <span className="text-muted-foreground/60 shrink-0">{i + 1}.</span>
                <span className="whitespace-pre-wrap">{item || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-2.5 text-xs text-muted-foreground/60 w-4 shrink-0 text-right">
              {i + 1}.
            </span>
            <textarea
              ref={(el) => { if (el) autoResize(el); }}
              value={item}
              onChange={(e) => {
                const updated = [...items];
                updated[i] = e.target.value;
                onChange(updated);
                if (e.target) autoResize(e.target);
              }}
              placeholder={placeholder}
              rows={2}
              className={cn(TEXTAREA_CLASS, "min-h-0 flex-1 overflow-hidden")}
            />
            <button
              type="button"
              onClick={() => {
                const remove = () => onChange(items.filter((_, j) => j !== i));
                // An empty line goes at once; one with text asks first.
                if (item.trim()) confirmDelete(itemName(item), remove);
                else remove();
              }}
              aria-label={t("sd.confirm.delete")}
              className="mt-2 shrink-0 rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onChange([...items, ""])}
        className="mt-1 ml-auto flex w-fit items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      >
        <Plus className="h-3 w-3" />
        {addLabel}
      </button>
      {confirmDialog}
    </div>
  );
}

function SortableListItem({
  id,
  index,
  value,
  onChange,
  onRemove,
  placeholder,
}: {
  id: string;
  index: number;
  value: string;
  onChange: (value: string) => void;
  onRemove: () => void;
  placeholder?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-start gap-1">
      <button
        type="button"
        className="mt-2.5 shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <span className="mt-2.5 text-xs text-muted-foreground/60 w-4 shrink-0 text-right">
        {index + 1}.
      </span>
      <textarea
        ref={(el) => { if (el) autoResize(el); }}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (e.target) autoResize(e.target);
        }}
        placeholder={placeholder}
        rows={2}
        className={cn(TEXTAREA_CLASS, "min-h-0 flex-1 overflow-hidden")}
      />
      <button
        type="button"
        onClick={onRemove}
        className="mt-2 shrink-0 rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function FormDynamicListSortable({
  label,
  items,
  onChange,
  addLabel,
  placeholder,
  info,
  tooltip,
  icon,
  className,
  readOnly,
}: FormDynamicListProps) {
  const t = useLabels();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  // Use stable IDs for DnD — store them alongside items
  const [ids] = useState(() => items.map(() => crypto.randomUUID()));
  // Keep ids in sync with items length
  while (ids.length < items.length) ids.push(crypto.randomUUID());
  if (ids.length > items.length) ids.length = items.length;

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ids.indexOf(String(active.id) as ReturnType<typeof crypto.randomUUID>);
    const newIndex = ids.indexOf(String(over.id) as ReturnType<typeof crypto.randomUUID>);
    if (oldIndex === -1 || newIndex === -1) return;
    const newItems = arrayMove(items, oldIndex, newIndex);
    const newIds = arrayMove(ids, oldIndex, newIndex);
    ids.splice(0, ids.length, ...newIds);
    onChange(newItems);
  }

  if (readOnly) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        {items.length === 0 ? (
          <span className="text-sm text-muted-foreground/50 italic">—</span>
        ) : (
          <ul className="space-y-0.5">
            {items.map((item, i) => (
              <li key={i} className="text-sm text-foreground flex gap-2">
                <span className="text-muted-foreground/60 shrink-0">{i + 1}.</span>
                <span className="whitespace-pre-wrap">{item || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {items.map((item, i) => (
              <SortableListItem
                key={ids[i]}
                id={ids[i]}
                index={i}
                value={item}
                onChange={(val) => {
                  const updated = [...items];
                  updated[i] = val;
                  onChange(updated);
                }}
                onRemove={() => {
                  const remove = () => {
                    ids.splice(i, 1);
                    onChange(items.filter((_, j) => j !== i));
                  };
                  if (item.trim()) confirmDelete(itemName(item), remove);
                  else remove();
                }}
                placeholder={placeholder}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <button
        type="button"
        onClick={() => {
          ids.push(crypto.randomUUID());
          onChange([...items, ""]);
        }}
        className="mt-1 ml-auto flex w-fit items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      >
        <Plus className="h-3 w-3" />
        {addLabel}
      </button>
      {confirmDialog}
    </div>
  );
}

interface FormNumberProps extends FieldHelpProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  readOnly?: boolean;
}

export function FormNumber({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  info,
  tooltip,
  icon,
  className,
  readOnly,
}: FormNumberProps) {
  const [raw, setRaw] = useState(String(value));

  // Sync raw display when value changes externally
  useEffect(() => {
    setRaw(String(value));
  }, [value]);

  if (readOnly) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
        <ReadOnlyValue value={String(value)} />
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel label={label} info={info ?? tooltip} icon={icon} />
      <input
        type="number"
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          if (e.target.value !== "" && e.target.value !== "-") {
            onChange(Number(e.target.value));
          }
        }}
        onBlur={() => {
          if (raw === "" || raw === "-") {
            setRaw("0");
            onChange(0);
          }
        }}
        min={min}
        max={max}
        step={step}
        className={INPUT_CLASS}
      />
    </div>
  );
}
