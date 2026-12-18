#!/usr/bin/env python3
"""Build a vertical Instagram Reel (slow zoom from the whole field into one detail, or out with --reverse)
for one image page.

Usage:
  python scripts/social-reel.py content/australia/ngc346 [--x 0.5] [--y 0.5] [--zoom 3] [--seconds 15]
                                [--rotate auto|cw|ccw|none] [--title "NGC 346"] [--reverse]
                                [--music track.mp3 [--music-start 12.5]]

The source is the page's featured_image. A landscape frame is rotated 90 degrees clockwise, as in
social-images.py. --x and --y set the zoom target as a fraction of the rotated image width and height.
--reverse opens on that detail and zooms out to the whole field, so the strongest frame comes first.
The object name (the page title before the colon, or --title) shows for the first 2 seconds.
If social/<slug>/reel-captions.txt exists, its lines replace that title, one caption per line:
  0-2.5 M16 · Eagle Nebula
  3-6 5,700 light-years away, in Serpens
(start-end in seconds, then the text; the first line is drawn larger). Each caption fades in and out
on a soft dark band; "|" forces a line break and long lines wrap.

Output in social/<slug>/ (does not touch the post texts or the other images):
  reel.mp4   1080x1920, 30 fps, H.264 + AAC, fast-start
The audio is silent unless --music gives a track (a royalty-free file you may use on social media).
--music-start skips into the track; it fades in and out and is normalised to -14 LUFS.
Needs ffmpeg on PATH.
"""
import argparse
import math
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

Image.MAX_IMAGE_PIXELS = None

WIDTH, HEIGHT, FPS = 1080, 1920, 30
HOLD_START, HOLD_END = 0.5, 2.5  # seconds on the first and the last view
TITLE_END, CAPTION_FADE = 2.0, 0.4  # default title shown 0-2 s; fade in/out of each caption
MUSIC_FADE_IN, MUSIC_FADE_OUT = 0.5, 2.0  # seconds
FONT = "C:/Windows/Fonts/Futura Md BT Medium.ttf"
TITLE_SIZE, TEXT_SIZE, TEXT_WIDTH = 76, 54, 920  # px
TEXT_Y = 0.70  # top of the text block, as a fraction of the height (clear of the Reels caption and buttons)


def front_matter(bundle):
    return (bundle / "index.md").read_text(encoding="utf-8").split("---", 2)[1]


def field(front, name):
    match = re.search(rf'^{name}:\s*"([^"]*)"', front, re.M)
    if not match:
        raise SystemExit(f"No {name} in the front matter")
    return match.group(1)


def read_captions(path, title):
    # [(start, end, text)]; default: the title alone for the first seconds
    if not path.exists():
        return [(0.0, TITLE_END, title)]
    captions = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            span, text = line.strip().split(" ", 1)
            start, end = span.split("-")
            captions.append((float(start), float(end), text.strip()))
    return captions


def wrap(draw, text, font):
    # "|" forces a line break; longer lines wrap at TEXT_WIDTH
    lines = []
    for part in text.split("|"):
        current = ""
        for word in part.split():
            trial = f"{current} {word}".strip()
            if current and draw.textlength(trial, font=font) > TEXT_WIDTH:
                lines.append(current)
                current = word
            else:
                current = trial
        lines.append(current)
    return lines


def caption_layer(text, size):
    # Full-frame RGBA layer: soft dark band with the text centred on it
    font = ImageFont.truetype(FONT, size)
    text_layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(text_layer)
    lines = wrap(draw, text, font)
    line_h = round(size * 1.3)
    top = round(HEIGHT * TEXT_Y)
    bottom = top + line_h * len(lines)
    band = Image.new("L", (WIDTH, HEIGHT), 0)
    ImageDraw.Draw(band).rectangle((0, top - 40, WIDTH, bottom + 40), fill=120)
    layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    layer.putalpha(band.filter(ImageFilter.GaussianBlur(30)))
    for n, line in enumerate(lines):
        x = (WIDTH - draw.textlength(line, font=font)) / 2
        draw.text((x, top + n * line_h), line, font=font, fill=(255, 255, 255, 240),
                  stroke_width=2, stroke_fill=(0, 0, 0, 140))
    return Image.alpha_composite(layer, text_layer)


def ease(t):
    # Smooth start and stop (cosine ease-in-out), t in [0, 1]
    return (1 - math.cos(math.pi * t)) / 2


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--x", type=float, default=0.5)
    parser.add_argument("--y", type=float, default=0.5)
    parser.add_argument("--zoom", type=float, default=3.0)
    parser.add_argument("--seconds", type=float, default=15.0)
    parser.add_argument("--rotate", choices=("auto", "cw", "ccw", "none"), default="auto")
    parser.add_argument("--title")
    parser.add_argument("--music", type=Path)
    parser.add_argument("--music-start", type=float, default=0.0)
    parser.add_argument("--reverse", action="store_true")
    args = parser.parse_args()

    front = front_matter(args.bundle)
    title = args.title or field(front, "title").split(":")[0].strip()
    image = Image.open(args.bundle / field(front, "featured_image")).convert("RGB")

    mode = args.rotate
    if mode == "auto":
        mode = "cw" if image.width > image.height else "none"
    if mode == "cw":
        image = image.transpose(Image.ROTATE_270)
    elif mode == "ccw":
        image = image.transpose(Image.ROTATE_90)

    # Start window: the largest 9:16 box that fits the image, centred
    aspect = WIDTH / HEIGHT
    w0 = min(image.width, image.height * aspect)
    h0 = w0 / aspect
    cx0, cy0 = image.width / 2, image.height / 2
    # End window: zoomed in on (x, y), clamped inside the image
    w1, h1 = w0 / args.zoom, h0 / args.zoom
    if h1 < HEIGHT:
        raise SystemExit(f"--zoom {args.zoom} would upscale the source ({h1:.0f} px < {HEIGHT} px)")
    cx1 = min(max(image.width * args.x, w1 / 2), image.width - w1 / 2)
    cy1 = min(max(image.height * args.y, h1 / 2), image.height - h1 / 2)

    out = Path("social") / args.bundle.name
    out.mkdir(parents=True, exist_ok=True)
    captions = [(start, end, caption_layer(text, TITLE_SIZE if n == 0 else TEXT_SIZE))
                for n, (start, end, text) in enumerate(read_captions(out / "reel-captions.txt", title))]
    target = out / "reel.mp4"
    if args.music:
        # Music track from --music-start, faded in and out, normalised to social-media loudness
        fade_out = args.seconds - MUSIC_FADE_OUT
        audio_in = ["-ss", str(args.music_start), "-t", str(args.seconds), "-i", str(args.music)]
        audio_filter = ["-af", f"afade=t=in:d={MUSIC_FADE_IN},afade=t=out:st={fade_out}:d={MUSIC_FADE_OUT},"
                               "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000", "-ac", "2"]
    else:
        audio_in = ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"]
        audio_filter = []
    ffmpeg = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
         *audio_in,
         "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-profile:v", "high",
         *audio_filter,
         "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(target)],
        stdin=subprocess.PIPE)

    frames = round(args.seconds * FPS)
    zoom_time = args.seconds - HOLD_START - HOLD_END
    for i in range(frames):
        t = i / FPS
        p = ease(min(max((t - HOLD_START) / zoom_time, 0), 1))
        if args.reverse:
            p = 1 - p
        # Interpolate the window size geometrically so the zoom speed looks even
        w = w0 * (w1 / w0) ** p
        h = w / aspect
        cx = cx0 + (cx1 - cx0) * p
        cy = cy0 + (cy1 - cy0) * p
        box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
        frame = image.resize((WIDTH, HEIGHT), Image.BICUBIC, box=box, reducing_gap=2.0)

        for start, end, layer in captions:
            # A caption starting at 0 is visible from the first frame
            fade_in = 1.0 if start == 0 else (t - start) / CAPTION_FADE
            alpha = min(max(min(fade_in, (end - t) / CAPTION_FADE), 0.0), 1.0)
            if alpha > 0:
                if alpha < 1:
                    layer = layer.copy()
                    layer.putalpha(layer.getchannel("A").point(lambda a: round(a * alpha)))
                frame = Image.alpha_composite(frame.convert("RGBA"), layer).convert("RGB")
        ffmpeg.stdin.write(frame.tobytes())

    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    direction = "out from" if args.reverse else "to"
    print(f"{target}: {WIDTH}x{HEIGHT}, {args.seconds:g} s, zoom {args.zoom:g}x {direction} ({args.x}, {args.y}), "
          f"rotation {mode}")


if __name__ == "__main__":
    main()
