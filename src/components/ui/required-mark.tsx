/**
 * The red asterisk after the label of a field that must be filled, as Linkr marks them.
 * Hidden from screen readers: the field itself carries `aria-required`.
 */
export function RequiredMark() {
  return <span className="text-destructive" aria-hidden="true"> *</span>
}
