---
name: add-image
description: Add a new astrophoto (DSO, planet, Sun, Moon, comet; still or time-lapse video) to the Hugo gallery. Covers the page bundle, front matter, EN/IT/RU translations, R2 upload, local test and deploy. Use when the user wants to publish a new image or edit an existing image page.
---

# Add an image to the gallery

Each image is a Hugo page bundle with three language files. The page image (JPEG q95; PNG accepted) is **not committed**: it lives in Cloudflare R2 and CI fetches it before building. Order matters: upload to R2 *before* pushing, or the deploy builds without the image.

## 1. Gather inputs (ask only for what is missing)

- Image file (JPEG, or PNG) and, if relevant, the annotated version (`*.annotated.png` is the convention).
- Object name and short descriptive subtitle (e.g. "LDN 1295: The Giraffe Nebula").
- Section: `dso/nebulas`, `dso/galaxies`, `dso/clusters`, `sso/<body>` (jupiter, mars, moon, sun, saturn, venus, uranus, neptune, comets), or `australia` (Swan Reach remote rig).
- Capture nights, location and Bortle class.
- Equipment, total exposure, focal length, per-filter subs and integration.
- Processing notes (default tools: PixInsight; planets add AutoStakkert!3).

If the user names a PixInsight object folder (e.g. `E:\Astro\pixinsight\vdB 142`), read the facts from it instead of asking: `python scripts/pi_logs.py "<folder>"` prints the latest WBPP log's final Light groups per filter and exposure (use the "active" count, never the group total; `Clear` is `L`), the `SESSION:` nights, and the lights' header (SITELAT/SITELONG, telescope, camera, focal length). The location name and Bortle class come from the local, git-ignored `scripts/sites.local.json`; if the site is not in it, ask the user and never write coordinates into the repo. Show the figures to the user before using them.

Do not guess exposure figures. Compute `total_exposure` as the sum of the filter integrations and check the arithmetic (subs x seconds).

## 2. Create the bundle

Path: `content/<section>/<slug>/` with `index.md` (EN), `index.it.md`, `index.ru.md`, plus the image (JPEG or PNG).

- DSO slug: lowercase catalogue id, e.g. `ldn1295`, `m31-andromeda`, `sh2-114`.
- Solar-system slug: capture date, e.g. `2024-08-17`, or `YYYY-MM-DD-<designation>` for comets.
- Copy the front matter of a sibling page of the same kind (nebula, galaxy, planet) and adapt it. Do not invent new fields.

Front matter fields: `title`, `date` (publication timestamp, drives the Latest page), `categories`, `equipment`, `description`, `total_exposure`, `focal_length`, `locations` (name, bortle, dates as `YYYY-MM-DD`), `featured_image`, `filters` (name, subs as `"96 x 300s"`, integration as `"8h 00m"`).
Mosaic (the log has `PANEL:` keywords; `pi_logs.py` prints "Mosaic: N panels"): add `mosaic_panels: N` after `description`, and per filter keep `subs` and `integration` as the totals over all panels, with one extra line after them: `panels: [{n: 1, subs: "23 x 600s"}, {n: 2, subs: "25 x 600s"}]` (active count per panel, panel numbers as in the log). `total_exposure` is the sum over all panels. The exposure panel shows a Mosaic Panels card and the frames per panel in each filter row; `social-export.py` adds a "Mosaic of N panels" line to the post stats. Say in the body text (EN, IT, RU) that the image is a mosaic of N panels.

Rules:
- **List `NEQ6 Pro` in `equipment` for every image taken from Italy** (home-site and Italian dark-site captures all use it). Exceptions: the Swan Reach remote rig (see "Remote rig" below), which uses the Paramount ME instead, and captures with `GAR's Merz-Dallmeyer 162mm`, which rides on its own Dallmeyer mount in the GAR dome (no mount listed). Never list both on one capture.
- Equipment names must match existing ones exactly (they become taxonomy pages). Grep the other pages before adding a new name.
- `categories` is a translated value: `Nebula` / `Nebulose` / `Туманности`. Copy the IT and RU values from a sibling page of the same type.
- IT and RU files: translate `title`, `description`, location names, `bortle` ("Class 4" becomes "Classe 4" in IT), body text. Keep numeric and equipment fields identical. Use localized quotation marks.
- Body text: factual, no hype. Say how it was stacked and processed.
- Several captures of one object (different rigs, crops): use a `versions:` list as in `content/dso/clusters/m5/index.md`. Top-level fields still feed cards and the equipment index.
- Alt text and ISO dates are enforced in the layouts; just keep dates in `YYYY-MM-DD`.

### Detail crops (tighter crops of regions of the image)
For zoom-ins on parts of the same data (not other captures: those are `versions`). The user crops each region in PixInsight and saves it as `<name>.crop.xisf` next to the main XISF; Claude makes the JPGs: `python scripts/web-copies.py --file "<crop>.crop.xisf" --out <scratch folder> --no-lookup --name <name>.crop` for each one (quality 95, 4:4:4), then copies only `<name>.crop.jpg` into the bundle (the facts.json stays in the scratch folder). Then add a `details:` list to the front matter of all three language files, same images and order, captions translated:
```yaml
details:
  - image: "M82.crop.jpg"
    caption: "M82 and its starburst plumes"   # short; IT and RU translated
    version: "fsq85"                          # only on pages with versions: the tab it belongs to
```
The page shows them as a "Details" strip of square thumbnails under the image (and its tabs); each opens in the fullscreen viewer with its caption, and the viewer's arrows (keys, buttons, swipe) move between the image and its details. Captions follow the body-text rules: factual, checked against sources. Cards and share previews keep using `featured_image`; the image sitemap lists the details. Crops wider than 2400 px get a full-size zoom file from `full-images.py` like any page image. Upload the crop JPGs to R2 with the page (step 3).

### Remote rig (Swan Reach, South Australia)

Images from the rented, shared remote rig go in the `australia` section: `content/australia/<slug>/` (flat, no subsections; the first five are ngc346, ngc1851, ngc300, ngc253, ngc6744). Use the same `categories` values as for Italian pages of the same type. Use these values:

- `equipment`: `["RCOS 16\"", "ASI2600MM Pro", "Paramount ME", "Astrodon LRGBSHO 2\" filters"]`. No `NEQ6 Pro`. Before writing, grep existing pages and reuse any matching name exactly (the Astrodon and RCOS names are new to the site until the first page is added, so the first one defines them for all later pages).
- `focal_length`: `"3660mm"` (the user's stated value for this rig; it depends on the spacing, so do not "correct" it to the listed 3360 mm). Change it only if the user says a reducer was used or the spacing changed.
- `locations`: name `"Swan Reach, South Australia, Australia"` (IT: `"Swan Reach, Australia Meridionale, Australia"`; RU: `"Суон-Рич, Южная Австралия, Австралия"`). Capture dates in `YYYY-MM-DD`. **`bortle`: `"Class 1"`** (IT `"Classe 1"`, RU `"Класс 1"`), as stated by the user for Swan Reach. The sky quality (about 21.98 SQM at moonless best) can go in the body text if it helps.
- Filters: names as for other pages (`L`, `R`, `G`, `B`, `Ha`, `OIII`, `SII`). Astrodon filters are 2", so they are not the Antlia 36 mm set.
- The frames belong to the whole group that shares the rig, not to the user alone. Say so in the body text ("data collected jointly by the group sharing the rig"). Do not write any copyright wording for these pages. The user has supplied the collaborators, to be credited in the body text on every Swan Reach page ("in collaboration with ...", alphabetical by surname): Paride Gabini, Rino Morra, Federico Palaia, Alessio Carmine Scipione (RU: Париде Габини, Рино Морра, Федерико Палайя, Алессио Кармине Щипионе). Do not name anyone else. The camera is the same ASI2600MM Pro as in the user's Italian setup, so reuse that equipment name unchanged.
- Frame counts come from the PixInsight integration log, not the NINA session log and not the user: check that the enabled images in each ImageIntegration `II.images` block of the WBPP log match the "active" counts `pi_logs.py` prints.
- Note for the layout: `layouts/_default/single.html` adds a copyright notice ("© year author. All rights reserved.") to each image's structured data, and the footer in `baseof.html` has a site-wide one. Writing nothing in the body does not remove either. If the user wants the per-image notice gone on remote pages, that needs a layout change (for example a front matter flag); propose it, do not edit the layout as part of adding an image.
- Add one factual sentence in the body: remotely operated rig at Swan Reach Imaging (link https://swanreachimaging.com.au), controlled with NINA. Do not state rental terms or prices on the site.
- Check Swan Reach Imaging's terms for any credit requirement before the first publication; do not assume them.
- The rental ends around 03/01/2027. Old pages stay valid, so write them in the past tense ("captured remotely from...").

### Video / time-lapse
Put a poster frame PNG in the bundle, set `featured_image` and `video_poster` to it, and add `video: "videos/<body>/<name>.mp4"`, `video_width`, `video_height`. Upload the MP4 with
`node scripts/r2-upload-video.mjs <local-file> videos/<body>/<name>.mp4`
(key must start with `videos/`). Videos are served directly from R2 and never synced into `content/`.

## 3. Upload the image to R2

`node scripts/r2-upload.mjs` (skips files whose MD5 already matches). It needs `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` in the environment. Never write these into files or commands; if they are not set, tell the user which are missing and stop.

This writes to external storage: state what will be uploaded and get confirmation first.

### Full-size file for the zoom viewer (DSO, Australia, comets)
`python scripts/full-images.py --only <section>/<slug>` builds `full/<page path>/<name>.jpg` (quality 95, 4:4:4) for each page image whose source is wider than 2400 px and updates `data/full_images.json` (committed; it adds `data-zoom` to the hero). The source is the bundle image unless `scripts/full-sources.json` names another file (e.g. the XISF of an image published smaller; never an `.annotated` file). Then `node scripts/r2-upload-full.mjs <section>/<slug>` (dry run) and, after confirmation, the same with `--yes`: it uploads to the public media bucket under `full/`. Upload before pushing, or the zoom falls back to the hero.

## 4. Test locally

- `hugo server` or `hugo --minify`. Check the new page in EN, IT and RU, the section list, Latest, and the equipment pages.
- Clean up by deleting `public/` only. **Never delete `resources/_gen`** (the image-processing cache; regenerating it is very slow).
- Node 24 and Hugo 0.168.0 (extended) are the pinned versions; match them.

## 5. Commit and deploy

Pushing to `main` triggers the GitHub Pages deploy. Show the diff summary and ask before committing or pushing. Commit message in English, short, imperative, e.g. "Add LDN 1295 (Giraffe Nebula)". The image must not appear in `git status` (`content/**/*.png` and `*.jpg` are ignored); if it does, stop.

## Out of scope

Posting to AstroBin is done by the user (its API is read-only). Instagram, Pinterest and Facebook posts go through the Buffer MCP, only after the user approves the exact text, image and channel; a queued post publishes by itself, so never call `create_post` without that approval, and the user confirms every R2 upload of a social image. Post text (caption, acquisition summary) goes only into the chat or a git-ignored local folder, never into `content/` or `static/`. `python scripts/social-export.py content/<section>/<slug>` writes `social/<slug>/post-instagram.txt` (link in bio) and `post-web.txt` (page URL, for Facebook and Pinterest), each with English first, then Italian, in the fixed template: title, intro, then 📍 🔭 📷 ⏱️ 💻 lines, link, hashtags. All figures come from the page front matter; the intro is the page description and the hashtags are generic, so edit both by hand per object and check every claim against the page.
