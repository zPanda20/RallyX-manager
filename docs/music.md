# Soundtracks

Each track can have its own song. It plays behind the race sound and follows the race: calmer on the first lap, a build-up into the last one, and the drop as the leader starts the last lap. The songs are Luke's.

| File | What it does |
|---|---|
| `assets/music/*.ogg` | The songs. |
| `assets/music/songs.json` | Which track has which song, and which bars are for what. |
| `src/audio/music/songs.ts` | The types for that file. |
| `src/audio/music/conductor.ts` | Decides which bar comes next. Plain code with no browser parts. |
| `src/audio/music/musicPlayer.ts` | Plays the bars in the browser. |
| `src/audio/music/frame.ts` | Keeps that music going from menu to menu. |
| `src/audio/music/menuMusic.ts` | The calm music between races, and its slider. |

## How it follows the race

The song always plays at its own tempo, at any playback speed. Only the choice of bars changes, always on a bar line, so a new part starts within half a bar of the leader crossing the line (about a second).

- **Grid:** the end of `grid` lands exactly on lights out.
- **Laps before the last:** `levels`, calm to intense. A short race skips some, a long one stays on some for two laps. Each starts at `from` and then goes round in `loop`. The music also gets a little louder every lap.
- **Build-up:** the race is simulated in advance, so the song knows when the last lap starts. `build` begins early enough to end there. At 2× and 4× there is less time, so it comes in later (`enterAt`).
- **Last lap:** `last`, until the winner is home, then `end` once.
- **Replays:** the music plays on. The top moments after the race have level `reel` (counted from 0). It stops with the results, and pausing holds its place.

Viewers have a music slider in the sound panel (see [sound.md](sound.md)). N switches the music off and on.

## Between races

Two calm songs (`paddock-protocol.ogg` and `two-am-torque.ogg`) take turns in the menus, so the races feel more intense. After a race it's the other one's turn.

Every menu is its own page, and a page takes its sound with it when it closes. So the first menu you open stays open with the music, and shows the menus in a frame that fills the window (`frame.ts`). Only the frame changes page, and the address bar follows it. A race takes the whole window. A new menu page needs `menuPage(() => import('…'))` in its HTML, like the others, and its name in `MENUS`.

The slider in the corner is the same music volume as in the race. Browsers only play it after the first click or key on the site.

## Adding a song

1. Turn it into Ogg Opus. MP3 and M4A files can add a short silence at the start, which would put every cut off the beat:
   `ffmpeg -i song.m4a -vn -map_metadata -1 -c:a libopus -b:a 144k assets/music/<name>.ogg`
2. Find the tempo and the first downbeat. `firstBeat` is where bar 0 starts in the file, in seconds, a few milliseconds before the hit. Bar n starts at `firstBeat + n × 240 / bpm`. Check this near the end too: if the recording slips off its own beat somewhere, list it in `slips`, and the game cuts it out.
3. Add the track to `songs.json`. All parts are in whole bars.
4. `npm run music -- <track id> --laps 4` checks the entry, simulates a race and prints what plays when. Try 4, 5 and 6 laps, and `--speed 2` and `4`.
5. Set `gainDb` so that it is as loud as the others. Redline in Luanda is 0, and its last lap measures about −11.4 LUFS.

Every song has its own tempo: the drum and bass ones are at 160 to 176, the rest at 120 to 137. Two are slower: Curva Final at 104.75 and Carrera Prohibida at 96. Their bars last more than 2 s, so a change could be over a second off the line. They're listed at double speed (209.5 and 192), which makes every "bar" in `songs.json` half a real one and halves that error. Their parts still start and end on real bars.

Three songs needed help. Asphalt Teeth wandered between 135 and 136 bpm, so `asphalt-teeth.ogg` was made from a copy with every bar at 135.5 (0.4% faster or slower, too little to hear). Redline Tango has one and a half bars of silence before its drop, and `slips` takes the half bar out to keep the count. Curva Final slowed for a moment about every 16 seconds, a tenth of a second each time, so `curva-final.ogg` was made from a copy with those tenths taken out in small cuts. The pitch stays the same.

What makes a song easy to fit: one steady tempo all the way through, 4/4, and parts of 8 or 16 bars that sound right when they repeat.
