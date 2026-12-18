# Travel Map

Find things to do, save them to lists, and export the lists to **Organic Maps** as bookmarks.
It's an installable web app (PWA) for iPhone and PC. Everything you save stays on your device.

**Open it:** https://jackusergit.github.io/travel-map/

## Install on iPhone
1. Open the link above in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open **Travel Map** from the Home Screen. Allow location when asked, so distances are measured from you.
4. **Settings → OpenTripMap key:** paste your free key from dev.opentripmap.org. It stays on the device and is never put in backups.

On PC, open the link in Chrome or Edge. To install it, use the install icon in the address bar.

## What it does (phase 1)
- **Collections:** 🌟 First visit (best-known sights, ranked) and 🎉 Local fun (fun things nearby, smaller places favoured). **Sort** by Popular, Nearest or A–Z, and turn on **Popular only**. Popularity comes from OpenTripMap (1–3 stars, plus 🏛 Heritage) and reflects how well known a place is, not visitor reviews. Most categories also have **specific filters** (e.g. Activities → Winter sports, Spas & saunas, Cinemas). **Ask Claude for ideas** copies a ready-made request for a list (first visit, local favourites, rainy days, food, evenings, free) and opens Claude.
- **Explore:** things to do around you, the map centre or a searched place. Categories: Things to do, Sights, Museums, Outdoors, Activities, Food, Cafés, Nightlife, Shopping, Landmarks (Wikipedia) and Claude ideas. Filter by Indoor/Outdoor/Both, set the distance, and switch between List and Map.
- **Search** places or addresses (Photon / OpenStreetMap).
- **Place details:** address, opening hours, website and description when available, plus Indoor/Outdoor, category, a **Visited** tick and **notes**.
- **Save to lists.** The **Map** tab shows saved places nearest first, with distance and direction. Saved places work offline.
- **Directions** open your default app (Settings: Organic Maps, Apple Maps or Google Maps). Press and hold for another app.
- **Export to Organic Maps:** from Lists, export the whole list or ticked places as KML (with category colours), KMZ or GPX. On iPhone, choose **Import with Organic Maps** in the share sheet.
- **Settings:** Warm light / Bright light / Dark, Match phone, Big buttons, km/miles, English names, directions app and travel mode, backup and restore.
- **Import ideas file from Claude** (Settings → Your data). See the format below.

## Claude ideas file format
JSON (or CSV with the same column names). Each place needs `name`, `lat` and `lon`; everything else is optional.

```json
{
  "list": "Montreal ideas",
  "places": [
    {
      "name": "Mount Royal lookout",
      "name_fr": "Belvédère Kondiaronk",
      "category": "Outdoors",
      "io": "outdoor",
      "lat": 45.5035, "lon": -73.5872,
      "address": "Chemin Olmsted, Montréal",
      "description": "Best view over downtown; 20–30 min walk up.",
      "hours": "Mo-Su 06:00-24:00",
      "price": "Free",
      "links": "https://example.org",
      "rating": 3,
      "tags": "first visit"
    }
  ]
}
```
- `category`: Stay, Food & drink, Café, Sight, Museum, Outdoors, Activity, Nightlife, Shopping, Transport or Other (close wording is matched).
- `io`: `indoor`, `outdoor` or `both`.
- `rating`: 1–3 (3 = must-see). Used by the Popular sort and the First visit collection.
- `tags`: e.g. `first visit`, `local`, `rainy day`, `food`, `evening`, `free`.
- `hours`: OpenStreetMap `opening_hours` format, e.g. `Mo-Fr 09:00-17:00; Sa 10:00-16:00`, used for the "Open now" badge.

Imported ideas appear in **Explore** near where they are (marked "Claude file"), even offline. You can also add them all to a list in one tap.

## Sources for Explore (Settings → Sources)
| Source | Key | What it adds |
|---|---|---|
| 📘 Wikivoyage travel guides | none | What travellers recommend: See, Do, Eat (budget / mid-range / splurge), Drink, Buy, Sleep, with hours, prices and a write-up. Guides you open are kept for offline use. |
| 🗺 Geoapify | free, no card ([myprojects.geoapify.com](https://myprojects.geoapify.com)) | Many more restaurants, cafés, bars, spas, cinemas, parks (OpenStreetMap data, 3,000 credits/day) |
| 🎉 Wikidata festivals | no key | Yearly festivals in the nearest towns, anywhere, with the months they usually run (months also read from Wikipedia) |
| 📘 Wikivoyage events | no key | Events and festivals from each travel guide's Events / Festivals section |
| 🎫 Ticketmaster | optional, needs a company email | Ticketed concerts, sports and shows by date |
| 🧭 OpenTripMap | free, optional | Landmarks and how well known they are |
| ⭐ Google Places | later | Star ratings and review counts (needs a Google Cloud key with billing) |

Results from different sources are merged when they're the same place. Wikivoyage entries show a **📘 Guide pick** badge and rank highest under **Popular**.

## Data sources
Map © OpenStreetMap contributors, tiles by [OpenFreeMap](https://openfreemap.org). Places from [Wikivoyage](https://en.wikivoyage.org) (CC BY-SA), [Geoapify](https://www.geoapify.com), [Ticketmaster](https://developer.ticketmaster.com), [OpenTripMap](https://opentripmap.io), OpenStreetMap ([Photon](https://photon.komoot.io), [Overpass](https://overpass-api.de)) Wikidata (CC0) and Wikipedia. MapLibre GL JS (BSD-3-Clause).

## Files
`index.html`, `app.css`, `app.js` (the whole app, no build step), `sw.js` (offline cache), `manifest.webmanifest`, `icons/`.
