![Rytvek: drum machine and break slicer for the browser](docs/banner.png)

# Rytvek

Rytvek is a drum machine and break slicer that runs in your browser. Shape seven synthesized drum voices, sequence them alongside chopped breaks, then export the result as loops, one-shot kits or editable projects. The whole app is a single HTML file that works offline.

**Version 0.1** · [Quick start](#quick-start) · [Features](#features) · [Guide](docs/GUIDE.md) · [Development](#development) · [Credits and license](#credits-and-license)

![The Rytvek sequencer and voice editor](docs/screenshot.png)

## Quick start

1. With Node 22.12+ or 24 installed, build the app:

   ```bash
   git clone https://github.com/sbsmnt/rytvek.git
   cd rytvek
   npm ci
   npm run build
   ```

2. Open `dist/index.html` in a current desktop browser. You can move this file anywhere.
3. Turn the master volume down, then press **Play** to hear the demo pattern.
4. Click steps to add or remove hits. Click a voice name to hear it and edit its sound.

To chop a break, click **+ Sample track**, then **Upload a sample** and choose a drum loop of your own. The projects in [`examples`](examples) have chop patterns ready to use with it.

| Control                    | Action                       |
| -------------------------- | ---------------------------- |
| `Space`                    | Play or stop                 |
| `Cmd`/`Ctrl` + `Z`         | Undo, or redo with `Shift`   |
| `1`–`7`                    | Audition a voice             |
| `Shift`-click a step       | Write an accented hit        |
| Right-click or hold a step | Velocity, locks and audition |
| `Alt`-click a synth step   | Edit its parameter locks     |
| Drag a hit along its row   | Move it, or copy with `Alt`  |
| `Shift`-drag a dial        | Fine adjustment              |
| Double-click a dial        | Reset                        |

## Features

**Sequencing**

- Four patterns per project, each 16, 32, 48 or 64 steps long
- Song view that chains patterns in any order, with repeats
- Velocity, accents, retriggers and parameter locks on individual steps
- Undo and redo for steps, patterns and the song
- A beat generator with Breakcore, IDM, Drum & bass, Techno, EBM and Industrial styles

**Sound**

- Kick, two toms, snare, cymbal, and closed and open hats, rendered in WebAssembly
- Two LFOs and two envelopes per voice, drawn as you set them, with both hats sharing one set
- A seeded sound generator for one voice or the whole kit
- A mixer with live peak meters, mute and solo

**Breaks**

- A sample track for your own breaks and loops, up to 16 MB and 60 seconds
- 8 to 64 slices with adjustable cut points and 2× or 4× retriggers
- A chop generator with Breakcore, Jungle and Drum & bass styles

**Export and sync**

- Stereo WAV export of one pattern, all four in sequence or the whole song, as a loop or with its release tail
- Digitakt II projects with your patterns, plus the samples to load into them
- One-shot WAV kits for samplers, including slices from the sample track, with steps for Digitakt II and Tonverk in the guide
- Editable JSON projects, plus a project list saved in the browser or a folder
- MIDI clock and transport sync, as leader or follower

The [guide](docs/GUIDE.md) covers each of these in detail.

## Browser support

The sequencer, synthesis and audio export work from the local file. MIDI sync and folder access need Chrome or Edge, with the app served from localhost or HTTPS.

Browser storage is best effort, especially for local files. Use **Export → Project JSON** to keep a copy of your work.

## Development

Requires Node 22.12+ or 24.

```bash
npm ci
npm run dev
```

| Command         | Purpose                                   |
| --------------- | ----------------------------------------- |
| `npm run dev`   | Start the development server              |
| `npm test`      | Run the signal, project and timing checks |
| `npm run build` | Build the single-file app into `dist`     |
| `npm run dsp`   | Recompile the WebAssembly module          |

The compiled module is already embedded in `src/wasm.js`, so you only need `npm run dsp` after changing `dsp/voice.c` or `dsp/sine.h`. It requires Zig 0.13.0. Set `ZIG` to the executable path if it is not on your `PATH`, then run the tests and build again. Without WebAssembly, the app falls back to an earlier JavaScript synthesis model that sounds different.

## Credits and license

Rytvek is licensed under [GPL-3.0-only](LICENSE). Components under other licenses are listed below.

### Synthesis engine

The drum voices are a modified, partial port of the [LXR-02 firmware](https://github.com/erica-synths/lxr-desktop-app) at commit `a6350a25436d5a443e2f059d0c6a81e6fd77fdce`. Original firmware copyright (C) 2012-2026 Erica Synths. Modified 18 December 2026. See [NOTICE.md](NOTICE.md) for the full copyright and trademark terms.

Rytvek is an unofficial, independent project. It is not affiliated with or approved by Erica Synths.

<details>
<summary>What was adapted</summary>

- `dsp/sine.h` contains the original 4097-entry table from `DSPAudio/wavetable.c`.
- `dsp/voice.c` adapts `calcFmSineBlock` from `Oscillator.c`, `DecayEg_calcSlopeValue` from `Decay.c`, `distortion.c`, and the alternate two-pole filter branch from `ResonantFilter.c`.
- The voices follow the firmware topology: three pitch-swept drum oscillators with FM, noise plus pitched snare, and dual-modulator cymbal and hats.
- Web Audio plays cached floating-point hits with synthesized clicks and simplified modulation. A JavaScript scheduler handles playback.
- Hardware preset compatibility, the full modulation matrix, master FX and the original song mode are not included. Existing kits may sound different.

</details>

### Break recordings

This repository contains no audio samples. Without any, the break slicer asks you to upload one, and the drum voices play as normal.

To build samples into the app, put them in `src/audio` and run `npm run build` again. Every WAV, MP3, OGG, FLAC, M4A or AAC file there appears in the sample list. Each file adds about a third more than its own size to `dist/index.html`, so keep them short.

Git ignores `src/audio` and `dist`. A build embeds your samples, so do not publish its `dist/index.html` unless you have permission to distribute them. The example projects were made with three KAB1 Amen break recordings, which are not covered by the software license.

### Digitakt II projects

The project writer in `src/digitakt.js` follows public format research from [dt_song_mgmt](https://github.com/zhelnov/dt_song_mgmt) and [Elektron Project Companion](https://github.com/Claptom-music/elektron-project-companion). `src/digitakt-blank.js` holds the default records of an empty project. Digitakt is a trademark of Elektron, which has not approved this project.

### Interface and libraries

| Component                                                                          | Use                                     | License                                |
| ---------------------------------------------------------------------------------- | --------------------------------------- | -------------------------------------- |
| Eira UI                                                                            | Interface components, tokens and motion | [MIT](EIRA-LICENSE)                    |
| [Wipeout HD Fury](https://fontstruct.com/fontstructions/show/208353) by floor-3013 | Logo, banner and favicon                | [CC BY-SA 3.0](WIPEOUT-FONT-NOTICE.md) |
| Space Grotesk                                                                      | Interface text                          | [OFL 1.1](Space-Grotesk-LICENSE)       |
| IBM Plex Mono                                                                      | Numeric readouts                        | [OFL 1.1](IBM-Plex-LICENSE)            |
| fflate                                                                             | ZIP creation                            | [MIT](FFLATE-LICENSE)                  |
