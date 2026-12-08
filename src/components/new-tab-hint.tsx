import { NEW_TAB_HINT_ID } from '../lib/external-link';

/**
 * The description shared by every link that uses `externalLink`. It is never
 * shown or read on its own; screen readers read it after the name of a link
 * that points at it with `aria-describedby`. Rendered once, in the root layout.
 */
export default function NewTabHint() {
  return (
    <span id={NEW_TAB_HINT_ID} hidden>
      Opens in a new tab
    </span>
  );
}
