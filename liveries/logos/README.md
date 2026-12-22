# Team logos

One logo per team, copied from its livery, on a transparent background. For the TV broadcast, menus and any other graphics.

| File | Use |
|---|---|
| `<teamId>-on-dark.svg` | On dark panels (the broadcast graphics) |
| `<teamId>-on-light.svg` | On white or light panels |
| `.png` with the same names | 512 × 512, for apps that don't take SVG |

`<teamId>` is the team's `id` in `data/teams.json`, e.g. `veyra-motorsport-on-dark.svg`. All 27 teams have all four files. Every logo is centred in a square with the same margin, so they line up in a list.

In the game:

```ts
const logos = import.meta.glob('../../liveries/logos/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const logoUrl = (teamId: string, on: 'dark' | 'light' = 'dark') => logos[`../../liveries/logos/${teamId}-on-${on}.svg`];
```

The logos are traced from marks about 60 to 100 px wide on the livery PNGs. They look clean up to about 150 px. Larger than that, small bumps show on some edges, so redraw a logo before using it bigger.

Some logos only existed in a colour that wouldn't show on one of the backgrounds. Those versions are recoloured with the team's own colours: Nulltrace, Tideglass, Vantor, Monarch and Imperial on light; Paxon, Halcyon, Duneforge and Sakura on dark.
