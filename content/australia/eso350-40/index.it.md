---
title: "ESO 350-40: la Galassia Ruota di Carro"
date: 2026-12-02T22:00:00+01:00
categories: ["Galassie"]
equipment: ["RCOS 16", "ASI2600MM Pro", "Paramount ME", "Astrodon LRGBSHO 2 filters"]
description: "Una galassia ad anello nello Scultore, a circa 400-500 milioni di anni luce, il cui anello esterno di stelle giovani si è formato dopo che una galassia più piccola l'ha attraversata al centro."
total_exposure: "13h 15m"
focal_length: "3660mm"
locations:
  - name: "Swan Reach, Australia Meridionale, Australia"
    bortle: "Classe 1"
    dates: ["2026-11-04", "2026-11-05", "2026-11-07", "2026-11-11", "2026-11-14", "2026-11-15", "2026-11-30", "2026-12-01"]
featured_image: "ESO350-40_closeup.jpg"
filters:
  - name: "L"
    subs: "100 x 300s"
    integration: "8h 20m"
  - name: "R"
    subs: "20 x 300s"
    integration: "1h 40m"
  - name: "G"
    subs: "19 x 300s"
    integration: "1h 35m"
  - name: "B"
    subs: "20 x 300s"
    integration: "1h 40m"
# Two crops of the same data, switchable on the page (as on M5). The first is
# shown by default; the top-level fields above feed cards and share previews.
versions:
  - id: "closeup"
    label: "Ravvicinata"
    image: "ESO350-40_closeup.jpg"
    note: |
      Un ritaglio stretto degli stessi dati attorno alla Ruota di Carro e alle sue due piccole galassie compagne.
    equipment: ["RCOS 16", "ASI2600MM Pro", "Paramount ME", "Astrodon LRGBSHO 2 filters"]
    total_exposure: "13h 15m"
    focal_length: "3660mm"
    locations:
      - name: "Swan Reach, Australia Meridionale, Australia"
        bortle: "Classe 1"
        dates: ["2026-11-04", "2026-11-05", "2026-11-07", "2026-11-11", "2026-11-14", "2026-11-15", "2026-11-30", "2026-12-01"]
    filters:
      - name: "L"
        subs: "100 x 300s"
        integration: "8h 20m"
      - name: "R"
        subs: "20 x 300s"
        integration: "1h 40m"
      - name: "G"
        subs: "19 x 300s"
        integration: "1h 35m"
      - name: "B"
        subs: "20 x 300s"
        integration: "1h 40m"
  - id: "full"
    label: "Campo intero"
    image: "ESO350-40_wide.jpg"
    note: |
      Il campo intero, di circa 21 per 14 primi d'arco, con la Ruota di Carro al centro e altre piccole galassie sparse nel campo.
    equipment: ["RCOS 16", "ASI2600MM Pro", "Paramount ME", "Astrodon LRGBSHO 2 filters"]
    total_exposure: "13h 15m"
    focal_length: "3660mm"
    locations:
      - name: "Swan Reach, Australia Meridionale, Australia"
        bortle: "Classe 1"
        dates: ["2026-11-04", "2026-11-05", "2026-11-07", "2026-11-11", "2026-11-14", "2026-11-15", "2026-11-30", "2026-12-01"]
    filters:
      - name: "L"
        subs: "100 x 300s"
        integration: "8h 20m"
      - name: "R"
        subs: "20 x 300s"
        integration: "1h 40m"
      - name: "G"
        subs: "19 x 300s"
        integration: "1h 35m"
      - name: "B"
        subs: "20 x 300s"
        integration: "1h 40m"
coordinates:
  ra: 9.42128
  dec: -33.71633
  constellation: "Scultore"
objects:
  - name: "ESO 350-40 (Cartwheel Galaxy)"
    wikidata: "Q1208155"
    wikipedia: "https://en.wikipedia.org/wiki/Cartwheel_Galaxy"
sources:
  - name: "Wikipedia"
    url: "https://en.wikipedia.org/wiki/Cartwheel_Galaxy"
  - name: "NASA"
    url: "https://science.nasa.gov/missions/webb/webb-captures-stellar-gymnastics-in-the-cartwheel-galaxy/"
  - name: "Chandra X-ray Observatory"
    url: "https://chandra.harvard.edu/photo/2006/cartwheel/"
---
La Galassia Ruota di Carro (ESO 350-40, PGC 2248) è una galassia ad anello nella costellazione dello Scultore. La NASA ne indica la distanza in circa 500 milioni di anni luce, mentre altre stime sono più basse: circa 431 milioni di anni luce dal suo redshift e circa 400 milioni in un comunicato di Chandra. Fu scoperta da Fritz Zwicky nel 1941. In cielo misura appena 1,1 per 0,9 primi d'arco, eppure il suo anello è più ampio della Via Lattea.

La sua forma è il risultato di una collisione: una galassia più piccola l'ha attraversata al centro, e le onde d'urto propagatesi verso l'esterno, come le increspature di uno stagno, hanno innescato ondate di formazione stellare che illuminano l'anello con milioni di stelle giovani. Prima della collisione era probabilmente una normale galassia a spirale. La datazione è incerta: secondo la NASA l'anello esterno si espande da circa 440 milioni di anni, mentre altre stime collocano la collisione a circa 200-300 milioni di anni fa. Accanto all'anello si trovano due galassie compagne più piccole, PGC 2249 e PGC 2252.

Con i suoi 1,1 primi d'arco la galassia occupa solo circa 300 pixel dei 6.056 di larghezza del fotogramma, per questo la pagina mostra un ritaglio ravvicinato accanto al campo intero.

I dati sono stati ripresi in remoto da Swan Reach, Australia Meridionale, nell'arco di otto notti, in collaborazione con Paride Gabini, Rino Morra, Federico Palaia e Alessio Carmine Scipione, con un telescopio gestito tramite NINA presso [Swan Reach Imaging](https://swanreachimaging.com.au). Le pose sono state raccolte congiuntamente dal gruppo che condivide il telescopio. Sommato ed elaborato in PixInsight.
