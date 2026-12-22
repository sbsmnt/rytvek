# Rytvek guide

Everything the app does, in detail. For an overview and installation, see the [README](../README.md).

- [Basics](#basics)
- [Sequencer](#sequencer)
- [Sound](#sound)
- [Sample track and breaks](#sample-track-and-breaks)
- [Song](#song)
- [Projects and patterns](#projects-and-patterns)
- [Audio export](#audio-export)
- [MIDI synchronization](#midi-synchronization)
- [Appearance](#appearance)

## Basics

- Click a voice name to hear it and bring up its controls. Keyboard keys 1–7 audition lanes. Space toggles transport outside text fields and keyboard-focused buttons.
- Drag a dial vertically. Hold Shift for fine changes, use arrow keys for precise edits, or double-click to reset. Changes affect subsequent hits. The display shows the rendered hit. Both hats share all controls except decay and choke one another.
- Click a step to toggle it. Shift-click or enable Accent to write louder hits. Drag a hit sideways to move it to another step on its row, with its velocity, retrigger and locks. It replaces the step it lands on. Hold Alt while you let go to copy it instead, or press Escape to put it back. M mutes and S solos. On narrow screens swipe the grid horizontally from an empty step.
- A–D switch patterns immediately, subject to the 90 ms scheduling window. All four share one kit. Copy replaces the next slot (D wraps to A). Clear empties the current pattern.
- Undo and Redo step through your last 100 edits, in the Pattern and Song views alike. Use the buttons, Cmd+Z and Shift+Cmd+Z on a Mac, or Ctrl+Z and Ctrl+Y. They cover steps, accents, velocities, retriggers, locks, pattern lengths and song blocks. One drag of a slider or knob counts as one edit. Undo opens the pattern or view where the edit was made. Tempo, voice sounds, mixer, names and slicer settings are not included, and loading a project clears the history.
- Export → Project JSON downloads an editable Rytvek project. Import replaces the current project with a project file. Export before loading another. Browser storage is best effort, especially on file URLs. Mute and solo are saved.

## Sequencer

### Longer patterns and parameter locks

Select 16, 32, 48 or 64 steps independently for each pattern. Select a page to edit it or enable Follow to track playback. Shortening a pattern preserves hidden steps. Clear removes the entire pattern including hidden steps, velocities and locks. Copy replaces the destination length, steps, velocities and locks.

Choose Edit locks from the step menu, click Locks then pick a synth pad, or Alt-click a synth pad. Selecting an empty pad in lock editing mode creates a hit. Adjust any of the eight knobs, then press Done. Only edited parameters override the kit for that hit. The colored readouts show overrides. Preview the selected step with the headphones button. Double-click one dial to release its override or use Clear locks for that hit. Removing a hit deletes its locks and velocity. Undo covers dial changes too.

### Step menu and velocity

Right-click a pad, press and hold on touch, or use Shift+F10 on a focused pad. Alternatively, enable Inspect and tap a pad. Inspecting an empty step leaves it empty until you select Add hit or Add slice. Escape closes the menu.

- Adjust Velocity from 1 to 127. The default 127 follows the voice at its full configured level. A value of 64 plays at about half that amplitude. Changes to voice Level, Level locks, modulation, accents and mixer gain still apply. Reset restores 127. The sample lane applies velocity to each retrigger.
- Accent turns the louder hit on or off. The sample lane has no accent, so use Velocity there.
- Retrigger repeats the hit. Rate sets the speed: 1/16 is one hit per step, 1/32 is two, and 1/12, 1/24 and 1/48 are triplets. Length sets how long it repeats, from half a step to 8 steps. Fade lowers the hits to half or to silence over that length, or brings them in from silence. The menu shows the number of hits, and so does the ×N on the pad. The next step on the same voice ends the repeats early, and the two hats share a voice. Slices painted with 2× or 4× show up here as 1/32 or 1/64 for one step.
- Edited steps show a velocity bar. Synth steps also show the number. Sample steps keep their slice and repeat labels. Choose Audition to preview the hit.
- A padlock marks steps with synth parameter locks. The menu shows the original voice value and the override for each lock. Remove one with its ×, or use Clear all to release the step’s locks without changing velocity. Choose Edit locks to adjust the values below the sequencer.

### Page editing

Set Steps to 32 or higher. Right-click a page number or click its chevron and choose Copy steps. Open another page menu to paste. The clipboard captures all lanes including rests, accents, velocities, retriggers and locks, even when switching pattern slots. Paste replaces exactly 16 steps. Clear steps removes only that page. Undo reverses these operations. The separate Copy icon in the top toolbar still copies a full pattern to the next slot.

### Generate beat

Choose the dice button, select Breakcore, IDM, Drum & bass, Techno, EBM or Industrial and adjust Density. Reroll changes the supporting hits around the style's rhythmic anchors. The grid previews the result. Select either the whole active pattern length or the page shown when opening the dialog. Apply beat replaces synth notes, velocities and locks in that range and preserves tempo, hidden steps, other slots, mixer and kit. Undo restores the previous grid. Tempo suggestions are informational.

## Sound

### Sound generator

Choose Sound in the voice editor. Select one voice or the whole kit. Seed makes the result repeatable, Variation sets the random range, Body shapes pitch and length, and Grit changes modulation, click and drive. Preview with the colored voice buttons. Apply keeps the existing levels, modulation and locks.

### Voice modulation

Expand Modulation below the knobs. Each of six voices has two LFOs and two attack/release envelopes. Open and closed hats share the sixth voice. Pick one target for each source. A signed depth of 10% moves a parameter by up to one tenth of its range. Sources add to the locked or kit value and clip to the parameter range. Set the target to Off to bypass it.

Sync uses quarter-note beats from internal or incoming MIDI tempo, with T for triplets and D for dotted notes. Free runs at 0.01–30 Hz on the audio clock. Pick a shape from its drawing: sine, triangle, square, saw or random sample-and-hold. Each envelope also shows its curve, which follows Attack and Release. Each envelope starts on a hit, rises over Attack then falls over Release. A short voice can end before a long envelope finishes. Try a sustained tom with a 10% pitch envelope, zero attack and 80 ms release, then a slow synced LFO on filter frequency.

The engine calculates control values every 64 samples and interpolates them in WebAssembly during each rendered hit. Phase advances across hits. The scope previews a reference hit at phase zero. Parameter edits and tempo changes affect newly scheduled hits. Existing tails retain their computed curves. Modulations belong to the voice across all patterns.

### Mixer

Live meters show each channel’s post-fader sample peak before master gain and compression. White markers hold peaks for 900 ms and then fall. The numeric value below each fader shows its gain setting. Analysis runs only while the mixer is open. Play and Stop control the same transport as the main window.

Open Mixer with the fader icon. Up to eight Eira faders trim the voices from silence to +6 dB after modulation and locks, before master gain and compression. Double-click for 0 dB. M and S share the sequencer mute and solo state. Fader settings are saved with projects. On narrow screens swipe horizontally to reach all channels.

## Sample track and breaks

Use Import to load [Cut04-Shatter.rytvek.json](../examples/Cut04-Shatter.rytvek.json). If the break slicer asks for a sample, upload a two-bar drum loop. Press Play. A plays the original order, B rearranges the chops, C adds synthesized drums and D adds retriggers. Try the other two examples to compare styles. The examples were made with three KAB1 Amen recordings that are not part of the repository. See [Break recordings](../README.md#break-recordings) to add samples to your own build.

- Choose + Sample track to add a lane. It starts with the first sample built into the app from src/audio. If there are none, it asks you to upload one. Use Load audio at any time for a local file up to 16 MB and 60 seconds. One sample, its tuning and cut points are shared across A–D. Disable lane keeps its steps.
- For a two-bar loop, set Source bars to 2, choose Match, then Original order. The Amen edits match at 174 BPM and 32 steps. Match sets pattern length and resets sample tuning. With the internal clock it also changes tempo and clears swing. With external MIDI it retains the incoming tempo. Sync varies playback rate, so pitch follows tempo. Free plays at the source rate before pitch adjustment.
- Select 8, 16, 32 or 64 slices. The default 32 corresponds to sixteenths on these breaks. Pick a waveform segment to hear it. Adjust Start and End to move a boundary shared with its neighbor. Changing source or slice count resets boundaries. Stored slice numbers wrap to the new count.
- Pick 1×, 2× or 4× and click sample steps to place that slice. Click the identical assignment again to erase. Open the step menu to audition the slice with its velocity or choose Pick slice to reuse it. Each trigger chokes the previous one. Repeat settings retrigger within the step. The synth locks and accents apply only to synth lanes.
- Choose Breakcore, Jungle or Drum & bass. Adjust density, slice variation and retriggers. Generate chops uses the displayed seed and Regenerate advances it. The operation affects the current pattern’s visible length, across all pages. Undo restores the previous sample steps. Generating synth beats leaves the sample lane unchanged.

## Song

Choose Song beside Play to arrange patterns A–D in the order you want to hear them. Choose Pattern to go back to the sequencer.

- Click A, B, C or D to add a block. It goes after the selected block, or at the end when nothing is selected. A song holds up to 64 blocks.
- Use − and + on a block to play its pattern 1 to 16 times in a row.
- Drag a block to move it. You can also select it and use Move earlier and Move later, or Shift with the left and right arrow keys. Duplicate and Remove act on the selected block, and Delete removes it.
- Edit pattern opens the block's pattern in the sequencer. Blocks play the pattern itself, so an edit is heard everywhere that pattern is used.
- Play in the Song view plays the song from the start. Play from here starts at the selected block. Loop starts the song again when it ends. With Loop off, playback stops after the last step.

Play in the Pattern view repeats the pattern on screen. If you change view during playback, what was playing continues until you stop it, and the button for it stays underlined. All blocks share the project tempo, swing, kit and mixer. The song is saved with the project.

When Rytvek follows a MIDI clock, the view open when Start or Continue arrives decides whether the pattern or the song plays. Song Position Pointer moves through the whole song.

## Projects and patterns

To start from scratch, open Projects and choose New project. It clears the patterns, kit, mixer and sample track, sets 120 BPM without swing, and keeps your master volume. If the current project has changes, you can save it first, start without saving, or cancel.

In Projects, click Random beside the project name to generate an abstract title. Click again to reroll, edit the result directly, or restore one of the last five names from Recent while the dialog is open. The title updates the working project immediately. Pattern names and saved projects stay unchanged.

Edit the name below A–D to rename the selected sequence. In Projects, set the project name and choose Browser or Choose folder. Save project adds it to the list. If a project with the same name is already there, the button reads Update project and replaces that version, so give a different name to anything you want to keep separately. The bin on a card deletes that project after you confirm. In a folder, this removes its file. Deleting cannot be undone, and it leaves the session you are working on open. Each card shows a miniature seven- or eight-track grid. Search by project or pattern name. Switch the card’s A–D buttons to preview each sequence and choose Load to open the project on that pattern. Save current work before loading.

Browser saves use IndexedDB on the current origin. For reliable folder access use Chrome or Edge on localhost or HTTPS. Choose folder requests read/write permission. Rytvek remembers the folder and reads it again each time you open Projects. After a restart the browser may ask for permission again, and Chrome can allow it on every visit. Choose Browser to go back to browser storage. In browsers without folder access, Choose folder lists the files once, read-only, and is not remembered. Import and Export work with individual JSON files. Use the browser’s download prompt to choose an export location. Copy backups before moving the app, changing browsers or clearing site data.

A project includes the song, all four pattern names and grids, lengths, swing, tempo, master gain, kit, locks, velocities, mixer levels, mute/solo, modulation, Follow, applied generator settings and sample configuration. Custom audio is embedded. Samples built in from src/audio are stored by file name, so a project that uses one needs a build that includes it. Otherwise the break slicer names the missing file and asks for another. Playback, MIDI device connections, edit modes, clipboard, and selected slice are session controls.

## Audio export

The header Export button opens three options: Sample pack, Pattern WAV and Digitakt II. Project JSON is still available at the bottom. All rendering runs locally. No MIDI connection is required. Project files now include velocity data.

### Reuse a kit on Elektron hardware

1. Open Export → Sample pack. Choose the voices to include. Both hats have their own one-shot. If the sample track has audio, you can add Sample too. Export all slices, only the slices used in the chosen patterns, or the full sample as one file.
2. Use 48 kHz, 16-bit PCM for a single pack that works on both devices. A 24-bit option is available for Tonverk. Each drum voice WAV contains one isolated mono hit with the voice parameters, envelopes and LFOs baked in. Sample files include the sample pitch and tempo sync, and stay stereo if the source is stereo. Base hits start at phase zero. These one-shots are independent of step velocity, accents, mixer, mute, solo, master and other voices.
3. Peak normalization brings each non-silent hit to −1 dBFS. Slices share one gain, set by the loudest slice, so the break keeps its balance. Turn normalization off to preserve the voice Level settings. Silent files are skipped and listed. To include distinct locked settings, enable the locks option. Patterns sets whether slices and locks come from the active pattern or from all of them. Duplicate parameter sets are collapsed. A suffix such as A05 identifies the first occurrence and its modulation phase.
4. Download the ZIP, extract it, then transfer the WAVs. Digitakt II uses Elektron Transfer. For Tonverk, copy the folder of WAVs into USER/SAMPLES on the SD card. These are ordinary audio samples. Sequence data, native presets, assignments and modulation controls stay in Rytvek. To take the patterns to a Digitakt II as well, see [Digitakt II project](#digitakt-ii-project).
5. The Sound generator also has a shortcut to save the previewed voice or entire preview kit before applying it. This uses the shared 16-bit format, normalization and project BPM.

See the [Digitakt II manual, section 13.6.7](https://www.elektron.se/media/2026/10/Digitakt-2-User-Manual_ENG_OS1.17_260930.pdf#page=73) and [Tonverk manual, sections 5 and 16](https://www.elektron.se/media/2026/11/Tonverk-User-Manual_ENG_OS1.5.0_261125.pdf#page=78).

### Digitakt II project

Export → Digitakt II downloads a ZIP with a project file (.dt2prj), a folder of numbered samples and a READ ME with these steps:

1. In Elektron Transfer, import the .dt2prj into an empty project slot. Back up your projects first, since importing replaces whatever is in the slot you choose.
2. Drop the sample folder into INCOMING on the device.
3. On the Digitakt II, load the project. Press FUNC + SAMPLING, choose +DRIVE and open the folder.
4. Press RIGHT and choose SELECT ALL. Press RIGHT again and choose LOAD TO PROJECT, then save the project.

The device identifies samples by a hash that only it can compute, so Rytvek cannot place them in the project itself. Instead, the tracks point at numbered slots, and loading the whole folder into the empty project fills those slots in order from A001.

Patterns A–D become A01–A04, with their names, lengths, steps, tempo and swing. Tracks 1–7 are the drum voices and track 8 is the sample track. Each slice and parameter-locked hit is rendered as its own sample and placed with a sample lock. Retriggers become retrigs on their trigs with the same rate, length and velocity fade, so you can change them on the RETRIG PARAMETERS page of the device. Velocity and accents become trig velocity, so their exact loudness depends on the velocity curve of the Digitakt II. Mixer levels are baked into the samples. Mute, solo and master volume are left out. Modulation is rendered from phase zero, and the two hats no longer choke each other because they are on separate tracks.

The project format is unofficial. It was checked against project backups from OS 1.15B.

### Export patterns as WAV

Open Export → Pattern WAV. Patterns selects the active pattern, all of them or the song. All patterns renders one file that plays A, B, C and D in order and skips any that are empty. Song follows the blocks and repeats of the Song view, for up to 10 minutes, and turns the release option on so the last hits can ring out. Each pattern is rendered in stereo, including audible sample chops, swing, modulation, accents, per-step velocities, locks, mixer and master processing. Solo a track before opening Export to isolate it. Rendering uses the project BPM or the last measured external tempo at dialog opening. It uses a reproducible modulation start point, so free-running LFOs may differ from live playback. No external hardware audio is captured.

The default mode first renders the pattern that comes before the loop point for carry-over, compensates for compressor delay, and exports one cycle rounded to the closest 48 kHz frame. The final 64 frames are smoothed at the loop boundary. The release option starts from silence and keeps up to three extra seconds. Long samples can be cut at that limit. The export only reduces the mix gain if the peak would exceed full scale. Use Download WAV and audition the result in the dialog.

## MIDI synchronization

Use Chrome or Edge on localhost (npm run dev) or an HTTPS origin. Allow MIDI access when you click Connect MIDI. No SysEx is requested. Device selection is session-only.

- To follow your OXI One or Digitakt, enable clock and transport transmission on the chosen sequencer, select Follow for its input, then press Play on the hardware. Rytvek waits for Start or Continue and advances every six clock pulses. Stop retains position for Continue. Incoming Song Position Pointer is supported. Loss of clock for 800 ms stops playback.
- To lead from Rytvek, select Send to for a single output. Enable clock and transport reception on the receiving device. Play sends Start and 24 pulses per quarter note. Stop sends Stop. Outgoing clock remains straight. Swing applies locally, so avoid doubling it on the sending side.
- Use one master and avoid routing clock back to its source. In a merged MIDI setup filter out other clock sources. The app never forwards incoming clock. It does not send drum notes, CC messages or kit data. Use Internal to disconnect from clock sync.
- Web MIDI timing depends on browser scheduling and audio interface latency. Keep the tab active. Test alignment with your own setup before recording.

## Appearance

Use the gear beside Export to open Settings. Pick one of eight UI tints or move the hue slider for a custom color. The tint applies immediately to the controls, panel lighting, title effect and SVG favicon. Each voice keeps its own identifying color.

Choose Curtain, Drift or Horizon for the title aurora. Off removes the glow effect. With reduced motion enabled in your system, the lights stay still. Reset restores Cyan and Curtain. The app remembers these preferences in this browser when local storage is available. They stay separate from saved music projects and audio exports.

The offline HTML includes the font and SVG icon. For web hosting, the build also includes a multi-size favicon.ico.
