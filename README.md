# armor-viewer

Render Minecraft armor textures on a posed 3D model of Steve and save the result as a PNG.

## Install

Requires Node.js 20 or later.

```bash
npm install
npm link
```

`npm link` makes the `armor-viewer` command available everywhere. Without it, run `node dist/src/cli.js`.

The first render downloads the Minecraft 26.4.1 client from Mojang (about 43 MB). It keeps only the textures it needs, in `~/.cache/armor-viewer`. Later renders work offline. Mojang owns those textures, so they are not part of this repository.

## Use

```bash
armor-viewer --top ruby_layer_1.png --bottom ruby_layer_2.png
```

| Option | Values | Default |
| --- | --- | --- |
| `-t`, `--top` | Layer 1 sheet: helmet, chestplate, boots | |
| `-b`, `--bottom` | Layer 2 sheet: leggings | |
| `-o`, `--output` | PNG to write, replacing any existing file; its folder must exist | `armor.png` |
| `-s`, `--size` | Width and height in pixels, 16 to 4096 each | `768x1024` |
| `-g`, `--background` | `white`, `blue`, `minecraft` | `white` |
| `-v`, `--view` | `three-quarter`, `front`, `back`, `left`, `right`, `front-left`, `front-right`, `back-left`, `back-right`, `top` | `three-quarter` |
| `--yaw` | Camera orbit in degrees: 0 front, 90 his left, 180 back, -90 his right | from the view |
| `--pitch` | Camera height in degrees: 90 above, 0 level, -90 below | from the view |
| `--zoom` | 1 fits Steve to the image | `1` |
| `-p`, `--pose` | `stand`, `walk`, `run`, `sit`, `sneak`, `attack`, `aim`, `wave`, `cheer`, `t-pose` | `stand` |

At least one of `--top` and `--bottom` is required. Left and right always mean Steve's own left and right.

### Adjust a pose

`--head`, `--body`, `--right-arm`, `--left-arm`, `--right-leg`, and `--left-leg` each take `pitch,yaw,roll` in degrees:

- **pitch** swings a limb forward, or makes the head look up.
- **yaw** turns toward Steve's left.
- **roll** lifts a limb outward, or tilts the head to his left.

Values you leave out keep the preset's angle. This walks with the right arm raised to the side and the head turned:

```bash
armor-viewer -t ruby_layer_1.png -b ruby_layer_2.png --pose walk --right-arm ,,90 --head 0,-20 -g minecraft
```

## Texture format

Sheets use the standard 64x32 armor layout, or any whole multiple of it for high-resolution packs. As in the game, a pixel is either solid or invisible; partial transparency is not blended. Leather dye colors are not applied.

## Develop

```bash
npm test
```
