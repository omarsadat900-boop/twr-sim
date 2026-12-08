# 3D uçak modelleri

Kule görünümündeki gerçek tip modelleri FlightGear uçuş simülatörünün açık kaynak uçaklarından dönüştürüldü
(GNU GPL v2; kaynaklar https://github.com/FGMEMBERS). Kokpit, kabin içi ve ışık efektleri çıkarıldı; dış gövde,
iniş takımı ve boya olduğu gibi kullanıldı. Dönüştürme araçları: `kaynak/tools/fg/` (`build_models.sh`).

| Dosya | Tip | Kaynak (FGMEMBERS) | Boya |
|---|---|---|---|
| B738.glb | Boeing 737-800 | 737NG (David Culp, Syd Adams, Innis Cunningham) | Turkish Airlines TC-JGE |
| A320.glb | Airbus A320 | A320-family | Airbus house |
| B744.glb | Boeing 747-400 (747-8i modeli, 747-400 boyuna ölçekli) | 747-8i | beyaz |
| A350.glb | Airbus A350-900 | A350XWB | beyaz |
| B763.glb | Boeing 767-300 | 767-300 | Delta |
| A310.glb | Airbus A310-300 | A310 | Air Transat |
| DH8D.glb | Dash 8 Q400 | Q400 | Bombardier house |
| GLF5.glb | Gulfstream (GLF4/GLF5 için) | GulfstreamG550 | varsayılan |
| C172.glb | Cessna 172 | c172p | varsayılan |
| BE40.glb | BE40 yerine Citation Bravo (benzer iş jeti) | Citation-Bravo | varsayılan |

2026-12-08'e kadar `A350.glb` amvlab 3d Aircraft Models'tan (https://github.com/amvlab/aircraft-models, CC BY 4.0) geliyordu;
iniş takımı kaba olduğu için FlightGear A350XWB ile değiştirildi (lisans metni `LICENSE-CC-BY-4.0.txt` geçmiş için duruyor).


## Vehicles
| File | Source | Licence |
|---|---|---|
| followme.glb | FlightGear 767-300 aircraft, Models/Operations/Followme | GPL v2+ |
| bus.glb | FlightGear 767-300 aircraft, Models/Operations/Bus | GPL v2+ |
| gse_fuel.glb | FlightGear 777 aircraft, Models/Ground/Services/Fuel-Truck (Volvo FM fuel truck; hose objects removed) | GPL v2+ |
| gse_catering.glb | FlightGear 777 aircraft, Models/Ground/Services/Catering (Volvo FM catering loader, 2R) | GPL v2+ |
| gse_loader.glb | FlightGear 777 aircraft, Models/Ground/Services/Baggage/cargo_ramp_1 (loader truck only) | GPL v2+ |
| gse_cart.glb, gse_uld.glb | FlightGear 777 aircraft, cargo_ramp_1 (trolley1 baggage cart, trolley4 container dolly) | GPL v2+ |
| gse_tractor.glb | FlightGear 767-300 aircraft, Models/Operations/Baggage (tractor part of chariot) | GPL v2+ |
| gse_stairs.glb | FlightGear 767-300 aircraft, Models/Operations/Stairways | GPL v2+ |

Ground service vehicles (tower view, round parked aircraft) are converted with `kaynak/tools/fg/fg2glb.py` / `ac2glb.py`;
the loader, carts and tractor were first cut out of the bigger .ac scenes (`splitac.py`, `clipac.py` in the same folder).

## Arazi
`data/terrain.json`: AWS Terrain Tiles (terrarium, zoom 11; SRTM/GMTED tabanlı, kamu verisi), `tools/terrain.py` ile üretildi.

## Surroundings (buildings, roads, pylons, jet bridge positions)
- Overture Maps Foundation, release 2026-11-18.0 (https://overturemaps.org), read with `kaynak/tools/surround.py` into `data/surround.json`.
  - Contains OpenStreetMap data © OpenStreetMap contributors, available under the Open Database License (ODbL): https://www.openstreetmap.org/copyright
  - Building footprints from Microsoft ML Buildings (CDLA Permissive 2.0).
  - Building heights are mostly estimated from class and footprint size; footprints, names and positions are from the data.

## Airline liveries (logos and titles)
The airline paint is drawn in the browser (`kaynak/public/models.js`, `LIVERY`) on top of the models, using the airlines' real logos and titles from `public/liv/`:
| File | Source |
|---|---|
| thy_icon.svg, thy_title.svg, pgt_title.svg | Soaring Symbols (https://github.com/anhthang/soaring-symbols), Turkish Airlines and Pegasus vector logos (title cropped from the wordmark) |
| tkj_a.png, tkj_title.png, sxs_title.png, cai_c.png, cai_title.png, kkk_logo.png, kkk_title.png | airline-logos collection (https://github.com/Jxck-S/airline-logos) |
| fg/b738_THY/PGT/SXS/CAI.jpg, fg/art_*.png | FlightGear 737-800 liveries painted from photos of the real aircraft (https://github.com/FGMEMBERS/737-800YV, Models/Liveries-800: THY, PGT, SXS, CAI; GPL v2+). The B738 wears them as its texture; `art_*.png` holds their side and fin paint, projected onto the A320 and A350. Built by `kaynak/tools/fg/fg_liveries.py` |
| fg/b738_AJT.jpg, fg/art_AJT.png | AJet, composed by the same script from the FlightGear Pegasus texture (paint removed), the AJet "A" and the AJet title above |

Since 2026-12-08 the THY, Pegasus, AJet, SunExpress and Corendon liveries come from the FlightGear textures; the older Soaring Symbols / airline-logos files of those airlines are no longer drawn.
`A320.glb`: the "AIRBUS A320" titles of its house texture were painted white (they showed through the airline paint).

All logos and titles are trademarks of their airlines (Turkish Airlines, AJet, Pegasus, SunExpress, Corendon, AtlasGlobal). They are used here only to show the real liveries in this private, non-commercial training simulator.
