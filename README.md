# armor-viewer

armor-viewer is a command-line tool that puts a Minecraft armor texture on a 3D model of Steve and saves the result as a PNG. You choose the pose, the camera angle and the background. It needs no GPU, and you don't need Minecraft installed.

![Steve walking in purple and orange armor in front of a Minecraft meadow](docs/example.png)

## Install

You need [Node.js](https://nodejs.org) 20 or later, and Git. Check your Node.js version with `node --version`.

1. Download the project and go into its folder:

   ```bash
   git clone https://github.com/TheMarstonConnell/armor-viewer.git
   cd armor-viewer
   ```

2. Install the dependencies. This also builds the tool.

   ```bash
   npm install
   ```

3. Add the `armor-viewer` command to your system:

   ```bash
   npm link
   ```

4. Check that it works:

   ```bash
   armor-viewer --help
   ```

If you would rather not run `npm link`, stay in the project folder and use `node dist/src/cli.js` wherever this page says `armor-viewer`.

Your first render downloads the Minecraft 26.4.1 client from Mojang, which is about 43 MB. The tool keeps Steve's skin and a few block textures in `~/.cache/armor-viewer`, then discards the rest. After that it works offline.

### Update

From the project folder:

```bash
git pull
npm install
```

### Uninstall

```bash
npm uninstall -g armor-viewer
```

Then delete the project folder and `~/.cache/armor-viewer`.

## Quick start

Minecraft armor comes as two texture sheets. Pass both:

```bash
armor-viewer --top layer_1.png --bottom layer_2.png
```

This writes `armor.png` to the current folder, replacing any file with that name.

| Option | Sheet | Covers | Where a mod or resource pack keeps it |
| --- | --- | --- | --- |
| `--top` | Layer 1 | Helmet, chestplate, boots | `textures/entity/equipment/humanoid/` |
| `--bottom` | Layer 2 | Leggings | `textures/entity/equipment/humanoid_leggings/` |

Before Minecraft 1.21.2, both sheets were in `textures/models/armor/`, with names ending in `_layer_1.png` and `_layer_2.png`.

You can pass only one of the two. Steve wears his normal clothes where there is no armor.

## Examples

The image at the top of this page:

```bash
armor-viewer --top layer_1.png --bottom layer_2.png --pose walk --view front-right --background minecraft --size 1280x720
```

The back of the armor, saved under another name:

```bash
armor-viewer --top layer_1.png --bottom layer_2.png --view back --output back.png
```

Every set in a resource pack, using a shell loop:

```bash
for top in humanoid/*.png; do
  name=$(basename "$top")
  armor-viewer --top "$top" --bottom "humanoid_leggings/$name" --output "render_$name"
done
```

## Poses

Pick one with `--pose`. The default is `stand`.

![The ten poses, each labeled with its name](docs/poses.png)

You can move any joint on top of a pose. Each of these options takes `pitch,yaw,roll` in degrees:

`--head` `--body` `--right-arm` `--left-arm` `--right-leg` `--left-leg`

| Angle | On an arm or leg | On the head |
| --- | --- | --- |
| pitch | Swings it forward | Looks up |
| yaw | Turns it toward Steve's left | Turns toward his left |
| roll | Lifts it out to the side | Tilts toward his left shoulder |

Negative numbers go the other way. If you leave a number out, the pose keeps its own value:

```bash
# Walk with the head turned to the right
armor-viewer --top layer_1.png --pose walk --head 0,-20

# Stand with the right arm straight out to the side
armor-viewer --top layer_1.png --right-arm ,,90
```

## Camera

Pick an angle with `--view`. The default is `three-quarter`.

`three-quarter` `front` `back` `left` `right` `front-left` `front-right` `back-left` `back-right` `top`

Left and right are Steve's, so `--view left` shows his left side.

For an exact angle, set `--yaw` and `--pitch`. If you set only one, the other comes from the view.

- `--yaw` moves the camera around Steve. 0 is the front, 90 is his left, 180 is the back and -90 is his right.
- `--pitch` moves the camera up or down. 90 is straight above, 0 is level and -90 is straight below.
- `--zoom` changes the size. 1 fits Steve to the image, and 2 makes him twice as big.

```bash
armor-viewer --top layer_1.png --yaw -60 --pitch 25 --zoom 1.5
```

## Backgrounds

Pick one with `--background`. The default is `white`.

![The white, blue and minecraft backgrounds](docs/backgrounds.png)

The `minecraft` background is a fixed picture, so it stays the same when you move the camera.

## All options

| Option | Short | Default | Value |
| --- | --- | --- | --- |
| `--top` | `-t` | | Layer 1 sheet |
| `--bottom` | `-b` | | Layer 2 sheet |
| `--output` | `-o` | `armor.png` | PNG file to write |
| `--size` | `-s` | `768x1024` | Width and height, 16 to 4096 pixels each |
| `--background` | `-g` | `white` | `white`, `blue` or `minecraft` |
| `--view` | `-v` | `three-quarter` | A name from [Camera](#camera) |
| `--yaw` | | from the view | Degrees |
| `--pitch` | | from the view | Degrees, -90 to 90 |
| `--zoom` | | `1` | Above 0, up to 20 |
| `--pose` | `-p` | `stand` | A name from [Poses](#poses) |
| `--head`, `--body`, `--right-arm`, `--left-arm`, `--right-leg`, `--left-leg` | | from the pose | `pitch,yaw,roll` in degrees |
| `--help` | `-h` | | Shows the options |

## Troubleshooting

**"An armor texture must be 64x32 or a whole multiple of it."** The file is not a standard armor sheet. 128x64 and 256x128 sheets work. Item icons, player skins and baby armor sheets don't.

**"Cannot write ... no such file or directory."** The tool doesn't create folders. Create the output folder first.

**"Cannot download the Minecraft textures."** The first render needs to reach `piston-data.mojang.com`. Check your connection or firewall and run the command again.

**`armor-viewer: command not found`.** Run `npm link` in the project folder. If it fails with a permission error, use `node dist/src/cli.js` instead.

**Leather armor is gray or the wrong color.** The game adds the dye color to leather armor, and this tool doesn't.

**Steve's clothes show between the leggings and boots.** The two sheets don't overlap. Extend the leggings down a couple of pixel rows.

## Development

```bash
npm run build
npm test
```

The source is TypeScript in `src/`. The tests use generated textures, so they don't download anything.

## Credits

The armor in these images is from [RandomLoot](https://github.com/TheMarstonConnell/randomloot). Steve's skin and the block textures belong to Mojang, so this repository doesn't include the texture files. This project is not affiliated with Mojang or Microsoft.
