# ECHOES BELOW — Main Musical Theme

- **Tempo:** 84 BPM (dotted quarter = 84 BPM; MIDI quarter = 126 BPM)
- **Time Signature:** 6/8
- **Key:** D minor with warm F major transitions
- **Length:** 112 bars (2 minutes 40 seconds), structured for seamless looping
- **Instrumentation:** Instrumental only (no vocals, no choir)

## Structure (112 Bars)

1. **Intro (Bars 1–16):** Delicate `Dm9` piano arpeggios, distant celesta chimes, and soft atmospheric strings (`CC1` swell 22 → 54).
2. **Main Theme (Bars 17–32):** Expressive grand piano introduces the original **8-bar Central Melody**, supported by warm cellos, violas, violins, harp, celesta echoes, and a gentle solo flute response.
3. **Development & F Major Lift (Bars 33–56):** Modulates warmly into **F major** with piano and solo flute trading phrases in dialogue, expressive string swells (`CC1` 62 → 92), and soft timpani building anticipation.
4. **Cinematic Climax (Bars 57–80):** Full orchestra embraces the central melody (octave piano, violins I, flute, celesta, harp, full strings, and warm timpani), peaking emotionally without harshness before gently thinning out.
5. **Intimate Return & Seamless Loop Ending (Bars 81–112):** Returns to intimate piano, celesta, and soft strings matching the opening `Dm9` texture so Bar 112 transitions smoothly back into Bar 1.

## Files

- `compose_main_theme.py` — Pure Python MIDI generator (no external dependencies)
- `echoes_below_main_theme_full.mid` — Full 10-track Type 1 MIDI file
- `parts/` — Individual per-instrument MIDI stems (`01_grand_piano.mid` through `10_timpani.mid`)

## Tracktion Waveform Free + BBC SO Discover Setup

1. Create a new Waveform Free project at **84 BPM (6/8)** (or import `echoes_below_main_theme_full.mid` and accept its tempo/time signature map).
2. Assign **BBC Symphony Orchestra Discover** (and **Decent Sampler** + Pianobook Grand Piano if Discover does not include the Steinway Model D) to each track:

| Track | File | Plugin & Patch | Articulation |
|---|---|---|---|
| 1 | `01_grand_piano.mid` | BBC SO Discover **Concert Grand** (or Decent Sampler Pianobook Grand) | Default |
| 2 | `02_celesta.mid` | BBC SO Discover **Celeste** | Hits |
| 3 | `03_solo_flute.mid` | BBC SO Discover **Flute** | Long |
| 4 | `04_orchestral_harp.mid` | BBC SO Discover **Harp** | Hits |
| 5 | `05_violins_1.mid` | BBC SO Discover **Violins 1** | Long |
| 6 | `06_violins_2.mid` | BBC SO Discover **Violins 2** | Long |
| 7 | `07_violas.mid` | BBC SO Discover **Violas** | Long |
| 8 | `08_cellos.mid` | BBC SO Discover **Celli** | Long |
| 9 | `09_double_basses.mid` | BBC SO Discover **Basses** | Long |
| 10 | `10_timpani.mid` | BBC SO Discover **Timpani** | Hits |

3. Save the Waveform project in `music_production/main_theme/` and export the stereo mix as:
   - `music_production/main_theme/echoes_below_main_theme_master.wav` (24-bit or 16-bit, 48 kHz)
4. Once `echoes_below_main_theme_master.wav` is exported, run FFmpeg to create the MP3 preview:

```powershell
ffmpeg -y -i music_production/main_theme/echoes_below_main_theme_master.wav -codec:a libmp3lame -b:a 320k music_production/main_theme/echoes_below_main_theme_preview.mp3
```
