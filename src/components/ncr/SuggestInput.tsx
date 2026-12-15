import { Plus, X } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

interface Props {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  /** Saves a typed value to the reusable list. */
  onAddNew?: (v: string) => void;
  /** Called when a suggestion is picked (after onChange). */
  onPick?: (v: string) => void;
  onEnter?: () => void;
  placeholder?: string;
  id?: string;
  label: string;
  className?: string;
}

const inputCls =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-hidden placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring";

/** Free-text field with a searchable dropdown of saved values. Typing is never overridden. */
export function SuggestInput(p: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const ref = useRef<HTMLInputElement>(null);
  const q = p.value.trim().toLowerCase();
  const matches = useMemo(
    () => p.options.filter((o) => !q || o.toLowerCase().includes(q)).slice(0, 40),
    [p.options, q],
  );
  const exact = p.options.some((o) => o.toLowerCase() === q);
  const canAdd = Boolean(p.onAddNew) && q !== "" && !exact;
  const showList = open && (matches.length > 0 || canAdd);

  const pick = (v: string) => {
    p.onChange(v);
    p.onPick?.(v);
    setOpen(false);
    setActive(-1);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === "Enter") {
      const m = matches[active];
      if (showList && m !== undefined) {
        e.preventDefault();
        pick(m);
      } else if (p.onEnter) {
        e.preventDefault();
        p.onEnter();
      }
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className={cn("relative", p.className)}>
      <input
        ref={ref}
        id={p.id}
        role="combobox"
        aria-label={p.label}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={inputCls}
        value={p.value}
        placeholder={p.placeholder}
        onChange={(e) => {
          p.onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border bg-popover py-1 text-sm shadow-lg"
        >
          {matches.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              className={cn(
                "cursor-pointer px-3 py-1.5 hover:bg-accent",
                i === active && "bg-accent",
              )}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
            >
              {o}
            </li>
          ))}
          {canAdd && (
            <li
              role="option"
              aria-selected={false}
              className="flex cursor-pointer items-center gap-2 border-t border-border px-3 py-1.5 font-medium text-primary hover:bg-accent"
              onMouseDown={(e) => {
                e.preventDefault();
                p.onAddNew?.(p.value.trim());
                setOpen(false);
              }}
            >
              <Plus className="size-3.5" /> Add new: “{p.value.trim()}”
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

interface ChipsProps {
  values: string[];
  onChange: (v: string[]) => void;
  options: string[];
  onAddNew?: (v: string) => void;
  placeholder?: string;
  label: string;
  id?: string;
}

/** Several values (for example ROW numbers), each typed or picked from saved ones. */
export function ChipsInput(p: ChipsProps) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && !p.values.includes(s));
    if (parts.length) p.onChange([...p.values, ...parts]);
    setDraft("");
  };
  return (
    <div>
      {p.values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {p.values.map((v) => (
            <span
              key={v}
              className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-sm font-medium text-secondary-foreground"
            >
              {v}
              <button
                type="button"
                aria-label={`Remove ${p.label} ${v}`}
                className="rounded-sm text-muted-foreground hover:text-destructive"
                onClick={() => p.onChange(p.values.filter((x) => x !== v))}
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <SuggestInput
          className="flex-1"
          label={p.label}
          {...(p.id ? { id: p.id } : {})}
          value={draft}
          onChange={(v) => (v.endsWith(",") ? add(v) : setDraft(v))}
          onPick={(v) => add(v)}
          onEnter={() => add(draft)}
          options={p.options.filter((o) => !p.values.includes(o))}
          {...(p.onAddNew
            ? {
                onAddNew: (v: string) => {
                  p.onAddNew?.(v);
                  add(v);
                },
              }
            : {})}
          {...(p.placeholder ? { placeholder: p.placeholder } : {})}
        />
        <button
          type="button"
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent disabled:opacity-50"
          disabled={!draft.trim()}
          onClick={() => add(draft)}
        >
          <Plus className="size-4" /> Add
        </button>
      </div>
    </div>
  );
}
