/** The full-screen button (and the F key). It shows the whole page, so the graphics and controls stay on the picture. */

/** The whole picture on a phone means the phone on its side. Not every browser has this, and laptops refuse it. */
type LockableOrientation = ScreenOrientation & { lock?(to: 'landscape'): Promise<void> };

export function setUpFullscreen(button: HTMLButtonElement) {
  // An iPhone only shows videos full screen: no button there.
  button.hidden = !document.fullscreenEnabled;
  if (button.hidden) return;

  async function toggle() {
    if (document.fullscreenElement) return document.exitFullscreen();
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Leaving full screen undoes this by itself.
    await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
  }
  // Refused: the race simply plays on as it was.
  const press = () => void toggle().catch(() => {});

  button.onclick = press;
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'f' || e.key === 'F') press();
  });

  // Escape and the phone's back gesture leave full screen too, so follow the browser and not the button.
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement !== null;
    button.classList.toggle('on', on);
    button.title = on ? 'Leave full screen (F)' : 'Full screen (F)';
    button.setAttribute('aria-label', button.title);
  });
}
