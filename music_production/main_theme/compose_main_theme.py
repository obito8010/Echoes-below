"""
ECHOES BELOW — Original Main Theme MIDI Composer
Generates the complete 112-bar (2m 40s) orchestral main theme in 6/8 at 84 BPM (dotted quarter),
in D minor with warm F major transitions, plus individual per-instrument MIDI stems.

No external dependencies required (uses Python standard library only).
"""

from __future__ import annotations

import math
import os
import random
import struct
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

# ---------------------------------------------------------------------------
# Musical Constants
# ---------------------------------------------------------------------------
TICKS_PER_QUARTER = 480
EIGHTH = TICKS_PER_QUARTER // 2          # 240 ticks
QUARTER = TICKS_PER_QUARTER              # 480 ticks
DOTTED_QUARTER = QUARTER + EIGHTH        # 720 ticks
BAR_TICKS = 6 * EIGHTH                   # 1440 ticks (6/8 bar = 3 quarters)
TOTAL_BARS = 112                         # 112 bars * 1.42857s = 160.0s (2m 40s)

# 84 BPM dotted-quarter => 126 BPM quarter => 476,190 us/quarter
MICROSECONDS_PER_QUARTER = round(60_000_000 / 126)

# Pitch helper
NOTE_MAP = {"C": 0, "C#": 1, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5,
            "F#": 6, "Gb": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}


def n(name: str) -> int:
    """Convert note name like 'D4', 'Bb3', 'C#5' to MIDI note number."""
    if len(name) >= 2 and name[1] in ("#", "b"):
        pitch_class = NOTE_MAP[name[:2]]
        octave = int(name[2:])
    else:
        pitch_class = NOTE_MAP[name[0]]
        octave = int(name[1:])
    return (octave + 1) * 12 + pitch_class


# ---------------------------------------------------------------------------
# Minimal Type 1 Standard MIDI File Writer
# ---------------------------------------------------------------------------
def encode_vlq(value: int) -> bytes:
    """Encode an integer as a MIDI variable-length quantity."""
    value = max(0, value)
    bytes_out = [value & 0x7F]
    value >>= 7
    while value:
        bytes_out.append((value & 0x7F) | 0x80)
        value >>= 7
    bytes_out.reverse()
    return bytes(bytes_out)


@dataclass
class MidiEvent:
    tick: int
    order: int
    data: bytes


@dataclass
class MidiTrack:
    name: str
    channel: int
    program: int
    events: List[MidiEvent] = field(default_factory=list)

    def add_note(self, start_tick: int, duration_ticks: int, pitch: int, velocity: int) -> None:
        pitch = max(0, min(127, pitch))
        velocity = max(1, min(127, velocity))
        end_tick = max(start_tick + 1, start_tick + duration_ticks)
        self.events.append(MidiEvent(start_tick, 2, bytes([0x90 | self.channel, pitch, velocity])))
        self.events.append(MidiEvent(end_tick, 1, bytes([0x80 | self.channel, pitch, 0])))

    def add_cc(self, tick: int, cc: int, value: int) -> None:
        value = max(0, min(127, value))
        self.events.append(MidiEvent(tick, 0, bytes([0xB0 | self.channel, cc, value])))

    def add_cc_ramp(self, start_tick: int, end_tick: int, cc: int, start_val: int, end_val: int, step: int = 120) -> None:
        if end_tick <= start_tick:
            self.add_cc(start_tick, cc, end_val)
            return
        t = start_tick
        while t <= end_tick:
            frac = (t - start_tick) / (end_tick - start_tick)
            val = round(start_val + (end_val - start_val) * frac)
            self.add_cc(t, cc, val)
            t += step

    def build_bytes(self, include_tempo_meta: bool = False) -> bytes:
        raw_events: List[MidiEvent] = list(self.events)

        # Track Name meta event
        name_bytes = self.name.encode("ascii", errors="replace")
        raw_events.append(MidiEvent(0, -3, b"\xFF\x03" + encode_vlq(len(name_bytes)) + name_bytes))

        # Program change
        raw_events.append(MidiEvent(0, -1, bytes([0xC0 | self.channel, self.program])))

        if include_tempo_meta:
            # Time Signature: 6/8 (nn=6, dd=3 -> 2^3=8, cc=24, bb=8)
            raw_events.append(MidiEvent(0, -4, b"\xFF\x58\x04\x06\x03\x18\x08"))
            # Key Signature: D minor (-1 flat, minor=1)
            raw_events.append(MidiEvent(0, -4, b"\xFF\x59\x02\xFF\x01"))
            # Tempo: 476,190 us per quarter (dotted quarter = 84 BPM)
            tempo_bytes = MICROSECONDS_PER_QUARTER.to_bytes(3, "big")
            raw_events.append(MidiEvent(0, -4, b"\xFF\x51\x03" + tempo_bytes))

        raw_events.sort(key=lambda e: (e.tick, e.order))

        body = bytearray()
        last_tick = 0
        for ev in raw_events:
            delta = max(0, ev.tick - last_tick)
            last_tick = ev.tick
            body.extend(encode_vlq(delta))
            body.extend(ev.data)

        # End of Track
        body.extend(encode_vlq(0))
        body.extend(b"\xFF\x2F\x00")

        return b"MTrk" + struct.pack(">I", len(body)) + bytes(body)


def write_midi_file(filepath: str, tracks: List[MidiTrack]) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), TICKS_PER_QUARTER)
    chunks = [header]
    for idx, tr in enumerate(tracks):
        chunks.append(tr.build_bytes(include_tempo_meta=(idx == 0)))
    with open(filepath, "wb") as f:
        f.write(b"".join(chunks))


# ---------------------------------------------------------------------------
# Harmonic & Melodic Building Blocks
# ---------------------------------------------------------------------------
rng = random.Random(20261220)


def h_vel(base: int, spread: int = 4) -> int:
    return max(1, min(127, base + rng.randint(-spread, spread)))


def h_tick(tick: int, spread: int = 8) -> int:
    return max(0, tick + rng.randint(-spread, spread))


# Chords: (bass, cello_5th, viola_mid, v2_high, v1_top, arp_notes)
CHORDS: Dict[str, Tuple[str, str, str, str, str, List[str]]] = {
    "Dm":     ("D2", "A2", "F3", "A3", "D4", ["D3", "A3", "D4", "E4", "F4", "A4"]),
    "Dm9":    ("D2", "A2", "E3", "F3", "A3", ["D3", "A3", "E4", "F4", "A4", "E4"]),
    "BbMaj7": ("Bb1", "F2", "D3", "A3", "D4", ["Bb2", "F3", "A3", "D4", "F4", "A3"]),
    "Gm7":    ("G2", "D3", "Bb3", "F4", "Bb4", ["G3", "D4", "F4", "Bb4", "D4", "F4"]),
    "Asus4":  ("A1", "E2", "D3", "A3", "E4", ["A2", "E3", "A3", "D4", "E4", "A3"]),
    "A7":     ("A1", "E2", "G3", "C#4", "E4", ["A2", "E3", "G3", "C#4", "E4", "G3"]),
    "F":      ("F2", "C3", "A3", "C4", "F4", ["F3", "C4", "F4", "A4", "C5", "A4"]),
    "C/E":    ("E2", "C3", "G3", "C4", "E4", ["E3", "C4", "G4", "C5", "E4", "G4"]),
    "C":      ("C2", "G2", "E3", "G3", "C4", ["C3", "G3", "C4", "E4", "G4", "E4"]),
    "C7sus4": ("C2", "G2", "F3", "Bb3", "F4", ["C3", "G3", "Bb3", "F4", "G4", "Bb3"]),
    "Dm7/C":  ("C2", "A2", "F3", "C4", "F4", ["C3", "A3", "D4", "F4", "A4", "D4"]),
}

# The Original 8-Bar Central Melody ("The Echoes Motif")
# Each bar is a list of (eighth_offset, duration_eighths, note_name, vel_offset)
CENTRAL_MELODY_8BARS: List[List[Tuple[int, float, str, int]]] = [
    # Bar 1 (Dm): A4 (q) F4 (8) | D5 (q.)
    [(0, 2.0, "A4", 4), (2, 1.0, "F4", -4), (3, 2.8, "D5", 8)],
    # Bar 2 (BbMaj7): C5 (8) D5 (8) A4 (8) | F4 (q.)
    [(0, 1.0, "C5", 2), (1, 1.0, "D5", 4), (2, 1.0, "A4", 0), (3, 2.8, "F4", -4)],
    # Bar 3 (Gm7): G4 (q) A4 (8) | Bb4 (q) D5 (8)
    [(0, 2.0, "G4", 0), (2, 1.0, "A4", 2), (3, 2.0, "Bb4", 4), (5, 1.0, "D5", 6)],
    # Bar 4 (Asus4 -> A7): A4 (q.) | E4 (q) G4 (8)
    [(0, 2.8, "A4", 2), (3, 2.0, "E4", -4), (5, 1.0, "G4", -2)],
    # Bar 5 (Dm): A4 (q) F4 (8) | F5 (q.)  <-- soaring answer
    [(0, 2.0, "A4", 4), (2, 1.0, "F4", -2), (3, 2.9, "F5", 10)],
    # Bar 6 (F major lift!): E5 (8) F5 (8) C5 (8) | A4 (q.)
    [(0, 1.0, "E5", 4), (1, 1.0, "F5", 6), (2, 1.0, "C5", 2), (3, 2.8, "A4", 0)],
    # Bar 7 (Gm7 -> C): Bb4 (q) A4 (8) | G4 (q) E4 (8)
    [(0, 2.0, "Bb4", 2), (2, 1.0, "A4", 0), (3, 2.0, "G4", -2), (5, 1.0, "E4", -4)],
    # Bar 8 (Asus4 -> Dm): F4 (q) E4 (8) | D4 (q.)
    [(0, 2.0, "F4", -2), (2, 1.0, "E4", -4), (3, 2.9, "D4", -6)],
]

# Development F-Major Counter-Theme (8 bars, Bars 33-40 & 41-48)
DEV_CHORDS_8BARS = ["F", "C/E", "Dm", "BbMaj7", "Gm7", "C7sus4", "F", "Asus4"]
DEV_MELODY_8BARS: List[List[Tuple[int, float, str, int]]] = [
    # Bar 1 (F): C5 (q) A4 (8) | F5 (q.)
    [(0, 2.0, "C5", 2), (2, 1.0, "A4", 0), (3, 2.8, "F5", 6)],
    # Bar 2 (C/E): E5 (q) D5 (8) | C5 (q.)
    [(0, 2.0, "E5", 4), (2, 1.0, "D5", 2), (3, 2.8, "C5", 0)],
    # Bar 3 (Dm): D5 (8) E5 (8) F5 (8) | A4 (q.)
    [(0, 1.0, "D5", 2), (1, 1.0, "E5", 4), (2, 1.0, "F5", 6), (3, 2.8, "A4", -2)],
    # Bar 4 (BbMaj7): Bb4 (q) C5 (8) | D5 (q.)
    [(0, 2.0, "Bb4", 2), (2, 1.0, "C5", 4), (3, 2.8, "D5", 6)],
    # Bar 5 (Gm7): G4 (q) Bb4 (8) | D5 (q) C5 (8)
    [(0, 2.0, "G4", 0), (2, 1.0, "Bb4", 2), (3, 2.0, "D5", 4), (5, 1.0, "C5", 2)],
    # Bar 6 (C7sus4): Bb4 (q) A4 (8) | G4 (q.)
    [(0, 2.0, "Bb4", 0), (2, 1.0, "A4", -2), (3, 2.8, "G4", -2)],
    # Bar 7 (F): A4 (q) C5 (8) | F5 (q) E5 (8)
    [(0, 2.0, "A4", 2), (2, 1.0, "C5", 4), (3, 2.0, "F5", 8), (5, 1.0, "E5", 4)],
    # Bar 8 (Asus4): D5 (q.) | A4 (q.)
    [(0, 2.8, "D5", 4), (3, 2.8, "A4", -2)],
]

THEME_CHORDS_8BARS = ["Dm", "BbMaj7", "Gm7", "Asus4", "Dm", "F", "Gm7", "Dm"]


def build_song() -> List[MidiTrack]:
    piano = MidiTrack("Grand Piano", channel=0, program=0)
    celesta = MidiTrack("Celesta", channel=1, program=8)
    flute = MidiTrack("Solo Flute", channel=2, program=73)
    harp = MidiTrack("Orchestral Harp", channel=3, program=46)
    violins1 = MidiTrack("Violins I", channel=4, program=48)
    violins2 = MidiTrack("Violins II", channel=5, program=48)
    violas = MidiTrack("Violas", channel=6, program=48)
    cellos = MidiTrack("Cellos", channel=7, program=42)
    basses = MidiTrack("Double Basses", channel=8, program=43)
    timpani = MidiTrack("Timpani", channel=9, program=47)

    tracks = [piano, celesta, flute, harp, violins1, violins2, violas, cellos, basses, timpani]

    # Initialize CC1 (Modulation) & CC11 (Expression) at tick 0
    for tr in tracks:
        tr.add_cc(0, 11, 100)
        tr.add_cc(0, 1, 45)

    def add_piano_arp(bar: int, chord_key: str, vel: int, sparse: bool = False) -> None:
        t0 = bar * BAR_TICKS
        notes = CHORDS[chord_key][5]
        # Sustain pedal per bar
        piano.add_cc(t0 + 15, 64, 127)
        piano.add_cc(t0 + BAR_TICKS - 30, 64, 0)
        steps = [0, 1, 2, 3, 4, 5] if not sparse else [0, 2, 3, 5]
        for idx in steps:
            dur = round(EIGHTH * (1.8 if sparse else 1.35))
            piano.add_note(h_tick(t0 + idx * EIGHTH, 6), dur, n(notes[idx]), h_vel(vel, 4))

    def add_melody_notes(
        tr: MidiTrack,
        bar: int,
        melody_bar: List[Tuple[int, float, str, int]],
        base_vel: int,
        octave_shift: int = 0,
    ) -> None:
        t0 = bar * BAR_TICKS
        for off, dur_e, pitch_str, v_off in melody_bar:
            pitch = n(pitch_str) + 12 * octave_shift
            dur = round(dur_e * EIGHTH)
            tr.add_note(h_tick(t0 + off * EIGHTH, 6), dur, pitch, h_vel(base_vel + v_off, 4))

    def add_harp_arp(bar: int, chord_key: str, vel: int) -> None:
        t0 = bar * BAR_TICKS
        notes = CHORDS[chord_key][5]
        for idx in range(6):
            harp.add_note(h_tick(t0 + idx * EIGHTH, 5), round(EIGHTH * 2.2), n(notes[idx]), h_vel(vel, 3))

    def add_string_pad(
        bar: int,
        chord_key: str,
        vel: int,
        include_v1: bool = True,
        include_v2: bool = True,
        include_va: bool = True,
        include_vc: bool = True,
        include_db: bool = False,
        v1_oct: int = 1,
    ) -> None:
        t0 = bar * BAR_TICKS
        bass, vc5, va, v2, v1, _ = CHORDS[chord_key]
        dur = BAR_TICKS - 20
        if include_db:
            basses.add_note(t0, dur, n(bass), h_vel(vel - 6, 3))
        if include_vc:
            cellos.add_note(t0, dur, n(vc5), h_vel(vel, 3))
        if include_va:
            violas.add_note(t0, dur, n(va), h_vel(vel - 4, 3))
        if include_v2:
            violins2.add_note(t0, dur, n(v2) + 12, h_vel(vel - 4, 3))
        if include_v1:
            violins1.add_note(t0, dur, n(v1) + 12 * v1_oct, h_vel(vel, 3))

    # -----------------------------------------------------------------------
    # SECTION 1: INTRO (Bars 0..15) — Mysterious, ancient world awakening
    # -----------------------------------------------------------------------
    intro_chords = ["Dm9", "Dm9", "BbMaj7", "Dm9", "Dm9", "Gm7", "BbMaj7", "Asus4"] * 2
    for b in range(16):
        ck = intro_chords[b]
        add_piano_arp(b, ck, vel=46 + b, sparse=(b < 8))
        # Distant celesta chimes every 2 bars
        if b % 2 == 0:
            t0 = b * BAR_TICKS
            celesta.add_note(t0 + 3 * EIGHTH, QUARTER, n("A5"), h_vel(44 + b // 2, 3))
            celesta.add_note(t0 + 5 * EIGHTH, DOTTED_QUARTER, n("D6"), h_vel(40 + b // 2, 3))
        # Atmospheric strings entering softly at bar 4
        if b >= 4:
            add_string_pad(b, ck, vel=42 + b, include_v1=True, include_v2=True, include_va=True, include_vc=(b >= 8))
        if b >= 8:
            add_harp_arp(b, ck, vel=42)

    # Gentle string swell across intro
    for tr in (violins1, violins2, violas, cellos):
        tr.add_cc_ramp(4 * BAR_TICKS, 16 * BAR_TICKS, 1, 22, 54)

    # -----------------------------------------------------------------------
    # SECTION 2: MAIN THEME A (Bars 16..31) — Central 8-bar melody x2
    # -----------------------------------------------------------------------
    for b in range(16, 32):
        m_idx = (b - 16) % 8
        ck = THEME_CHORDS_8BARS[m_idx]
        second_pass = b >= 24
        add_piano_arp(b, ck, vel=58 if not second_pass else 64)
        add_melody_notes(piano, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=74 if not second_pass else 80)
        add_string_pad(b, ck, vel=54 if not second_pass else 62, include_v1=second_pass, include_v2=True, include_va=True, include_vc=True)
        # Celesta echoes selected apex notes
        if m_idx in (0, 4, 5, 7):
            t0 = b * BAR_TICKS
            echo_note = "D6" if m_idx == 0 else ("F6" if m_idx == 4 else ("A5" if m_idx == 5 else "D5"))
            celesta.add_note(t0 + 3 * EIGHTH, DOTTED_QUARTER, n(echo_note), h_vel(54, 3))
        if second_pass:
            add_harp_arp(b, ck, vel=52)
            # Solo flute gentle response on phrase endings (bars 27 & 31)
            if m_idx == 3:
                t0 = b * BAR_TICKS
                flute.add_note(t0 + 3 * EIGHTH, QUARTER, n("E5"), 64)
                flute.add_note(t0 + 5 * EIGHTH, EIGHTH, n("G5"), 68)
            elif m_idx == 7:
                t0 = b * BAR_TICKS
                flute.add_note(t0 + 3 * EIGHTH, DOTTED_QUARTER, n("D5"), 66)

    for tr in (violins1, violins2, violas, cellos):
        tr.add_cc_ramp(16 * BAR_TICKS, 32 * BAR_TICKS, 1, 48, 72)
    flute.add_cc_ramp(24 * BAR_TICKS, 32 * BAR_TICKS, 1, 45, 70)

    # -----------------------------------------------------------------------
    # SECTION 3: DEVELOPMENT & F MAJOR LIFT (Bars 32..55)
    # -----------------------------------------------------------------------
    for b in range(32, 56):
        d_idx = (b - 32) % 8
        ck = DEV_CHORDS_8BARS[d_idx]
        add_piano_arp(b, ck, vel=66 + (b - 32) // 3)
        add_harp_arp(b, ck, vel=56 + (b - 32) // 4)
        add_string_pad(b, ck, vel=64 + (b - 32) // 2, include_v1=True, include_v2=True, include_va=True, include_vc=True, include_db=(b >= 48))

        # Dialogue between Solo Flute & Piano
        if b < 40:
            add_melody_notes(flute, b, DEV_MELODY_8BARS[d_idx], base_vel=74)
            if d_idx % 2 == 1:
                add_melody_notes(celesta, b, DEV_MELODY_8BARS[d_idx][:2], base_vel=56, octave_shift=1)
        elif b < 48:
            add_melody_notes(piano, b, DEV_MELODY_8BARS[d_idx], base_vel=82)
            add_melody_notes(flute, b, DEV_MELODY_8BARS[d_idx], base_vel=72)
        else:
            # Bars 48..55: build into climax on Central Theme harmony
            ck_build = THEME_CHORDS_8BARS[d_idx]
            add_melody_notes(piano, b, CENTRAL_MELODY_8BARS[d_idx], base_vel=84)
            add_melody_notes(violins1, b, CENTRAL_MELODY_8BARS[d_idx], base_vel=78)
            if b >= 50 and d_idx in (0, 2, 4, 6, 7):
                t0 = b * BAR_TICKS
                timp_note = "D2" if ck_build.startswith("D") else ("G2" if ck_build.startswith("G") else "A2")
                timpani.add_note(t0, DOTTED_QUARTER, n(timp_note), h_vel(52 + (b - 50) * 4, 3))

    for tr in (violins1, violins2, violas, cellos, basses, flute):
        tr.add_cc_ramp(32 * BAR_TICKS, 56 * BAR_TICKS, 1, 62, 92)

    # -----------------------------------------------------------------------
    # SECTION 4: CINEMATIC CLIMAX (Bars 56..79) — Full orchestra embraces theme
    # -----------------------------------------------------------------------
    for b in range(56, 80):
        m_idx = (b - 56) % 8
        if b < 72:
            ck = THEME_CHORDS_8BARS[m_idx]
            # Soaring central melody across Piano (octaves), Violins I, and Flute
            add_piano_arp(b, ck, vel=78)
            add_melody_notes(piano, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=92)
            add_melody_notes(piano, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=82, octave_shift=1)
            add_melody_notes(violins1, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=90, octave_shift=1)
            add_melody_notes(flute, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=86, octave_shift=1)
            add_melody_notes(celesta, b, CENTRAL_MELODY_8BARS[m_idx][:2], base_vel=68, octave_shift=1)
            add_harp_arp(b, ck, vel=68)
            add_string_pad(b, ck, vel=84, include_v1=False, include_v2=True, include_va=True, include_vc=True, include_db=True)

            # Warm cinematic timpani on downbeats
            t0 = b * BAR_TICKS
            t_pitch = "D2" if ck in ("Dm", "BbMaj7") else ("F2" if ck == "F" else ("G2" if ck == "Gm7" else "A2"))
            timpani.add_note(t0, DOTTED_QUARTER, n(t_pitch), h_vel(72 if m_idx in (0, 4, 5) else 58, 4))
        else:
            # Bars 72..79: gentle emotional decrescendo out of climax
            fade_chords = ["BbMaj7", "Gm7", "Dm", "F", "BbMaj7", "Gm7", "Asus4", "Dm"]
            ck = fade_chords[b - 72]
            vel_down = 74 - (b - 72) * 3
            add_piano_arp(b, ck, vel=vel_down)
            add_harp_arp(b, ck, vel=vel_down - 10)
            add_string_pad(b, ck, vel=vel_down - 4, include_v1=True, include_v2=True, include_va=True, include_vc=True)

    for tr in (violins1, violins2, violas, cellos, basses, flute):
        tr.add_cc_ramp(56 * BAR_TICKS, 68 * BAR_TICKS, 1, 90, 110)
        tr.add_cc_ramp(68 * BAR_TICKS, 80 * BAR_TICKS, 1, 110, 62)

    # -----------------------------------------------------------------------
    # SECTION 5: INTIMATE RETURN & SEAMLESS LOOP ENDING (Bars 80..111)
    # -----------------------------------------------------------------------
    for b in range(80, 112):
        if b < 96:
            m_idx = (b - 80) % 8
            ck = THEME_CHORDS_8BARS[m_idx]
            is_final_theme = b >= 88
            add_piano_arp(b, ck, vel=58 if not is_final_theme else 52)
            add_melody_notes(piano, b, CENTRAL_MELODY_8BARS[m_idx], base_vel=72 if not is_final_theme else 64)
            add_string_pad(b, ck, vel=54 if not is_final_theme else 46, include_v1=not is_final_theme, include_v2=True, include_va=True, include_vc=True)
            if m_idx in (0, 4, 7):
                t0 = b * BAR_TICKS
                celesta.add_note(t0 + 3 * EIGHTH, DOTTED_QUARTER, n("A5" if m_idx != 7 else "D5"), h_vel(50, 3))
            if not is_final_theme and m_idx == 7:
                flute.add_note(b * BAR_TICKS + 3 * EIGHTH, DOTTED_QUARTER, n("D5"), 58)
        else:
            # Bars 96..111: match Intro's Dm9 texture & dynamics for seamless loop to Bar 0
            tail_chords = ["Dm9", "BbMaj7", "Gm7", "Asus4", "Dm9", "BbMaj7", "Asus4", "Dm9"] * 2
            ck = tail_chords[b - 96]
            step_down = b - 96
            add_piano_arp(b, ck, vel=max(42, 52 - step_down // 2), sparse=(b >= 104))
            if b < 108:
                add_string_pad(b, ck, vel=max(36, 46 - step_down), include_v1=True, include_v2=True, include_va=True, include_vc=(b < 104))
            if b % 2 == 0 and b < 110:
                t0 = b * BAR_TICKS
                celesta.add_note(t0 + 3 * EIGHTH, QUARTER, n("A5"), 42)
                celesta.add_note(t0 + 5 * EIGHTH, DOTTED_QUARTER, n("D6"), 38)

    for tr in (violins1, violins2, violas, cellos):
        tr.add_cc_ramp(80 * BAR_TICKS, 112 * BAR_TICKS, 1, 60, 22)

    return tracks


def main() -> None:
    out_dir = os.path.dirname(os.path.abspath(__file__))
    parts_dir = os.path.join(out_dir, "parts")
    tracks = build_song()

    # 1. Combined multi-track MIDI
    full_path = os.path.join(out_dir, "echoes_below_main_theme_full.mid")
    write_midi_file(full_path, tracks)

    # 2. Individual per-instrument MIDI stems
    filenames = [
        "01_grand_piano.mid",
        "02_celesta.mid",
        "03_solo_flute.mid",
        "04_orchestral_harp.mid",
        "05_violins_1.mid",
        "06_violins_2.mid",
        "07_violas.mid",
        "08_cellos.mid",
        "09_double_basses.mid",
        "10_timpani.mid",
    ]
    for tr, fname in zip(tracks, filenames):
        write_midi_file(os.path.join(parts_dir, fname), [tr])

    print(f"Generated full MIDI: {full_path}")
    print(f"Generated {len(filenames)} instrument stems in: {parts_dir}")
    print(f"Total bars: {TOTAL_BARS} | Tempo: 84 BPM (dotted quarter) | Time: 6/8 | Duration: 160.0s (2m 40s)")


if __name__ == "__main__":
    main()
