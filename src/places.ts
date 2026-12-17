export const kinds = ['See', 'Eat', 'Do'] as const
export type Kind = (typeof kinds)[number]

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
  photo?: Photo
}

export const hero: Photo = {
  file: 'hero.webp',
  alt: 'A bicycle leaning against a stone wall in a strip of late light',
  focus: '50% 100%',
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
  },
  {
    id: 'islands-brygge',
    name: 'Islands Brygge harbour bath',
    area: 'Islands Brygge',
    kind: 'Do',
    layout: 'left',
    at: [55.66859, 12.57766],
    why: 'Swim in the middle of the city, for free. Lifeguards are there from June to September.',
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
  },
  {
    id: 'round-tower',
    name: 'Round Tower',
    area: 'Indre By',
    kind: 'See',
    layout: 'left',
    at: [55.68136, 12.57579],
    why: 'No stairs until the very top. A wide brick ramp winds up seven and a half times.',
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
  },
  {
    id: 'glyptotek',
    name: 'Ny Carlsberg Glyptotek',
    area: 'Vesterbro',
    kind: 'See',
    layout: 'right',
    at: [55.67253, 12.57193],
    why: 'The sculpture can wait. Sit under the palms in the winter garden first.',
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
  },
  {
    id: 'grundtvig',
    name: 'Grundtvig’s Church',
    area: 'Bispebjerg',
    kind: 'See',
    layout: 'left',
    at: [55.71658, 12.53389],
    why: 'Even the altar is built from the same pale yellow brick as the walls.',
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
