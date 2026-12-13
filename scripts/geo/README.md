# Villages and settlements (OpenStreetMap import)

Seed data for the `villages` table: every named settlement (place=city/town/village/hamlet/suburb) that
OpenStreetMap has inside the 78 districts seeded in `apps/api/src/geo/geo.sql`.

| file | what |
| --- | --- |
| `import-osm.mjs` | reproducible downloader + matcher (documented at the top) |
| `villages.json` | `[{ districtId, nameAz, nameRu, lat, lng, osmId }]` |
| `villages.sql` | one idempotent `INSERT ... ON CONFLICT (district_id, name_az) DO NOTHING` |
| `report.json` | per-district counts, every dropped OSM object with the reason, ambiguities |

## Source, date, license

- Source: OpenStreetMap, queried through the Overpass API (overpass-api.de, fallback overpass.kumi.systems).
- OSM data timestamp: 2026-12-13T20:10:52Z. Import run: 2026-12-13.
- License: **Open Database License (ODbL) 1.0**. Attribution **"© OpenStreetMap contributors"** with a link to
  https://www.openstreetmap.org/copyright is required wherever this data (or a map/list derived from it) is shown,
  e.g. in the site footer / about page and the app's about screen. Derived databases that are made public must stay under ODbL.

## Run

```sh
node scripts/geo/import-osm.mjs <raw-cache-dir>     # downloads ~83 Overpass queries (slow, polite), caches them
psql "$DATABASE_URL" -f apps/api/src/geo/geo.sql   # districts first (fixed ids)
psql "$DATABASE_URL" -f scripts/geo/villages.sql   # then villages; safe to re-run
```

## How districts are matched

- OSM `admin_level=6` holds all rayons and cities (`admin_level=4` is only Nakhchivan AR). Each boundary is matched to a
  seeded district by folded name with `rayonu` / `İnzibati Ərazisi` stripped ("X rayonu" -> rayon, otherwise city). All 80 OSM
  boundaries matched or were mapped by hand: Qaradağ rayonu -> Bakı (1), Hadrut -> Xocavənd (65).
- Baku: the admin_level=6 "Bakı" relation covers only part of the city, so the admin_level=5 relation "Bakı İnzibati Ərazisi"
  (r3764541) is scanned too (Mərdəkan, Buzovna, Maştağa, Şağan, Hövsan ...).
- Places matched by more than one boundary (border-crossing ways, overlapping boundaries) are resolved with an Overpass
  `is_in` lookup on their exact point; a point inside both a city and a rayon goes to the city.
- **Şuşa şəhəri (78)** has no OSM boundary of its own (Şuşa town lies in Şuşa rayonu), so it gets no villages.
- **Ağdərə rayonu** (OSM r17092684) is not a seeded district: 131 settlement nodes that lie only inside it are excluded
  (listed in `report.json` under `dropped`). Decide whether to attach them to Tərtər / Kəlbəcər and add an entry to
  `EXTRA_BOUNDARIES` in the script.

## Cleaning

- name_az = `name:az`, else `name`; name_ru = `name:ru`, else NULL. A trailing " kəndi" and a "Name \\ District" or "Name / District" qualifier are removed.
- Dropped: no name, no letters, longer than 80 chars, not written in the Azerbaijani Latin alphabet, and the district's own town
  (e.g. "Quba" in Quba rayonu, "Şuşa" in Şuşa rayonu) because that is the district itself.
- Duplicates (same folded name in one district, usually a node plus a residential area way) keep the highest place rank
  (city > town > village > hamlet > suburb), then nodes over ways, then the one closest to the district's median point.
- Folded columns use exactly `foldName()` from `apps/api/src/geo/geo.logic.ts`.

### Clean-up rules (added in review)

- Names ending in " yolu" (roads) are dropped.
- A trailing parenthetical alternative name is removed ("Ayaq Qərvənd (Ayaq Garvend)" -> "Ayaq Qərvənd").
- A trailing district name used by mappers to tell namesakes apart is removed ("Laza Qəbələ" -> "Laza"), but only when the
  rest is itself a settlement name somewhere in the download and not a bare modifier, so "Yeni Xocavənd", "Bala Kəngərli",
  "Bəhruz Kəngərli" and "Yuxarı Daşkəsən" stay intact.
- English transliterations used as the only name have their digraphs converted ("Baghbanlar" -> "Bağbanlar",
  "New Kanarchay" -> "Yeni Kanarçay"). These four need a manual check: Arçan (Qusar), Yeni Kanarçay (Qusar),
  Garaağaji (Tərtər, ru "Гараагаджы", probably "Qaraağacı"), Deşdahat (Qubadlı).
- Spelling variants of the same place in one district are merged when they are within 500 m and their normalised names
  (ordinal words -> digits, "qəsəbəsi" removed, word order ignored) are equal or 1-2 edits apart, never when their numbers
  differ. The spelling with more Azerbaijani letters, without "qəsəbəsi", and the longer one wins ("Məzrəli" over
  "Mazreli", "Əlix" over "Elik", "Udullu Birinci" over "Udullu 1"). Every rename and merge is in `report.json`
  (`renamed`, `dropped`).

## Counts per district (total 4287)

| id | district | settlements |
| --- | --- | --- |
| 1 | Bakı | 102 |
| 2 | Gəncə | 13 |
| 3 | Sumqayıt | 9 |
| 4 | Mingəçevir | 10 |
| 5 | Lənkəran şəhəri | 3 |
| 6 | Naftalan | 2 |
| 7 | Şəki şəhəri | 1 |
| 8 | Şirvan | 1 |
| 9 | Yevlax şəhəri | 0 |
| 10 | Xankəndi | 3 |
| 11 | Naxçıvan | 7 |
| 12 | Abşeron | 23 |
| 13 | Ağcabədi | 47 |
| 14 | Ağdam | 80 |
| 15 | Ağdaş | 79 |
| 16 | Ağstafa | 39 |
| 17 | Ağsu | 79 |
| 18 | Astara | 95 |
| 19 | Balakən | 61 |
| 20 | Beyləqan | 46 |
| 21 | Bərdə | 110 |
| 22 | Biləsuvar | 27 |
| 23 | Cəbrayıl | 5 |
| 24 | Cəlilabad | 122 |
| 25 | Daşkəsən | 50 |
| 26 | Füzuli | 44 |
| 27 | Gədəbəy | 111 |
| 28 | Goranboy | 87 |
| 29 | Göyçay | 62 |
| 30 | Göygöl | 44 |
| 31 | Hacıqabul | 31 |
| 32 | İmişli | 51 |
| 33 | İsmayıllı | 116 |
| 34 | Kəlbəcər | 28 |
| 35 | Kürdəmir | 60 |
| 36 | Laçın | 62 |
| 37 | Lənkəran | 90 |
| 38 | Lerik | 155 |
| 39 | Masallı | 102 |
| 40 | Neftçala | 51 |
| 41 | Oğuz | 34 |
| 42 | Qax | 61 |
| 43 | Qazax | 36 |
| 44 | Qəbələ | 71 |
| 45 | Qobustan | 33 |
| 46 | Quba | 164 |
| 47 | Qubadlı | 25 |
| 48 | Qusar | 97 |
| 49 | Saatlı | 39 |
| 50 | Sabirabad | 75 |
| 51 | Salyan | 50 |
| 52 | Samux | 34 |
| 53 | Siyəzən | 34 |
| 54 | Şabran | 68 |
| 55 | Şamaxı | 70 |
| 56 | Şəki | 86 |
| 57 | Şəmkir | 68 |
| 58 | Şuşa | 55 |
| 59 | Tərtər | 51 |
| 60 | Tovuz | 104 |
| 61 | Ucar | 29 |
| 62 | Xaçmaz | 149 |
| 63 | Xızı | 29 |
| 64 | Xocalı | 84 |
| 65 | Xocavənd | 157 |
| 66 | Yardımlı | 87 |
| 67 | Yevlax | 53 |
| 68 | Zaqatala | 65 |
| 69 | Zəngilan | 25 |
| 70 | Zərdab | 42 |
| 71 | Babək | 34 |
| 72 | Culfa | 22 |
| 73 | Kəngərli | 11 |
| 74 | Ordubad | 47 |
| 75 | Sədərək | 3 |
| 76 | Şahbuz | 23 |
| 77 | Şərur | 64 |
| 78 | Şuşa şəhəri | 0 |
