# The background is made of recordings

A visitor heard "just some moaning noises" the whole time. All sound was synthesised: a crowd of formant voices, a wind
with a narrow whistle, sine-wave doves. Every one of these holds a slowly moving tone between 100 and 900 Hz, which is what
a moan is. Nobody who worked on this can listen; the choices below rest on spectrograms and measures, and the preview files
(`node src/audio/dev/mixdown.mjs`) are there to be listened to.

## What plays

| Sound | When, where | From |
| --- | --- | --- |
| Crowd, near (`crowd-court`) | the Court of the Women and the Court of Israel once the gates are open | a full museum hall, 2 × 30 s laid over each other |
| Crowd, far (`crowd-far`) | the Mount's plaza; a tone lower (rate 0.92, meant as men) for the kohanim and Levites on duty | people leaving a stone abbey, 2 × 25 s laid over each other |
| Wind | always, by the day's weather | a hill in Sardinia |
| Small birds (`sparrows`) | from first light, thin at midday, again before sunset | Ramat Gan |
| A songbird, a dove, swifts | single calls at chance moments from chance places; swifts February to June only | Mount Scopus, Jerusalem; Topolò; Staré Mesto |
| Sheep | near the chamber of the lambs, and where a rite brings one | studio tapes |
| Insects | warm months, from nightfall, nearly silent before dawn | a field in northern Greece |
| Fire, hearth and torches, water | as before | camp fires, a large fire, a stream |

Which birds, their hours and the swifts' season are reconstruction, from the ordinary habits of Jerusalem's birds today.
The songbird's species is not identified. The recordist of `topolo` calls his birds swallows; their screams at 4–7 kHz look
like swifts', and like those labelled "common swifts" at Staré Mesto.

## How they were chosen

Public domain or CC0 only, read on the item's own archive.org page (list with authors, dates and links: docs/ASSETS.md).
Rejected on sight of the spectrogram or the measures: bells, engines, hum at 50/60 Hz, music, dogs, slate tones, single
voices that could be understood, held tones. "Speech clarity" is the depth of the 2–8 Hz syllable beat in 500–2000 Hz: one
talker is about 1, the two crowds measure 0.15 and 0.11 after two passages were laid over each other. The pigeon tapes
(deep coos) were left out: they would moan again. freesound.org was not used: its robots.txt shuts out automated readers;
its CC0 items came from archive.org copies. Wikimedia Commons limited our requests, so nothing comes from there.

## Decisions

- **Prepared by `tools/bake/sounds.py`, 12 files, 1.45 MB.** Cut, high-pass, a light spectral gate, one level (beds −20 dBFS
  RMS, single sounds −16 dB K-weighted in their loudest 400 ms — the synthesiser's own references, so `library.js` holds for
  both).
- **MP3, 32 kHz.** It is the one format that every browser's `decodeAudioData` reads; AAC is missing from open-source
  Chromium, Opus from older Safari. MP3 decoders shift the sound by some milliseconds, so a loop is stored with 0.2 s of
  itself on both sides and the engine cuts exactly one period: the seam falls inside the recording.
- **Fetched on first need, never before 'firstFrame'**, by `fetch()` (the service worker keeps a copy). Decoded at 32 kHz (24 on
  low). A file that cannot be had: wind, fire, torches and water fall back to the synthesiser, everything else is silent;
  asked for again after a minute.
- **Loops for what is steady, chance for the rest.** Three loops of a day scene last 24, 25 and 30 s, so their sum does not
  repeat for minutes; what an ear would recognise (a phrase of song, a bleat) is a single sound with a random take, place
  and pitch (±4 %), never the same take twice running. No chance sounds while the court is hushed or the clock runs above 30×.
- **The background has its own slider** (`ambienceVolume`; 60 % is the mixer's balance).
- The pyre was lowered from 76 to 68 dB: recorded, it covered everything within 20 m.

## What is still synthesised, and how good it is

Judged from spectrograms, not by ear.

- **The Levites' song: weak.** Twelve formant voices on held vowels are tonal all the time, and could be heard as moaning.
  No free recording of such a song exists that we could honestly use. The voices were turned down under the plucked
  lyres (strings' peaks 0.32 → 1.4 of the voices'), each syllable now dies away while held (`ebb` in voice.js), and the whole
  is 4 dB lower. The words are still there; the lyres lead.
- **Gevini, "Barkai", "Shalom": middling.** Short and rare. The long held endings were cut to less than half, and the
  level lowered by 4–6 dB. A real speaker's recording would be better than any further work on these.
- **The grinder's "hadek heitev": middling.** Now spoken low (118–150 Hz) under the pestle instead of sung over it, 8 dB
  lower.
- **The people's prostration:** cloth, knees and palms; the shared sigh is 8 dB lower.
- **Trumpets, lyres, magrefah, gates, cymbal, bells, keys, steps, broken pots:** as before; struck, plucked or noisy sounds that
  the synthesiser does well.

## The shofar

- **Heard as `shofar-set`: the shofar with a silver trumpet on each side**, in one buffer, so that the three always begin
  together. "The shofar long and the trumpets short" (Rosh Hashana 3:3; Rambam Shofar 1:2): each pair of blasts begins at
  once; the first teki'ah lasts 4.7 s on the shofar and 1.9 s on the trumpets, the last 5.6 s and 1.9 s. Three such sets
  are blown, each teki'ah, teru'ah, teki'ah (4:9). `SHOFAR_SET` in timeline.js holds the times; the figures take their
  poses from it.
- **No recording was found that may be used.** Looked for on 2026-12-22 on archive.org and Wikimedia Commons. Commons has
  a good one ("4 sjofar tonen", four blasts, no voices), but its licence is CC BY-SA 3.0, and this project takes public
  domain or CC0 only. The rest had no licence, a non-commercial one, or was a service with voices.
- **So it is synthesised** (`synth/shofar.js`), from what a CC0 recording of a cow's horn shows (USC sound effects archive,
  "Blowing Note on Cow Horn", <https://archive.org/details/Red_Library_Bells_Horns_Whistles>): a low note caught first,
  a slide and a jump to the held note, uneven partials that come and go, a wandering pitch, breath in the tone. The
  recording is measured, not played: a cow's horn is not a shofar (Rosh Hashana 3:2).
- **Reconstruction:** the pitch (about 556 Hz, caught from a fifth below), the lengths in seconds, the level, and the teru'ah
  as nine short blasts, like the trumpets' of every day. What a teru'ah is was later in doubt (Rosh Hashana 34a).
- Judged from spectrograms, not by ear. `mixdown.mjs --only shofar` writes it as it is heard at the tour's stop;
  `node src/audio/dev/shofar-test.mjs` checks it. If the CC BY-SA licence is ever accepted, use that recording.

## Checks

- `node src/audio/dev/recordings-test.mjs`: files, weight, seams, levels, held tones (below 1 % in every bed), hours.
- `node src/audio/dev/mixdown.mjs --out DIR`: 60 s of six hours through the real engine, with the level of each loop.
- `python3 -I tools/bake/sounds.py --src DIR --fetch`: rebuilds everything from the sources.
