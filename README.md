# Perambla

A city break companion: choose what to see, get a walkable plan for each day, and turn the trip into a film.

## How it works

1. **Pick:** open a city and keep the sights, food and activities you like.
2. **Plan:** your picks are grouped by area and opening hours into walkable days.
3. **Go:** the plan and map work offline, and the day can be rearranged when it rains or you run late.
4. **Remember:** photos are matched to the places you visited and become an animated map film.

Every trip works for one person. Inviting others is optional.

## Run it

```bash
npm install
npm run dev            # marketing page at /, the app at /app
npm run dev -- --host  # also on your phone, over the same Wi-Fi
npm test
npm run build && npm run preview  # the finished app, which also works offline
```

Offline use needs `localhost` or an https address, so it won't work over plain Wi-Fi on a phone.

During the trip, `/app` opens on today's next stop. To see that before the trip starts, add a time, and rain if you
like: `/app?at=2027-05-14T13:20&rain=13-16#today`. Nothing is saved in this preview. The forecast comes from
[MET Norway](https://api.met.no/doc/TermsOfService), for the city centre and never for the phone's position.

Every push to `main` goes live through Cloudflare, using `wrangler.jsonc`.

- `index.html` and `src/site.css`: the marketing page
- `app.html` and the rest of `src/`: the app
- `src/base.css`: type and colours they share

Places, opening hours and photo credits are in `src/places.ts`. After adding or moving a place, run
`uv run scripts/build_map.py` to fetch the streets and walking routes again into `src/map.json`. The original screens are in `design/`.

## Roadmap

- [ ] **Prototype:** Copenhagen only, with place cards, picks and an automatic day plan on a map
- [ ] **Version 1:** more cities, offline use and replanning
- [ ] **Version 2:** photos and the trip film
- [ ] **Later:** invitations, voting, payments and an Android app

## Decisions

- Web app first, designed for phones.
- Places come from real map data. AI only chooses and arranges them.
- The look is a calm, modern independent travel magazine: photography, a custom map style, and one accent colour per city.
