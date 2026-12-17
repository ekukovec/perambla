export const kinds = ['See', 'Eat', 'Do'] as const
export type Kind = (typeof kinds)[number]

export type Hours = [open: number, close: number] | null

/** Opening hours from Monday to Sunday. 7.5 means 7:30, null means closed. */
const week = (usual: Hours, except: Partial<Record<'mon' | 'thu' | 'fri' | 'sat' | 'sun', Hours>> = {}): Hours[] =>
  (['mon', '', '', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => (day && day in except ? except[day] ?? null : usual))

export type Photo = {
  file: string
  alt: string
  /** CSS object-position: the part to keep when the photo is cropped */
  focus: string
  title: string
  author: string
  licence: string
  licenceUrl: string
  source: string
}

export type Place = {
  id: string
  name: string
  area: string
  kind: Kind
  layout: 'full' | 'left' | 'right' | 'text-only'
  /** Latitude and longitude, from OpenStreetMap */
  at: [number, number]
  why: string
  /**
   * The shortest hours of the year, so a plan holds in any season.
   * From OpenStreetMap and official sites, December 2026. Public holidays differ.
   */
  hours: Hours[]
  /** Minutes a visit takes */
  stay: number
  /** Not somewhere to be in the rain */
  outdoor?: true
  meal?: 'breakfast' | 'lunch' | 'drinks'
  photo?: Photo
}

export const hero: Photo = {
  file: 'hero.webp',
  alt: 'A bicycle leaning against a stone wall in a strip of late light',
  focus: '35% 100%',
  title: 'Bicycle (Unsplash 5jzL32st0Pk)',
  author: 'Jake North',
  licence: 'CC0',
  licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  source: 'https://commons.wikimedia.org/wiki/File:Bicycle_(Unsplash_5jzL32st0Pk).jpg',
}

export const places: Place[] = [
  {
    id: 'designmuseum',
    name: 'Designmuseum Danmark',
    area: 'Frederiksstaden',
    kind: 'See',
    layout: 'full',
    at: [55.68637, 12.59354],
    why: 'Go for the chairs, stay for the courtyard.',
    hours: week([10, 18], { mon: null, thu: [10, 20] }),
    stay: 90,
    photo: {
      file: 'designmuseum.webp',
      alt: 'The grey stone front of Designmuseum Danmark across its cobbled courtyard',
      focus: '50% 55%',
      title: 'Designmuseum Danmark 2025',
      author: 'August Dominus',
      licence: 'CC0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      source: 'https://commons.wikimedia.org/wiki/File:Designmuseum_Danmark_2025.jpg',
    },
  },
  {
    id: 'torvehallerne',
    name: 'Torvehallerne',
    area: 'Nørreport',
    kind: 'Eat',
    layout: 'right',
    at: [55.68388, 12.56957],
    why: 'Two glass halls of food stalls. Arrive hungry and walk a full lap before you choose.',
    hours: week([10, 19], { fri: [10, 20], sat: [10, 18], sun: [11, 17] }),
    stay: 60,
    meal: 'lunch',
    photo: {
      file: 'torvehallerne.webp',
      alt: 'Dark rye loaves stacked on a bakery counter',
      focus: '30% 50%',
      title: 'Bread (16078851224)',
      author: 'Susanne Nilsson',
      licence: 'CC BY-SA 2.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
      source: 'https://commons.wikimedia.org/wiki/File:Bread_(16078851224).jpg',
    },
  },
  {
    id: 'assistens',
    name: 'Assistens Cemetery',
    area: 'Nørrebro',
    kind: 'See',
    layout: 'text-only',
    at: [55.69079, 12.5496],
    why: 'Hans Christian Andersen and Kierkegaard are buried here. The living come to read in the shade.',
    hours: week([7, 19]),
    stay: 45,
    outdoor: true,
  },
  {
    id: 'islands-brygge',
    name: 'Islands Brygge harbour bath',
    area: 'Islands Brygge',
    kind: 'Do',
    layout: 'left',
    at: [55.66859, 12.57766],
    why: 'Swim in the middle of the city, for free. Lifeguards are there from June to September.',
    hours: week([7, 21]),
    stay: 60,
    outdoor: true,
    photo: {
      file: 'islands-brygge.webp',
      alt: 'Swimmers on top of the wooden diving tower under a grey sky',
      focus: '78% 50%',
      title: 'Nyhavn Canal in 2019.21',
      author: 'CAPTAIN RAJU',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Nyhavn_Canal_in_2019.21.jpg',
    },
  },
  {
    id: 'superkilen',
    name: 'Superkilen',
    area: 'Nørrebro',
    kind: 'Do',
    layout: 'full',
    at: [55.70173, 12.54338],
    why: 'A 750-metre park furnished with benches and signs from around sixty countries.',
    hours: week([0, 24]),
    stay: 40,
    outdoor: true,
    photo: {
      file: 'superkilen.webp',
      alt: 'White lines curving over wet black asphalt at Superkilen',
      focus: '50% 60%',
      title: '2 Superkilen Park',
      author: 'Lorie Shaull',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:2_Superkilen_Park.jpg',
    },
  },
  {
    id: 'schonnemann',
    name: 'Schønnemann',
    area: 'Indre By',
    kind: 'Eat',
    layout: 'text-only',
    at: [55.68281, 12.57602],
    why: 'Open rye sandwiches since 1877, at lunch only. Book ahead.',
    hours: week([11.5, 17]),
    stay: 75,
    meal: 'lunch',
  },
  {
    id: 'round-tower',
    name: 'Round Tower',
    area: 'Indre By',
    kind: 'See',
    layout: 'left',
    at: [55.68136, 12.57579],
    why: 'No stairs until the very top. A wide brick ramp winds up seven and a half times.',
    hours: week([10, 18]),
    stay: 45,
    photo: {
      file: 'round-tower.webp',
      alt: 'Window light on the white walls and brick ramp inside the Round Tower',
      focus: '22% 50%',
      title: 'Rundetårn - interior, 20220617 1002 6714',
      author: 'Jakub Hałun',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Rundet%C3%A5rn_-_interior,_20220617_1002_6714.jpg',
    },
  },
  {
    id: 'kings-garden',
    name: 'King’s Garden',
    area: 'Indre By',
    kind: 'Do',
    layout: 'full',
    at: [55.68509, 12.57986],
    why: 'Walk the lime avenue, then find a patch of grass facing Rosenborg Castle.',
    hours: week([7, 17]),
    stay: 40,
    outdoor: true,
    photo: {
      file: 'kings-garden.webp',
      alt: 'A long avenue of clipped lime trees in King’s Garden',
      focus: '50% 70%',
      title: 'Kongens Have - avenue',
      author: 'RAYANDBEE from United Kingdom',
      licence: 'CC BY 2.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/2.0',
      source: 'https://commons.wikimedia.org/wiki/File:Kongens_Have_-_avenue.jpg',
    },
  },
  {
    id: 'hart',
    name: 'Hart Bageri',
    area: 'Frederiksberg',
    kind: 'Eat',
    layout: 'text-only',
    at: [55.67538, 12.5455],
    why: 'Get the cardamom croissant. Expect a queue at weekends.',
    hours: week([7.5, 18], { sat: [7.5, 17], sun: [7.5, 17] }),
    stay: 30,
    meal: 'breakfast',
  },
  {
    id: 'glyptotek',
    name: 'Ny Carlsberg Glyptotek',
    area: 'Vesterbro',
    kind: 'See',
    layout: 'right',
    at: [55.67253, 12.57193],
    why: 'The sculpture can wait. Sit under the palms in the winter garden first.',
    hours: week([10, 17], { mon: null, thu: [10, 21] }),
    stay: 90,
    photo: {
      file: 'glyptotek.webp',
      alt: 'Palms beneath the glass dome of the Glyptotek winter garden',
      focus: '50% 40%',
      title: 'Winter garden - Ny Carlsberg Glyptotek - Copenhagen - DSC09245',
      author: 'Daderot',
      licence: 'CC0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      source: 'https://commons.wikimedia.org/wiki/File:Winter_garden_-_Ny_Carlsberg_Glyptotek_-_Copenhagen_-_DSC09245.JPG',
    },
  },
  {
    id: 'palm-house',
    name: 'The Palm House',
    area: 'Botanical Garden',
    kind: 'Do',
    layout: 'full',
    at: [55.68751, 12.57296],
    why: 'Climb the iron spiral stairs and look down on the palms.',
    hours: week([10, 15.5], { mon: null }),
    stay: 45,
    photo: {
      file: 'palm-house.webp',
      alt: 'Looking up through leaves into the glass dome of the Palm House',
      focus: '50% 60%',
      title: '2023-04-19 Palm House Copenhagen 01',
      author: 'Bärbel Miemietz',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:2023-04-19_Palm_House_Copenhagen_01.jpg',
    },
  },
  {
    id: 'la-banchina',
    name: 'La Banchina',
    area: 'Refshaleøen',
    kind: 'Eat',
    layout: 'text-only',
    at: [55.68929, 12.61091],
    why: 'A tiny waterside wine bar with a jetty to swim from.',
    hours: week([8, 18], { thu: [8, 20], fri: [8, 20], sat: [8, 20] }),
    stay: 60,
    outdoor: true,
    meal: 'drinks',
  },
  {
    id: 'grundtvig',
    name: 'Grundtvig’s Church',
    area: 'Bispebjerg',
    kind: 'See',
    layout: 'left',
    at: [55.71658, 12.53389],
    why: 'Even the altar is built from the same pale yellow brick as the walls.',
    hours: week([9, 16], { thu: [9, 18], sun: null }),
    stay: 40,
    photo: {
      file: 'grundtvig.webp',
      alt: 'Tall yellow brick columns in the side aisle of Grundtvig’s Church',
      focus: '42% 50%',
      title: 'Grundtvigs Kirke, right nave',
      author: 'Gerda Arendt',
      licence: 'CC0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      source: 'https://commons.wikimedia.org/wiki/File:Grundtvigs_Kirke,_right_nave.jpg',
    },
  },
]

export const isPlace = (id: string) => places.some((place) => place.id === id)

/** Somewhere to eat or sit down during the day. Only suggested nearby, never planned. */
export type Cafe = Pick<Place, 'id' | 'name' | 'at' | 'why' | 'hours'>

export const cafes: Cafe[] = [
  {
    id: 'sankt-peders',
    name: 'Sankt Peders Bageri',
    at: [55.67913, 12.56914],
    why: 'The city’s oldest bakery. On Wednesdays, get the cinnamon bun.',
    hours: week([7.5, 17], { sat: [8, 16], sun: null }),
  },
  {
    id: 'sonny',
    name: 'Sonny',
    at: [55.67693, 12.57427],
    why: 'A small café on a backstreet in the old town.',
    hours: week([7.5, 16], { sat: [9, 16], sun: [9, 16] }),
  },
  {
    id: 'original-coffee',
    name: 'Original Coffee',
    at: [55.68375, 12.58998],
    why: 'Coffee on Bredgade, down the road from Designmuseum.',
    hours: week([7, 17], { sat: [8.5, 16], sun: [8.5, 16] }),
  },
  {
    id: 'atelier-september',
    name: 'Atelier September',
    at: [55.68741, 12.58498],
    why: 'Breakfast plates and good coffee behind King’s Garden.',
    hours: week([7.5, 18], { sat: [9, 17], sun: [9, 17] }),
  },
  {
    id: 'andersen-bakery',
    name: 'Andersen Bakery',
    at: [55.66723, 12.57848],
    why: 'Japanese-Danish baking, a short walk from the harbour bath.',
    hours: week([6.5, 19]),
  },
  {
    id: 'cafe-alma',
    name: 'Café Alma',
    at: [55.66548, 12.57863],
    why: 'A neighbourhood café, good for a late brunch.',
    hours: week([10, 24]),
  },
  {
    id: 'collective-bakery',
    name: 'Collective Bakery',
    at: [55.69671, 12.54561],
    why: 'Sourdough and pastries on Nørrebrogade.',
    hours: week([7, 17], { sat: [7, 16], sun: [7, 16] }),
  },
  {
    id: 'coffee-collective',
    name: 'Coffee Collective',
    at: [55.69372, 12.54228],
    why: 'A local roaster on Jægersborggade, a good street to wander.',
    hours: week([7, 19], { sat: [8, 19], sun: [8, 19] }),
  },
  {
    id: 'lille-bakery',
    name: 'Lille Bakery',
    at: [55.69009, 12.61309],
    why: 'Bread and pastries in the old shipyard, steps from La Banchina.',
    hours: [null, null, [8, 17], [8, 17], [8, 17], [8, 17], [8, 17]],
  },
]
