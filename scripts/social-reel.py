#!/usr/bin/env python3
"""Build a vertical Instagram Reel (slow zoom from the whole field into one detail) for one image page.

Usage:
  python scripts/social-reel.py content/australia/ngc346 [--x 0.5] [--y 0.5] [--zoom 3] [--seconds 15]
                                [--rotate auto|cw|ccw|none] [--title "NGC 346"]

The source is the page's featured_image. A landscape frame is rotated 90 degrees clockwise, as in
social-images.py. --x and --y set the zoom target as a fraction of the rotated image width and height.
The object name (the page title before the colon, or --title) shows in small text for the first 2 seconds.

Output in social/<slug>/ (does not touch the post texts or the other images):
  reel.mp4   1080x1920, 30 fps, H.264 + silent AAC track, fast-start
Needs ffmpeg on PATH.
"""
import argparse
import math
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None

WIDTH, HEIGHT, FPS = 1080, 1920, 30
HOLD_START, HOLD_END = 1.5, 2.5  # seconds on the full field and on the detail
TITLE_SHOW, TITLE_FADE = 1.5, 0.5  # title fully visible, then fades out
FONT = "C:/Windows/Fonts/segoeui.ttf"


def front_matter(bundle):
    return (bundle / "index.md").read_text(encoding="utf-8").split("---", 2)[1]


def field(front, name):
    match = re.search(rf'^{name}:\s*"([^"]*)"', front, re.M)
    if not match:
        raise SystemExit(f"No {name} in the front matter")
    return match.group(1)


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

    font = ImageFont.truetype(FONT, 56)
    out = Path("social") / args.bundle.name
    out.mkdir(parents=True, exist_ok=True)
    target = out / "reel.mp4"
    ffmpeg = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
         "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
         "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-profile:v", "high",
         "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(target)],
        stdin=subprocess.PIPE)

    frames = round(args.seconds * FPS)
    zoom_time = args.seconds - HOLD_START - HOLD_END
    for i in range(frames):
        t = i / FPS
        p = ease(min(max((t - HOLD_START) / zoom_time, 0), 1))
        # Interpolate the window size geometrically so the zoom speed looks even
        w = w0 * (w1 / w0) ** p
        h = w / aspect
        cx = cx0 + (cx1 - cx0) * p
        cy = cy0 + (cy1 - cy0) * p
        box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
        frame = image.resize((WIDTH, HEIGHT), Image.BICUBIC, box=box, reducing_gap=2.0)

        alpha = 1.0 if t < TITLE_SHOW else max(0.0, 1 - (t - TITLE_SHOW) / TITLE_FADE)
        if alpha > 0:
            layer = Image.new("RGBA", frame.size, (0, 0, 0, 0))
            draw = ImageDraw.Draw(layer)
            text_w = draw.textlength(title, font=font)
            # Lower third, clear of the Reels caption and buttons at the bottom
            pos = ((WIDTH - text_w) / 2, HEIGHT * 0.70)
            draw.text(pos, title, font=font, fill=(255, 255, 255, round(230 * alpha)),
                      stroke_width=2, stroke_fill=(0, 0, 0, round(160 * alpha)))
            frame = Image.alpha_composite(frame.convert("RGBA"), layer).convert("RGB")
        ffmpeg.stdin.write(frame.tobytes())

    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    print(f"{target}: {WIDTH}x{HEIGHT}, {args.seconds:g} s, zoom {args.zoom:g}x to ({args.x}, {args.y}), rotation {mode}")


if __name__ == "__main__":
    main()
