/**
 * Keeps the menu music playing while you go from menu to menu. The page you open stays open with the music,
 * and shows the menus in a frame that fills it. Only the frame changes page. Races get the whole window.
 */
const FRAME = 'menu-page';
/** A frame tells the page around it that a menu is ready. */
const READY = 'rallyx-menu-ready';

/** The menus, by the file they are in. Links to anything else leave the frame. */
const MENUS = /\/(index\.html|season\.html|new-season\.html|spectator\.html|credits\.html)?$/;

/** Every menu page starts here. `run` loads what the page does: only in the frame, so it never runs twice. */
export async function menuPage(run: () => Promise<unknown>) {
  if (window.frameElement?.id !== FRAME) return openFrame();
  document.addEventListener('click', (e) => {
    const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (link && !link.target && (link.origin !== location.origin || !MENUS.test(link.pathname))) link.target = '_top';
  }, true);
  await run();
  window.parent.postMessage(READY, location.origin);
}

async function openFrame() {
  const { wakeMenuMusic } = await import('./menuMusic');
  const frame = document.createElement('iframe');
  frame.id = FRAME;
  frame.title = 'Menu';
  frame.src = location.href;
  addEventListener('message', (e) => {
    const page = frame.contentWindow;
    if (e.data !== READY || e.source !== page || !page) return;
    // The address bar, so reloading or sharing gives this menu.
    history.replaceState(history.state, '', page.location.href);
    document.title = page.document.title;
    // Browsers wait for a click or key before they allow sound, and those happen in the frame.
    for (const type of ['pointerdown', 'keydown']) page.addEventListener(type, wakeMenuMusic);
    page.focus();
  });
  document.body.replaceChildren(frame, ...document.querySelectorAll('#menu-music'));
  document.body.className = 'menu-frame';
}
