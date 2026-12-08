/** Id of the hidden "Opens in a new tab" text rendered once by `NewTabHint`. */
export const NEW_TAB_HINT_ID = 'new-tab-hint';

/**
 * Props for a link to another site: it opens in a new tab without giving the
 * new page access to this one, and screen readers announce "Opens in a new
 * tab" as its description (the link's name is left unchanged).
 */
export const externalLink = {
  target: '_blank',
  rel: 'noopener noreferrer',
  'aria-describedby': NEW_TAB_HINT_ID,
} as const;
