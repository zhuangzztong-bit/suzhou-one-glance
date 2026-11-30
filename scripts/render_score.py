from __future__ import annotations

import argparse
import json
import math
import sys
import wave
from array import array
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
TAU = math.tau


def pitch(midi_note):
    return 440.0 * 2.0 ** ((midi_note - 69) / 12)


class Score:
    def __init__(self, rate, frames, samples_per_frame):
        self.rate = rate
        self.samples_per_frame = samples_per_frame
        self.left = array("f", [0.0]) * frames
        self.right = array("f", [0.0]) * frames

    def add(self, frame, duration, pan, voice, delay_samples=0):
        start = frame * self.samples_per_frame + delay_samples
        count = min(round(duration * self.rate), len(self.left) - start)
        left_gain = math.sqrt((1 - pan) / 2)
        right_gain = math.sqrt((1 + pan) / 2)
        for offset in range(count):
            t = offset / self.rate
            release = min(1.0, (count - 1 - offset) / (self.rate * 0.06))
            value = voice(t) * release
            self.left[start + offset] += value * left_gain
            self.right[start + offset] += value * right_gain

    def pluck(self, frame, midi_note, gain, pan, duration=1.24):
        frequency = pitch(midi_note)
        angular = TAU * frequency

        def voice(t):
            attack = min(1.0, t / 0.003)
            body = math.sin(angular * t) + 0.28 * math.sin(angular * 2.004 * t) * math.exp(-t * 6)
            string = (0.20 * math.sin(angular * 3.014 * t) + 0.12 * math.sin(angular * 5.026 * t)) * math.exp(-t * 13)
            return gain * attack * (body + string) * math.exp(-t * 4.2)

        self.add(frame, duration, pan, voice)
        self.add(frame, duration * 0.65, -pan, lambda t: 0.18 * voice(t), round(self.rate * 0.087))

    def pad(self, frame, midi_note, gain, pan, duration):
        angular = TAU * pitch(midi_note)

        def voice(t):
            age = min(1.0, t / 0.58, max(0.0, (duration - t) / 0.75))
            body = math.sin(angular * t) + 0.35 * math.sin(angular * 1.003 * t + 0.3)
            upper = 0.12 * math.sin(angular * 2 * t + 0.4)
            return gain * age * (body + upper) * (0.92 + 0.08 * math.sin(TAU * 0.6 * t))

        self.add(frame, duration, pan, voice)

    def drum(self, frame, gain, low_hz, sweep_hz):
        def voice(t):
            phase = TAU * (low_hz * t + sweep_hz * (1 - math.exp(-42 * t)) / 42)
            return gain * min(1.0, t / 0.002) * math.sin(phase) * math.exp(-t * 10)

        self.add(frame, 0.40, 0, voice)

    def tap(self, frame, gain, pan):
        def voice(t):
            modes = math.sin(TAU * 416 * t) + 0.45 * math.sin(TAU * 1037 * t)
            return gain * min(1.0, t / 0.0015) * modes * math.exp(-t * 48)

        self.add(frame, 0.14, pan, voice)

    def write(self, output):
        fade_frames = round(0.74 * self.rate)
        length = len(self.left)
        peak = 0.0
        for i in range(length):
            tail = min(1.0, (length - 1 - i) / fade_frames)
            self.left[i] *= tail
            self.right[i] *= tail
            peak = max(peak, abs(self.left[i]), abs(self.right[i]))
        if peak < 1e-6:
            raise ValueError("音轨为空")

        data = array("h")
        scale = 0.84 * 32767 / peak
        for left, right in zip(self.left, self.right):
            data.append(round(left * scale))
            data.append(round(right * scale))
        if sys.byteorder == "big":
            data.byteswap()

        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as file, wave.open(file, "wb") as wav:
            wav.setnchannels(2)
            wav.setsampwidth(2)
            wav.setframerate(self.rate)
            wav.writeframes(data)


def render(timeline, output):
    audio = timeline["audio"]
    if audio["bpm"] != 120 or timeline["video"]["fps"] != 60:
        raise ValueError("此配器以 120 BPM 和 60 fps 时间轴编写")
    cues = [event["frame"] for event in timeline["events"] if event["frame"] in audio["primaryAccentFrames"]]
    if cues != [120, 300, 450, 540, 600, 750]:
        raise ValueError("六个镜头落点有改动，需校正配器")

    score = Score(audio["sampleRate"], audio["sampleFrames"], audio["samplesPerVideoFrame"])
    opening = [
        (0, 62, .17, -.13), (30, 69, .12, .22), (90, 65, .14, -.02),
        (120, 74, .30, .18), (150, 69, .16, -.32), (210, 67, .14, .22),
        (240, 65, .16, -.18), (270, 60, .11, .14),
        (300, 62, .23, -.18), (330, 65, .13, .12), (390, 69, .13, -.28),
        (450, 62, .22, .13), (480, 65, .12, -.33), (510, 67, .10, .15),
        (540, 74, .15, 0), (570, 69, .09, .14),
    ]
    closing = [
        (600, 62, .26, -.29), (630, 69, .11, .24), (660, 72, .13, -.19),
        (690, 65, .13, .32), (720, 69, .18, -.30), (750, 74, .29, -.18),
        (750, 77, .13, .38), (780, 72, .13, .34), (810, 69, .11, -.47),
        (840, 74, .17, .13),
    ]
    for frame, note, gain, pan in opening + closing:
        score.pluck(frame, note, gain, pan)
    for frame, gain, hz, sweep in [
        (120, .24, 60, 34), (300, .26, 59, 48), (450, .37, 54, 66),
        (600, .38, 51, 59), (660, .20, 52, 53), (720, .23, 53, 56),
        (750, .47, 46, 76), (780, .19, 50, 52), (840, .19, 49, 40),
    ]:
        score.drum(frame, gain, hz, sweep)
    for frame, gain, pan in [(120, .10, -.13), (540, .20, .10), (600, .12, .18), (750, .14, .24), (810, .05, .32)]:
        score.tap(frame, gain, pan)
    for frame, notes, gain, duration in [
        (0, (50, 57), .034, 5.3), (285, (46, 53, 57), .038, 3.67),
        (576, (45, 52, 60), .061, 2.75), (714, (38, 50, 57, 65), .089, 3.10),
    ]:
        for i, note in enumerate(notes):
            score.pad(frame, note, gain, -0.58 + 1.16 * i / (len(notes) - 1), duration)

    score.write(output)
    print(f"{output.name} · {audio['sampleRate']} Hz · {audio['sampleFrames']} 采样帧 · 六个执行帧 {cues}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="渲染《姑苏·一眼千年》15 秒原创导引配乐。")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    render(json.loads((ROOT / "TIMELINE.json").read_text(encoding="utf-8")), args.output)
