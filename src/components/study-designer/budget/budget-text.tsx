import { Fragment, type ReactNode } from "react";

/**
 * A label with elements in its placeholders: "Total : {amount}" with the amount in bold. The
 * label keeps each language's punctuation (a space before the colon in French).
 */
export function withSlots(label: string, slots: Record<string, ReactNode>): ReactNode {
  const parts = label.split(/(\{[a-z]+\})/);
  return parts.map((part, i) => {
    const key = /^\{([a-z]+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{key !== undefined && key in slots ? slots[key] : part}</Fragment>;
  });
}

/** A label whose `{amount}` is an element. */
export const withAmount = (label: string, amount: ReactNode): ReactNode => withSlots(label, { amount });
