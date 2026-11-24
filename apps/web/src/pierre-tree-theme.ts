import type { CSSProperties, PointerEvent } from "react";

export const PIERRE_TREE_UNSAFE_CSS = `
  :host {
    --trees-bg-override: transparent;
    --trees-selected-bg-override: color-mix(in srgb, currentColor 12%, transparent);
    --trees-hover-bg-override: color-mix(in srgb, currentColor 7%, transparent);
    --trees-border-color-override: color-mix(in srgb, currentColor 14%, transparent);
    --trees-font-family-override: var(--font-sans);
    --trees-font-size-override: 0.75rem;
    /* VS Code's default gitDecoration colors (Light+/Dark+). */
    --trees-git-added-color-override: light-dark(#587c0c, #81b88b);
    --trees-git-modified-color-override: light-dark(#895503, #e2c08d);
    --trees-git-deleted-color-override: light-dark(#ad0707, #c74e39);
    --trees-git-renamed-color-override: light-dark(#007100, #73c991);
    --trees-git-untracked-color-override: light-dark(#007100, #73c991);
    --trees-git-ignored-color-override: light-dark(#8e8e90, #8c8c8c);
  }
  /* Folders show a dot in their strongest child's color instead of a letter, like VS Code. */
  [data-item-type='folder'][data-item-git-status]:not([data-item-git-status='ignored'])
    > [data-item-section='git'] > span { font-size: 0; }
  [data-item-type='folder'][data-item-git-status]:not([data-item-git-status='ignored'])
    > [data-item-section='git'] > span::after { content: '•'; font-size: var(--trees-font-size); }
  [data-truncate-content='visible'] { overflow: hidden; text-overflow: ellipsis; }
  [data-truncate-marker] { display: none; }
  button[data-type='item'], button[data-type='item']::before { border-radius: var(--radius-md); }
  svg[data-icon-name='t3-tree-icon-loading'] { opacity: 0.6; }
  @media (prefers-reduced-motion: no-preference) {
    svg[data-icon-name='t3-tree-icon-loading'] { animation: t3-tree-spin 1s linear infinite; }
  }
  @keyframes t3-tree-spin { to { transform: rotate(360deg); } }
`;

export function pierreTreeStyle(colorScheme: "light" | "dark"): CSSProperties {
  return {
    colorScheme,
    ["--trees-fg-override" as string]: "var(--contrast-foreground)",
    ["--trees-fg-muted-override" as string]: "var(--contrast-muted-foreground)",
    ["--trees-status-ignored-override" as string]: "var(--contrast-muted-foreground)",
  };
}

// Clipped labels are unreadable and the tree cannot scroll sideways, so a clipped row gets its full name as a native tooltip.
export function titleClippedPierreTreeRow(event: PointerEvent<HTMLElement>) {
  const row = event.nativeEvent
    .composedPath()
    .find(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.matches("button[data-type='item']"),
    );
  if (!row) return;
  const label = row.getAttribute("aria-label");
  const clipped = Array.from(
    row.querySelectorAll<HTMLElement>("[data-truncate-content='visible']"),
  ).some((element) => element.scrollWidth > element.clientWidth);
  if (label && clipped) row.title = label;
  else row.removeAttribute("title");
}
