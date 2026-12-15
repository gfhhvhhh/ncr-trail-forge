import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface Props<T extends { id: string }> {
  items: T[];
  onReorder: (items: T[]) => void;
  render: (item: T, index: number) => ReactNode;
  itemLabel: string;
  className?: string;
}

function move<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [it] = next.splice(from, 1);
  if (it === undefined) return arr;
  next.splice(to, 0, it);
  return next;
}

/** A list whose rows can be dragged by the grip or moved with the arrow buttons. */
export function Sortable<T extends { id: string }>(p: Props<T>) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <ul className={cn("space-y-2", p.className)}>
      {p.items.map((it, i) => (
        <li
          key={it.id}
          data-testid={`${p.itemLabel}-row`}
          className={cn(
            "flex items-start gap-2 rounded-md border border-border bg-card p-2",
            over === i && drag !== null && drag !== i && "ring-2 ring-ring/50",
            drag === i && "opacity-50",
          )}
          onDragOver={(e) => {
            if (drag === null) return;
            e.preventDefault();
            setOver(i);
          }}
          onDrop={(e) => {
            if (drag === null) return;
            e.preventDefault();
            if (drag !== i) p.onReorder(move(p.items, drag, i));
            setDrag(null);
            setOver(null);
          }}
        >
          <div className="flex shrink-0 flex-col items-center gap-0.5 pt-1 text-muted-foreground">
            <span
              draggable
              aria-label={`Drag ${p.itemLabel} ${i + 1}`}
              className="cursor-grab rounded-sm p-0.5 hover:bg-accent active:cursor-grabbing"
              onDragStart={(e) => {
                setDrag(i);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", it.id);
                const row = e.currentTarget.closest("li");
                if (row) e.dataTransfer.setDragImage(row, 12, 12);
              }}
              onDragEnd={() => {
                setDrag(null);
                setOver(null);
              }}
            >
              <GripVertical className="size-4" />
            </span>
            <button
              type="button"
              aria-label={`Move ${p.itemLabel} ${i + 1} up`}
              disabled={i === 0}
              className="rounded-sm p-0.5 hover:bg-accent disabled:opacity-30"
              onClick={() => p.onReorder(move(p.items, i, i - 1))}
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Move ${p.itemLabel} ${i + 1} down`}
              disabled={i === p.items.length - 1}
              className="rounded-sm p-0.5 hover:bg-accent disabled:opacity-30"
              onClick={() => p.onReorder(move(p.items, i, i + 1))}
            >
              <ArrowDown className="size-3.5" />
            </button>
          </div>
          <div className="min-w-0 flex-1">{p.render(it, i)}</div>
        </li>
      ))}
    </ul>
  );
}
