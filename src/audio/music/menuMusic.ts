/**
 * The calm music between races. frame.ts keeps it going from menu to menu. Two songs take turns, and after a
 * race it's the other one's turn. Uses the race's music slider.
 */
import paddockProtocol from '../../../assets/music/paddock-protocol.ogg?url';
import twoAmTorque from '../../../assets/music/two-am-torque.ogg?url';
import { MASTER, MUSIC_LEVEL, readVolumes, saveVolumes, STANDARD } from '../volumes';
import './menuMusic.css';

const SONGS = [paddockProtocol, twoAmTorque];
/** Which song, and how far in (s), for a reload. Lasts as long as the tab. */
const PLACE = 'rallyx-menu-music';
/** Fades in over this long (s). */
const FADE = 0.8;

const { volumes, muted: wasMuted } = readVolumes();
let muted = wasMuted;
/** Where the slider was before the music was switched off. */
let musicWas = volumes.music || STANDARD.music;
let fade = 0;

const audio = new Audio();
audio.preload = 'auto';
let { song, time } = readPlace();
if (/\/race(\.html)?$/.test(referrerPath())) {
  song = (song + 1) % SONGS.length;
  time = 0;
}
load(time);

function referrerPath(): string {
  try {
    const from = new URL(document.referrer);
    return from.origin === location.origin ? from.pathname : '';
  } catch {
    return '';
  }
}

function readPlace(): { song: number; time: number } {
  try {
    const p = JSON.parse(sessionStorage.getItem(PLACE) ?? 'null') as { song: number; time: number } | null;
    if (p && SONGS[p.song] && p.time >= 0) return p;
  } catch {
    // No storage, or something else in it.
  }
  // A new visit: either song may come first.
  return { song: Math.floor(Math.random() * SONGS.length), time: 0 };
}

function savePlace() {
  try {
    sessionStorage.setItem(PLACE, JSON.stringify({ song, time: audio.readyState ? audio.currentTime : time }));
  } catch {
    // Then the next page starts a song afresh.
  }
}

function load(from: number) {
  time = from;
  audio.src = SONGS[song];
  if (from > 0) audio.addEventListener('loadedmetadata', () => (audio.currentTime = from), { once: true });
}

const wanted = () => !muted && volumes.music > 0 && !document.hidden;

function play() {
  if (!wanted() || !audio.paused) return;
  fade = 0;
  // Refused until the first click or key on the site: the listeners below try again then.
  audio.play().then(fadeIn, () => {});
}

function fadeIn() {
  let before = performance.now();
  const step = (now: number) => {
    fade = Math.min(1, fade + Math.max(0, now - before) / 1000 / FADE);
    before = now;
    setLevel();
    if (fade < 1 && !audio.paused) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setLevel() {
  audio.volume = MASTER * MUSIC_LEVEL * volumes.music * fade;
}

audio.addEventListener('ended', () => {
  song = (song + 1) % SONGS.length;
  load(0);
  play();
});
audio.addEventListener('error', () => console.warn('no menu music:', audio.error?.message));
for (const type of ['pointerdown', 'keydown']) addEventListener(type, play);
document.addEventListener('visibilitychange', () => (document.hidden ? audio.pause() : play()));
addEventListener('pagehide', () => {
  savePlace();
  audio.pause();
});
addEventListener('pageshow', play);

/** For clicks and keys this page doesn't see itself. */
export const wakeMenuMusic = play;

// The slider, in the corner of the page.
const box = document.createElement('div');
box.id = 'menu-music';
box.innerHTML = '<button type="button" title="Music on/off"></button><input type="range" min="0" max="1" step="0.05" aria-label="Music volume" title="Music volume, in races too" />';
const button = box.querySelector('button')!;
const slider = box.querySelector('input')!;

function apply() {
  const on = !muted && volumes.music > 0;
  button.textContent = on ? '🔊' : '🔇';
  button.setAttribute('aria-label', on ? 'Switch the music off' : 'Switch the music on');
  slider.value = String(on ? volumes.music : 0);
  setLevel();
  if (on) play();
  else audio.pause();
}

slider.oninput = () => {
  volumes.music = Number(slider.value);
  if (volumes.music > 0) musicWas = volumes.music;
  muted = false;
  saveVolumes(volumes, muted);
  apply();
};
button.onclick = () => {
  const on = !muted && volumes.music > 0;
  volumes.music = on ? 0 : musicWas;
  muted = false;
  saveVolumes(volumes, muted);
  apply();
};
document.body.append(box);
apply();
