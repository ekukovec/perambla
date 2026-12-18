# Perambla

A city break companion: choose what to see, get a walkable plan for each day, and turn the trip into a film.

## How it works

1. **Pick:** choose any city and keep the sights, food and activities you like. Some cities have a guide of our own. For the
   rest, the places come from Wikivoyage and Wikidata, and people can add their own.
2. **Plan:** your picks are grouped by area and opening hours into walkable days.
3. **Go:** the plan and map work offline, and the day can be rearranged when it rains or you run late.
4. **Remember:** photos are matched to the places you visited and become an animated map film.

A trip works for one person, or for several who plan it together.

## Run it

```bash
npm install
npm test
npm run dev   # marketing page at /, the app at /app
npm run api   # in a second terminal: accounts and trips
npm run build && npm run api  # the finished app on http://localhost:8787, which also works offline
```

Before the first `npm run api`, make a secret: `echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > .dev.vars`.
Locally, login codes aren't sent. They show up in the terminal that runs `npm run api`. To send real ones through Resend,
add `RESEND_API_KEY=…` to `.dev.vars`. The live site needs both as secrets.

Plans that people put online wait until someone has checked them, in the app under Profile, “Plans to check”. That shows up
for the account whose email address is in `REVIEWER`, in `.dev.vars` and as a secret on the live site.

Offline use needs `localhost` or an https address, so it won't work over plain Wi-Fi on a phone.

During the trip, `/app` opens on today's next stop. To see that before the trip starts, log in and add a time, and rain
if you like: `/app?at=2027-05-14T13:20&rain=13-16#today`. Nothing is saved in this preview. The forecast comes from
[MET Norway](https://api.met.no/doc/TermsOfService), for the city centre and never for the phone's position.

Every push to `main` goes live through Cloudflare, using `wrangler.jsonc`.

- `index.html` and `src/site.css`: the marketing page
- `app.html` and the rest of `src/`: the app. `src/account.ts` holds the login and trips on the device and syncs them,
  and `src/trips.ts` merges what several people changed in the same trip. A trip has one or more cities (`parts`), and
  `src/way.ts` works out what getting from one to the next leaves of the days
- `src/photos.ts`: finds the place of each photo, from the time and spot the camera wrote in it
- `worker/`: the server for `/api`, with accounts by [Better Auth](https://better-auth.com). `migrations/` has its tables, and
  photos and tickets are in an R2 bucket called `perambla`
- `worker/letters.ts`: what our emails say and how they look. `node scripts/build_emails.ts` writes them to `emails/`, to
  look at or to paste into a template at Resend
- `privacy.html` and `terms.html`: keep these true when the app starts storing something new
- `public/logo.svg` and `public/favicon.svg`: the logo, and a simpler one for browser tabs
- `src/base.css`: type and colours they share

## Cities without a guide

All of this happens on the device, and is kept there for offline use:

- `src/towns.ts`: the city field. Its list in `public/towns/` is made by `python3 scripts/build_towns.py` from GeoNames
- `src/streets.ts`: turns map tiles from OpenFreeMap into our drawing and works out the walks
- `src/suggestions.ts`: places from Wikivoyage and Wikidata, with photos from Wikimedia Commons

A trip keeps a copy of the city and of every place in it that isn’t from a guide, so it doesn’t depend on those services.

## Our guides

Places, opening hours and photo credits are in `src/cities/`, one file per city. After adding or moving a place, run
`uv run scripts/build_map.py ljubljana` to fetch the streets and walking routes again into `src/maps/`. The original screens are in `design/`.

The film's music is in `public/music/`, from recordings that Musopen put in the public domain, found on Wikimedia Commons:
[Satie, Gymnopédie No. 1](https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg)
and [Chopin, Nocturne Op. 15 No. 1](https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_Op._15_no._1_in_F_major.ogg)
(CC0, played by Luke Faulkner, without its loud middle part). Any new track needs a licence that allows use in films people
post, and must not be registered with YouTube's Content ID.

## Roadmap

- [x] **Prototype:** Copenhagen only, with place cards, picks and an automatic day plan on a map
- [ ] **Accounts:** register, log in, a profile, and trips on every device
- [ ] **Better plans, shared plans:** hotel and arrival times, Ljubljana, planning together, public profiles and published plans
- [x] **Redesign:** tabs, home, a new trip form and a trip overview, any city, several cities in one trip, easier changes to a day, notes, lists, tickets and costs, and following people
- [x] **Photos:** photos matched to their places, and a page to look back on the trip
- [ ] **Film:** the paid trip film
- [ ] **Later:** public transport, comments, notifications and prints

## Decisions

- Web app first, designed for phones.
- Places come from real map data. AI only chooses and arranges them.
- The look is a calm, modern independent travel magazine: photography, a custom map style, and one accent colour per city.
