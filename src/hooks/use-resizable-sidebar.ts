import { useEffect, useRef, useState } from 'react'

/*
 * Adapted from Linkr: apps/web/src/hooks/use-resizable-sidebar.ts.
 * Changes: `anchor` and `onResizeEnd` options, a cancelled pointer or a lost capture ending the drag (Linkr's hook only resizes right-anchored panels from
 * their left edge; the protocol sidebar is left-anchored), `setWidth` is returned so
 * the caller can snap and toggle, and the double click is left to the caller.
 */

/**
 * The drag edge every resizable sidebar shares.
 *
 * A wide invisible hit area with a hairline inside it: the pointer target has to be
 * forgiving (a 1px edge is missed as often as hit), while the mark under it should
 * stay thin. Hover tints it with the sidebar border colour and a drag turns it
 * primary, so the handle confirms the grab before the panel has moved.
 *
 * Put it on the edge the panel is resized FROM, and add `RESIZE_HANDLE_ACTIVE` while
 * dragging.
 */
export const RESIZE_HANDLE_CLASS =
  'group absolute inset-y-0 z-20 w-4 -translate-x-1/2 cursor-col-resize select-none touch-none '
  + 'after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] after:-translate-x-1/2 '
  + 'after:transition-colors hover:after:bg-sidebar-border'

/** Applied on top of RESIZE_HANDLE_CLASS while a drag is in progress. */
export const RESIZE_HANDLE_ACTIVE = 'after:bg-primary hover:after:bg-primary'

interface Options {
  defaultWidth: number
  minWidth: number
  maxWidth: number
  /** Remembers the chosen width across sessions. */
  storageKey?: string
  /** Which side of the window the panel sits on; it is resized from the other edge. */
  anchor?: 'left' | 'right'
  /** Called with the final width when a drag ends (to snap it, for instance). */
  onResizeEnd?: (width: number) => void
}

/**
 * Width state + drag handlers for a resizable sidebar.
 *
 * Spread `handleProps` onto a strip on the free edge styled with `RESIZE_HANDLE_CLASS`,
 * and apply `width` to the sidebar's own style. `resizing` drives the active colour.
 */
export function useResizableSidebar({ defaultWidth, minWidth, maxWidth, storageKey, anchor = 'right', onResizeEnd }: Options) {
  const [width, setWidthState] = useState(
    () => readStored(storageKey, minWidth, maxWidth) ?? defaultWidth,
  )
  const [resizing, setResizing] = useState(false)
  const dragRef = useRef<{ startX: number; startW: number } | null>(null)
  // Mirrored so the pointerup handler persists the final width without depending on
  // the render that produced it.
  const widthRef = useRef(width)
  useEffect(() => { widthRef.current = width }, [width])

  const clamp = (w: number) => Math.max(minWidth, Math.min(maxWidth, w))

  function setWidth(value: number) {
    const next = clamp(value)
    widthRef.current = next
    setWidthState(next)
    persist(next)
  }

  const handleProps = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      dragRef.current = { startX: e.clientX, startW: width }
      setResizing(true)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!dragRef.current) return
      // A left-anchored panel grows as the pointer moves right; a right-anchored one
      // as it moves left.
      const moved = e.clientX - dragRef.current.startX
      const delta = anchor === 'left' ? moved : -moved
      const next = clamp(dragRef.current.startW + delta)
      widthRef.current = next
      setWidthState(next)
    },
    onPointerUp: (e: React.PointerEvent) => endDrag(e),
    // A cancelled pointer (the browser took the gesture) or a lost capture ends the drag as a
    // release does, rather than leaving the panel following a pointer that is gone.
    onPointerCancel: (e: React.PointerEvent) => endDrag(e),
    onLostPointerCapture: (e: React.PointerEvent) => endDrag(e),
  }

  function endDrag(e: React.PointerEvent) {
    if (!dragRef.current) return
    dragRef.current = null
    const target = e.target as HTMLElement
    if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId)
    setResizing(false)
    persist(widthRef.current)
    onResizeEnd?.(widthRef.current)
  }

  function persist(value: number) {
    if (!storageKey) return
    // Wrapped: a private window or blocked site data throws, and a sidebar that
    // cannot remember its width should still work.
    try { localStorage.setItem(storageKey, String(value)) } catch { /* not persisted */ }
  }

  return { width, setWidth, handleProps, resizing }
}

function readStored(key: string | undefined, min: number, max: number): number | null {
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return null
    const stored = Number(raw)
    if (Number.isFinite(stored) && stored >= min) return Math.min(stored, max)
  } catch { /* no stored preference */ }
  return null
}
