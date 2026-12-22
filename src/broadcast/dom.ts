/** Small helpers for the overlays. */
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Set text only when it changed (cheap enough to call every frame). */
export function setText(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

export function setClass(el: Element, name: string, on: boolean) {
  if (el.classList.contains(name) !== on) el.classList.toggle(name, on);
}

/** The two team colours as one block, split on the slant. Outlined, so black and white teams show up too. */
export const teamStripe = ([a, b]: [string, string]) => `linear-gradient(115deg, ${esc(a)} 0 62%, ${esc(b)} 62%)`;
