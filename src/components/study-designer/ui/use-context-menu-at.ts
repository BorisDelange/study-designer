import { useState } from "react";

/** Where a right click (or the context-menu key) opened an item's menu, within the item. */
export function useContextMenuAt() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return {
    at,
    close: () => setAt(null),
    openAt: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      const box = e.currentTarget.getBoundingClientRect();
      // The context-menu key gives no pointer position: the menu then opens under the item.
      const keyed = e.clientX === 0 && e.clientY === 0;
      setAt(keyed ? { x: 8, y: box.height } : { x: e.clientX - box.left, y: e.clientY - box.top });
    },
  };
}

export type ContextMenuAt = ReturnType<typeof useContextMenuAt>;
