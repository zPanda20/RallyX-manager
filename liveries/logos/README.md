# Team logos

One logo per team, copied from its livery, on a transparent background. For the TV broadcast, menus and any other graphics.

| File | Use |
|---|---|
| `<teamId>-on-dark.svg` | On dark panels (the broadcast graphics) |
| `<teamId>-on-light.svg` | On white or light panels |
| `.png` with the same names | 512 × 512, for apps that don't take SVG |

`<teamId>` is the team's `id` in `data/teams.json`, e.g. `veyra-motorsport-on-dark.svg`. Every team has all four files. Every logo is centred in a square with the same margin, so they line up in a list.

In the game:

```ts
const logos = import.meta.glob('../../liveries/logos/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const logoUrl = (teamId: string, on: 'dark' | 'light' = 'dark') => logos[`../../liveries/logos/${teamId}-on-${on}.svg`];
```

The logos are traced from marks about 60 to 100 px wide on the livery PNGs. They look clean up to about 150 px. Larger than that, small bumps show on some edges, so redraw a logo before using it bigger.

Some logos only existed in a colour that wouldn't show on one of the backgrounds. Those versions are recoloured with the team's own colours: Nulltrace, Tideglass, Vantor, Monarch and Imperial on light; Paxon, Halcyon, Duneforge and Sakura on dark.

Outlaw Performance (the panther heads) and Raven Shadows are cut from Luke's own graphics.

The 21 heritage teams' SVGs hold a 256 px picture cut from Luke's logo files, so they also stop at about 150 px. Danseker's lion skull and Shadow's hood are drawn for the game, so those two are sharp at any size.

Zugvogel Rennsport (`shell-racing`, a wild goose) and Midnight Pack (`nvidia-racing`, a wolf in front of the moon) have logos of their own, also drawn for the game. Their team ids still carry the old names so that saved seasons keep working.

Phantom Talon (`phantom-circuit-racing`) was Phantom Circuit Racing until it became one team with Talon, from the livery garage. Its logo is the old mask with three gold claw marks, sharp at any size. Its id keeps the old name for the same reason.

Copperline Racing (`oakley-racing`) was Oakley Racing until it got a name of its own. Its logo is the three stripes of its cars bent into a C, sharp at any size. Oakley is still on the cars, as a sponsor. Here too the id keeps the old name.

The sponsor teams' logos are sharp at any size. Monster is traced from an official logo picture. The North Face and the Red Bull bulls are real logo artwork, with the Red Bull name set in a similar font. Scalextric, BackPocket, JF Design and Muc-Off are close redraws, not official files. These brands belong to their owners.
