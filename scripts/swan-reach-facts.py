#!/usr/bin/env python3
"""Figures for the "Swan Reach in numbers" page (content/swan-reach-numbers*.md).

Reads the frames enabled in the final ImageIntegration block of each filter, from the WBPP
log behind every content/australia page, checks them against the page's own frame counts and
nights, then prints the weather, sharpness and altitude figures of exactly those frames
(from the file names and the N.I.N.A. keywords in the calibrated XISF headers).
Targets, frames, hours and nights on the page are computed by Hugo; the figures printed
here are typed into the three content files, together with their as_of date.
The clear-sky share is not computed here: it comes from the site's all-sky camera keograms.

New target: add its PixInsight folder to FOLDERS. Needs numpy and astropy.

Usage: python scripts/swan-reach-facts.py
"""
import re
import struct
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import astropy.units as u
import numpy as np
from astropy.coordinates import AltAz, EarthLocation, SkyCoord, get_body
from astropy.time import Time

CONTENT = Path(__file__).resolve().parents[1] / "content" / "australia"
ROOTS = [Path("C:/Astro/pixinsight"), Path("E:/Astro/pixinsight")]
FOLDERS = {
    "eso350-40": "cartwheel", "ngc1097": "NGC 1097", "ngc1291": "NGC 1291", "ngc1851": "NGC 1851",
    "ngc2440": "NGC 2440",
    "ngc253": "NGC 253", "ngc300": "NGC 300", "ngc346": "NGC 346", "ngc6744": "NGC 6744",
    "ngc7293": "Helix Nebula", "ngc7793": "NGC 7793",
}
# The log to read when it is not the latest one (Helix: the masters of the later run were discarded)
LOGS = {"ngc7293": "20261115094139.log"}
# Filters integrated in the log but not used in the image
UNUSED = {"eso350-40": {"Ha"}}
FILTER_NAMES = {"O3": "OIII", "S2": "SII"}
FRAME = re.compile(r"_(\d+\.\d+)_([A-Za-z0-9]+)_(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})_")
FWHM = re.compile(r"FWHM_?(\d+\.\d+)")
KEYS = {"AMBTEMP": "temp", "HUMIDITY": "humidity", "WINDSPD": "wind", "XBINNING": "bin", "SITELAT": "lat", "SITELONG": "lon"}
MEGAPIXELS = 6248 * 4176 / 1e6
ZONE = ZoneInfo("Australia/Adelaide")


def final_frames(log):
    # {(filter, exposure): [enabled frame names]}; the last II.images block of a pair is the integration
    result, block = {}, None
    for line in log.read_text(encoding="utf-8", errors="replace").splitlines():
        if "II.images = [" in line:
            block = []
        elif block is not None:
            entry = re.search(r'\[(true|false), "([^"]+)"', line)
            if entry:
                block.append((entry[1] == "true", Path(entry[2]).name))
            elif "];" in line:
                pairs = {(m[2], float(m[1])) for m in (FRAME.search(name) for _, name in block)}
                if len(pairs) != 1:
                    sys.exit(f"{log}: integration block with mixed filters or exposures: {pairs}")
                result[pairs.pop()] = [name for enabled, name in block if enabled]
                block = None
    return result


def header(path):
    with open(path, "rb") as f:
        size = struct.unpack("<I", f.read(16)[8:12])[0]
        text = f.read(size).decode("utf-8", "replace")
    return {KEYS[k]: float(v.strip("' ")) for k, v in re.findall(r'<FITSKeyword name="([A-Z]+)" value="([^"]*)"', text) if k in KEYS}


def read_target(slug):
    folders = [root / FOLDERS[slug] for root in ROOTS]
    logs = {p.name: p for folder in folders for p in folder.glob("output/logs/*.log")}
    lights = {p.stem: p for folder in folders for p in folder.glob("process/**/lights/*.xisf")}
    page = (CONTENT / slug / "index.md").read_text(encoding="utf-8").split("\nversions:")[0]
    ra, dec = (float(re.search(rf"^  {k}: (\S+)", (CONTENT / slug / "index.md").read_text(encoding="utf-8"), re.M)[1]) for k in ("ra", "dec"))
    frames, counts = [], {}
    for (flt, exposure), names in final_frames(logs[LOGS.get(slug) or max(logs)]).items():
        if flt in UNUSED.get(slug, ()):
            continue
        counts[FILTER_NAMES.get(flt, flt)] = (len(names), int(exposure))
        for name in names:
            start = datetime.strptime(FRAME.search(name)[3], "%Y-%m-%d_%H-%M-%S")
            light = lights[re.sub(r"_a_.*$", "_a", Path(name).stem)]
            frames.append({"target": slug, "filter": flt, "exposure": exposure, "start": start, "ra": ra, "dec": dec,
                           "night": (start - timedelta(hours=12)).date(), "fwhm": float(FWHM.search(name)[1]),
                           "bytes": light.stat().st_size, **header(light)})
    on_page = {f: (int(n), int(e)) for f, n, e in re.findall(r'- name: "(\w+)"\n +subs: "(\d+) x (\d+)s"', page)}
    nights = set(re.findall(r"\d{4}-\d{2}-\d{2}", re.search(r"dates: \[(.*?)\]", page)[1]))
    same = counts == on_page and nights == {str(f["night"]) for f in frames}
    print(f"{slug}: {'matches the page' if same else f'DIFFERS: log {counts}, page {on_page}'}")
    return frames


def describe(f):
    return f"{f['target']} {f['filter']} {f['exposure']:.0f}s {f['start']:%d/%m/%Y %H:%M}"


def main():
    missing = {p.parent.name for p in CONTENT.glob("*/index.md")} - FOLDERS.keys()
    if missing:
        sys.exit(f"No PixInsight folder in FOLDERS for: {', '.join(sorted(missing))}")
    frames = sorted((f for slug in FOLDERS for f in read_target(slug)), key=lambda f: f["start"])

    times = Time([f["start"].replace(tzinfo=ZONE) + timedelta(seconds=f["exposure"] / 2) for f in frames])
    site = EarthLocation(lat=frames[0]["lat"] * u.deg, lon=frames[0]["lon"] * u.deg)
    sky = AltAz(obstime=times, location=site)
    altitude = SkyCoord([f["ra"] for f in frames] * u.deg, [f["dec"] for f in frames] * u.deg).transform_to(sky).alt.deg
    moon = get_body("moon", times, site).transform_to(sky).alt.deg
    for f, a in zip(frames, altitude):
        f["altitude"] = float(a)

    seconds = np.array([f["exposure"] for f in frames])
    nights = defaultdict(list)
    for f in frames:
        nights[f["night"]].append(f)
    print(f"\n{len(frames)} frames, {seconds.sum() / 3600:.2f} h, {len(nights)} nights, "
          f"{min(nights):%d/%m/%Y} to {max(nights):%d/%m/%Y} ({(max(nights) - min(nights)).days + 1} calendar nights)")
    for key in ("temp", "humidity", "wind", "fwhm", "altitude"):
        low, high = min(frames, key=lambda f: f[key]), max(frames, key=lambda f: f[key])
        print(f"{key}: median {np.median([f[key] for f in frames]):.2f}, lowest {low[key]:.3f} ({describe(low)}), highest {high[key]:.3f} ({describe(high)})")
    for exposure in sorted(set(seconds)):
        part = seconds == exposure
        print(f"{exposure:.0f} s: {part.sum()} frames ({100 * part.mean():.1f}%), {100 * seconds[part].sum() / seconds.sum():.1f}% of the exposure")
    print(f"Moon above the horizon: {seconds[moon > 0].sum() / 3600:.1f} h ({100 * seconds[moon > 0].sum() / seconds.sum():.0f}%)")
    print(f"{sum(f['bytes'] for f in frames) / 1e9:.1f} GB, {sum(MEGAPIXELS / f['bin'] ** 2 for f in frames) / 1000:.1f} gigapixels")
    for night, group in sorted(nights.items(), key=lambda n: -sum(f["exposure"] for f in n[1]))[:3]:
        print(f"Fullest night {night:%d/%m/%Y}: {sum(f['exposure'] for f in group) / 60:.0f} min, {dict(Counter((f['filter'], f['exposure']) for f in group))}")

    streak = best = [min(nights)]
    for night in sorted(nights)[1:]:
        streak = streak + [night] if (night - streak[-1]).days == 1 else [night]
        best = max(best, streak, key=len)
    print(f"Longest streak: {len(best)} nights, {best[0]:%d/%m/%Y} to {best[-1]:%d/%m/%Y}")


if __name__ == "__main__":
    main()
