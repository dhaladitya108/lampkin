# Lampkin

A 3D maze chase you play in the browser. You are a little walking lantern in a hedge garden at night. Gather every moonseed, and don't let the garden put out your light.

**[Play it in your browser](https://dhaladitya108.github.io/lampkin/)**

[![Lampkin gameplay: catching chasers, the whole maze, and a new garden](docs/demo.gif)](https://dhaladitya108.github.io/lampkin/demo.mp4)

[Watch the full demo with sound](https://dhaladitya108.github.io/lampkin/demo.mp4) (34 seconds)

## Play

| Key | What it does |
| --- | --- |
| Arrows or WASD | Walk |
| C | Camera: follow or top |
| T | Night or evening |
| P | Pause |
| M | Sound |

On a phone, swipe to walk.

- **Moonseeds** are worth 5. Collect them all to reach the next garden.
- **Pink flowers** scare the chasers for a few seconds. Touch a scared one to send it back to the well.
- **Golden acorns** are worth 250 and don't stay long.

## The chasers

- **Bristle** comes straight for you.
- **Duskwing** flies to where you are heading.
- **Grump** guards the pink flower nearest to you.
- **Morel** wanders until it sees you.

## Run it yourself

```sh
npm install
npm run dev
npm test
```

Add `?demo` to the address to watch the computer play.

## How it looks the way it does

The lighting ideas come from [Gali · Day & Night](https://github.com/dhaladitya108/gali-day-and-night), rewritten for a garden that changes every level:

- Lamp light is worked out once per garden, with shadows and one soft bounce, then stored in a small texture (`src/light.js`).
- Your lantern is a live light, so hedges and chasers throw moving shadows.
- Mist, glowing air round the lamps, corner shading, bloom and film grain are added after the scene is drawn (`src/post.js`).
- The garden is cut into squares, and only the squares on screen are drawn (`src/chunks.js`). Phones also draw a little less sharply, so they stay smooth.
- Leaves, stone, sounds and mazes are all made by code. The game loads no image or audio files.

Built with [Three.js](https://threejs.org). The title font is Young Serif.
