import type { ProductionRecord } from '../types/production';

/**
 * THE PRODUCTION CATALOG — the single authoritative source for all 24 productions.
 *
 * Every title, credit, year, review, award, artwork path, trailer id and external
 * link displayed anywhere on the site is defined here exactly once. Components never
 * hardcode production content; they read these records through the selectors in
 * `src/lib/productions.ts` (gallery, Index dropdown, production page, UP NEXT shelf,
 * document metadata). Route = `/production/<slug>`.
 *
 * How to edit: docs/CONTENT_EDITING.md   Data model: docs/CONTENT_ARCHITECTURE.md
 * Verify after editing: `npm run validate:content && npm run test:content`
 *
 * Order matters: this array order is the gallery order and the "next production"
 * order. 12 films first, then 12 television productions.
 */
export const PRODUCTIONS: ProductionRecord[] = [
  {
    id: "backrooms",
    slug: "backrooms",
    title: "Backrooms",
    category: "Film",
    releaseYear: "2026",
    synopsis: "A strange doorway appears in the basement of a furniture showroom.",
    metaDescription: "A doorway that shouldn't exist opens in a furniture showroom's basement. Backrooms (2026), A24's sci-fi psychological horror — trailer, cast and reviews.",
    credits: {
      directors: ["Kane Parsons"],
      writers: ["Will Soodik"],
      cast: ["Chiwetel Ejiofor", "Renate Reinsve"]
    },
    metadata: {
      genres: ["Science Fiction", "Psychological Horror"],
      languages: ["English"],
      runtime: "1:50:00"
    },
    reviews: [
      {
        publication: "The Playlist",
        testimonial: "Something Far More Haunting",
        stars: 5
      },
      {
        publication: "The Daily Beast",
        testimonial: "Casts A Surrealistic Spell",
        stars: 4.5
      }
    ],
    awards: [],
    artwork: {
      disc: {
        src: "/media/films/backrooms/disc.webp",
        alt: "Backrooms disc artwork"
      },
      trailerPoster: {
        src: "/media/films/backrooms/trailer.webp",
        alt: "Backrooms — trailer still"
      },
      vector: {
        src: "/media/films/backrooms/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I like it in here",
      youtubeId: "0HjdiohVOik"
    },
    links: {
      streaming: "https://tv.apple.com/movie/backrooms/umc.cmc.gceh2i2w95yi0dm29fusg3jw",
      purchase: "https://shop.a24films.com/products/backrooms-blu-ray"
    }
  },
  {
    id: "the-invite",
    slug: "the-invite",
    title: "The Invite",
    category: "Film",
    releaseYear: "2026",
    synopsis: "Joe and Angela's marriage is on thin ice. When they invite their enigmatic upstairs neighbors for a dinner party, the night spirals into unexpected places. Have they reignited the spark or lit the match that burns it all down?",
    metaDescription: "A dinner with the enigmatic neighbors upstairs pushes Joe and Angela's marriage to the edge. The Invite (2026), an A24 comedy drama — trailer, cast, reviews.",
    credits: {
      directors: ["Olivia Wilde"],
      writers: ["Will McCormack", "Rashida Jones", "Cesc Gay"],
      cast: ["Seth Rogen", "Olivia Wilde", "Penélope Cruz", "Edward Norton"]
    },
    metadata: {
      genres: ["Comedy", "Drama"],
      languages: ["English"],
      runtime: "1:47:00"
    },
    reviews: [
      {
        publication: "The Times",
        testimonial: "Award-Worthy, Dazzling Sex Comedy",
        stars: 5
      },
      {
        publication: "Los Angeles Times",
        testimonial: "Wincing Laughs Of Recognition",
        stars: 4.5
      }
    ],
    awards: [],
    artwork: {
      disc: {
        src: "/media/films/the-invite/disc.webp",
        alt: "The Invite disc artwork"
      },
      trailerPoster: {
        src: "/media/films/the-invite/trailer.webp",
        alt: "The Invite — trailer still"
      },
      vector: {
        src: "/media/films/the-invite/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "It's called a conversation!",
      youtubeId: "OJ19I9q_hOQ"
    },
    links: {
      streaming: "https://tv.apple.com/movie/the-invite/umc.cmc.3sbug5lvmkkj1z2j3myx2g7wd"
    }
  },
  {
    id: "tony",
    slug: "tony",
    title: "Tony",
    category: "Film",
    releaseYear: "2026",
    synopsis: "A 19-year-old Anthony Bourdain travels to Provincetown and stumbles into the chaotic world of a restaurant kitchen, setting off a summer that will shape the course of his life.",
    metaDescription: "Nineteen-year-old Anthony Bourdain walks into a Provincetown kitchen and finds his life. Tony (2026), an A24 biographical comedy drama — trailer, cast, reviews.",
    credits: {
      directors: ["Matt Johnson"],
      writers: ["Matt Johnson", "Matthew Miller", "Todd Bartels", "Lou Howe"],
      cast: ["Dominic Sessa", "Emilia Jones", "Leo Woodall", "Antonio Banderas", "Stavros Halkias"]
    },
    metadata: {
      genres: ["Biographical", "Comedy", "Drama"],
      languages: ["English"],
      runtime: "1:46:00"
    },
    reviews: [
      {
        publication: "Consequence",
        testimonial: "Power Of The Unexpected",
        stars: 4.5
      },
      {
        publication: "The Globe and Mail",
        testimonial: "Rich One-Perfect-Summer Cinema",
        stars: 4.5
      }
    ],
    awards: [],
    artwork: {
      disc: {
        src: "/media/films/tony/disc.webp",
        alt: "Tony disc artwork"
      },
      trailerPoster: {
        src: "/media/films/tony/trailer.webp",
        alt: "Tony — trailer still"
      },
      vector: {
        src: "/media/films/tony/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Only my mother calls me Anthony",
      youtubeId: "k1MVnzd2aVc"
    },
    links: {
      streaming: "https://tv.apple.com/movie/tony/umc.cmc.2dl1qpr9j3uexq1aaugqof40o?ctx_at=6"
    }
  },
  {
    id: "marty-supreme",
    slug: "marty-supreme",
    title: "Marty Supreme",
    category: "Film",
    releaseYear: "2025",
    synopsis: "Marty Mauser, a young man with a dream no one respects, goes to hell and back in pursuit of greatness.",
    metaDescription: "Timothée Chalamet is Marty Mauser, a ping-pong hustler chasing greatness at any cost. Marty Supreme (2025) by Josh Safdie — trailer, cast, awards and reviews.",
    credits: {
      directors: ["Josh Safdie"],
      writers: ["Josh Safdie", "Ronald Bronstein"],
      cast: ["Timothée Chalamet", "Gwyneth Paltrow", "Kevin O'Leary", "Odessa A’zion", "Abel Ferrara", "Tyler Okonma"]
    },
    metadata: {
      genres: ["Comedy", "Drama", "Sport"],
      languages: ["English", "Japanese", "French", "Bosnian"],
      runtime: "2:29:00"
    },
    reviews: [
      {
        publication: "Variety",
        testimonial: "One Of Year’s Masterpieces",
        stars: 5
      },
      {
        publication: "Slashfilm",
        testimonial: "Chalamet’s Best Career Performance",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST ACTOR",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "BEST ACTOR",
        winner: "CRITICS CHOICE AWARDS"
      },
      {
        category: "BEST ACTOR",
        winner: "AACTA INTERNATIONAL AWARDS"
      },
      {
        category: "BEST PICTURE · BEST ACTOR",
        winner: "SATELLITE AWARDS"
      },
      {
        category: "BEST SCREENPLAY",
        winner: "NEW YORK FILM CRITICS CIRCLE"
      },
      {
        category: "BEST EDITING",
        winner: "LOS ANGELES FILM CRITICS ASSOCIATION"
      },
      {
        category: "+39 more",
        winner: ""
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/marty-supreme/disc.webp",
        alt: "Marty Supreme disc artwork"
      },
      trailerPoster: {
        src: "/media/films/marty-supreme/trailer.webp",
        alt: "Marty Supreme — trailer still"
      },
      vector: {
        src: "/media/films/marty-supreme/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I have a purpose",
      youtubeId: "s9gSuKaKcqM"
    },
    links: {
      streaming: "https://tv.apple.com/movie/marty-supreme/umc.cmc.2dzsje8605ufrvacjnxcr0gak",
      purchase: "https://shop.a24films.com/products/marty-supreme-blu-ray"
    }
  },
  {
    id: "the-smashing-machine",
    slug: "the-smashing-machine",
    title: "The Smashing Machine",
    category: "Film",
    releaseYear: "2025",
    synopsis: "The story of legendary mixed martial arts & UFC fighter Mark Kerr.",
    metaDescription: "Dwayne Johnson becomes MMA pioneer Mark Kerr in Benny Safdie's The Smashing Machine (2025). Venice Silver Lion winner — trailer, cast, awards and reviews on A24.",
    credits: {
      directors: ["Benny Safdie"],
      writers: ["Benny Safdie"],
      cast: ["Dwayne Johnson", "Emily Blunt"]
    },
    metadata: {
      genres: ["Biographical", "Sport", "Drama"],
      languages: ["English"],
      runtime: "2:03:00"
    },
    reviews: [
      {
        publication: "Variety",
        testimonial: "Subtler And More Moving",
        stars: 4.5
      },
      {
        publication: "Austin Chronicle",
        testimonial: "A Surprisingly Gentle Giant",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "SILVER LION",
        winner: "VENICE FILM FESTIVAL"
      },
      {
        category: "MAVERICK DIRECTOR",
        winner: "SAVANNAH FILM FESTIVAL"
      },
      {
        category: "CREATIVE IMPACT IN ACTING",
        winner: "PALM SPRINGS FILM FESTIVAL"
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/the-smashing-machine/disc.webp",
        alt: "The Smashing Machine disc artwork"
      },
      trailerPoster: {
        src: "/media/films/the-smashing-machine/trailer.webp",
        alt: "The Smashing Machine — trailer still"
      },
      vector: {
        src: "/media/films/the-smashing-machine/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I've never lost a fight",
      youtubeId: "aRpnP3LZ99g"
    },
    links: {
      streaming: "https://tv.apple.com/movie/the-smashing-machine/umc.cmc.71wzerdj91fo8ep11rcbu3tei",
      purchase: "https://shop.a24films.com/products/smashing-machine-blu-ray"
    }
  },
  {
    id: "the-brutalist",
    slug: "the-brutalist",
    title: "The Brutalist",
    category: "Film",
    releaseYear: "2024",
    synopsis: "Escaping post-war Europe, visionary architect László Tóth arrives in America to rebuild his life, his work, and his marriage to his wife Erzsébet after being forced apart during wartime by shifting borders and regimes.",
    metaDescription: "Adrien Brody is László Tóth, an architect rebuilding his life in postwar America. The Brutalist (2024), Brady Corbet's Oscar-winning epic — trailer, cast, awards.",
    credits: {
      directors: ["Brady Corbet"],
      writers: ["Brady Corbet", "Mona Fastvold"],
      cast: ["Adrien Brody", "Felicity Jones", "Guy Pearce", "Joe Alwyn", "Raffey Cassidy", "Stacy Martin", "Emma Laird", "Isaach De Bankolé", "Alessandro Nivola"]
    },
    metadata: {
      genres: ["Drama", "Epic", "Period"],
      languages: ["English"],
      runtime: "3:35:00"
    },
    reviews: [
      {
        publication: "The Guardian",
        testimonial: "Thrilling Directness And Storytelling Force",
        stars: 5
      },
      {
        publication: "Rolling Stone",
        testimonial: "Storytelling Chops, Nerve And Verve",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST ACTOR · SCORE · CINEMATOGRAPHY",
        winner: "ACADEMY AWARDS"
      },
      {
        category: "BEST DIRECTOR · ACTOR · CINEMATOGRAPHY",
        winner: "BAFTA AWARDS"
      },
      {
        category: "BEST DRAMA · DIRECTOR · ACTOR",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "BEST ACTOR",
        winner: "CRITICS CHOICE AWARDS"
      },
      {
        category: "SILVER LION",
        winner: "VENICE FILM FESTIVAL"
      },
      {
        category: "BEST FILM · BEST ACTOR",
        winner: "NEW YORK FILM CRITICS CIRCLE"
      },
      {
        category: "+51 more",
        winner: ""
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/the-brutalist/disc.webp",
        alt: "The Brutalist disc artwork"
      },
      trailerPoster: {
        src: "/media/films/the-brutalist/trailer.webp",
        alt: "The Brutalist — trailer still"
      },
      vector: {
        src: "/media/films/the-brutalist/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "They do not want us here",
      youtubeId: "GdRXPAHIEW4"
    },
    links: {
      streaming: "https://tv.apple.com/movie/the-brutalist/umc.cmc.2n2y70pww3ds8rcdeeu2h6u82",
      purchase: "https://shop.a24films.com/products/the-brutalist-blu-ray"
    }
  },
  {
    id: "the-zone-of-interest",
    slug: "the-zone-of-interest",
    title: "The Zone of Interest",
    category: "Film",
    releaseYear: "2023",
    synopsis: "The commandant of Auschwitz, Rudolf Höss, and his wife Hedwig, strive to build a dream life for their family in a house and garden next to the camp.",
    metaDescription: "The Höss family builds a dream life in the garden beside Auschwitz. Jonathan Glazer's The Zone of Interest (2023), Oscar winner — trailer, cast, awards, reviews.",
    credits: {
      directors: ["Jonathan Glazer"],
      writers: ["Jonathan Glazer"],
      cast: ["Sandra Hüller", "Christian Friedel"]
    },
    metadata: {
      genres: ["Drama", "Historical"],
      languages: ["German", "Polish", "Yiddish"],
      runtime: "1:45:00"
    },
    reviews: [
      {
        publication: "Variety",
        testimonial: "Chilling And Profound",
        stars: 5
      },
      {
        publication: "Time",
        testimonial: "Devastating In The Quietest Way",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST INTERNATIONAL FILM · SOUND",
        winner: "ACADEMY AWARDS"
      },
      {
        category: "FILM NOT IN ENGLISH · BRITISH FILM",
        winner: "BAFTA AWARDS"
      },
      {
        category: "GRAND PRIX · FIPRESCI PRIZE",
        winner: "CANNES FILM FESTIVAL"
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/the-zone-of-interest/disc.webp",
        alt: "The Zone of Interest disc artwork"
      },
      trailerPoster: {
        src: "/media/films/the-zone-of-interest/trailer.webp",
        alt: "The Zone of Interest — trailer still"
      },
      vector: {
        src: "/media/films/the-zone-of-interest/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "This is our living space",
      youtubeId: "r-vfg3KkV54"
    },
    links: {
      streaming: "https://tv.apple.com/movie/the-zone-of-interest/umc.cmc.7kkyptyet8f8uon4ijegjj1di",
      purchase: "https://shop.a24films.com/products/the-zone-of-interest-blu-ray"
    }
  },
  {
    id: "everything-everywhere-all-at-once",
    slug: "everything-everywhere-all-at-once",
    title: "Everything Everywhere All at Once",
    category: "Film",
    releaseYear: "2022",
    synopsis: "A hilarious and big-hearted sci-fi action adventure about an exhausted Chinese American woman who can't seem to finish her taxes.",
    metaDescription: "An exhausted laundromat owner must save the multiverse mid tax audit. Everything Everywhere All at Once (2022), Best Picture winner — trailer, cast, awards.",
    credits: {
      directors: ["Daniel Kwan", "Daniel Scheinert"],
      writers: ["Daniel Kwan", "Daniel Scheinert"],
      cast: ["Michelle Yeoh", "Stephanie Hsu", "Ke Huy Quan", "Jenny Slate", "Harry Shum Jr.", "James Hong", "Jamie Lee Curtis"]
    },
    metadata: {
      genres: ["Comedy", "Drama", "Science Fiction"],
      languages: ["English", "Mandarin", "Cantonese"],
      runtime: "2:19:00"
    },
    reviews: [
      {
        publication: "The New York Times",
        testimonial: "Galaxy-Brain Head Trip",
        stars: 5
      },
      {
        publication: "IndieWire",
        testimonial: "An Orgiastic Work Of Slaphappy Genius",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST PICTURE · DIRECTOR · ACTRESS",
        winner: "ACADEMY AWARDS"
      },
      {
        category: "BEST EDITING",
        winner: "BAFTA AWARDS"
      },
      {
        category: "BEST ACTRESS · SUPPORTING ACTOR",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "BEST CAST · ACTRESS · SUPPORTING ACTOR",
        winner: "SCREEN ACTORS GUILD AWARDS"
      },
      {
        category: "BEST PICTURE · DIRECTOR · SCREENPLAY",
        winner: "CRITICS CHOICE AWARDS"
      },
      {
        category: "BEST FEATURE · DIRECTOR · LEAD PERFORMANCE",
        winner: "INDEPENDENT SPIRIT AWARDS"
      },
      {
        category: "+328 more",
        winner: ""
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/everything-everywhere-all-at-once/disc.webp",
        alt: "Everything Everywhere All at Once disc artwork"
      },
      trailerPoster: {
        src: "/media/films/everything-everywhere-all-at-once/trailer.webp",
        alt: "Everything Everywhere All at Once — trailer still"
      },
      vector: {
        src: "/media/films/everything-everywhere-all-at-once/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Please, be kind",
      youtubeId: "wxN1T1uxQ2g"
    },
    links: {
      streaming: "https://tv.apple.com/movie/everything-everywhere-all-at-once/umc.cmc.5cxq4yswbsp3apykshwrcb890",
      purchase: "https://shop.a24films.com/products/everything-everywhere-all-at-once-collectors-edition"
    }
  },
  {
    id: "uncut-gems",
    slug: "uncut-gems",
    title: "Uncut Gems",
    category: "Film",
    releaseYear: "2019",
    synopsis: "An electrifying crime thriller about Howard Ratner, a charismatic New York City jeweler always on the lookout for the next big score, who must balance business, family and encroaching adversaries in his relentless pursuit of the ultimate win.",
    metaDescription: "Adam Sandler is Howard Ratner, a New York jeweler betting everything on one last score. The Safdies' Uncut Gems (2019) — trailer, cast, awards and reviews.",
    credits: {
      directors: ["Josh Safdie", "Benny Safdie"],
      writers: ["Ronald Bronstein", "Josh Safdie", "Benny Safdie"],
      cast: ["Adam Sandler", "Lakeith Stanfield", "Julia Fox", "Kevin Garnett", "Idina Menzel", "Eric Bogosian", "Judd Hirsch"]
    },
    metadata: {
      genres: ["Crime", "Thriller"],
      languages: ["English"],
      runtime: "2:15:00"
    },
    reviews: [
      {
        publication: "Variety",
        testimonial: "Locked Inside The Pinwheeling Brain",
        stars: 5
      },
      {
        publication: "RogerEbert.com",
        testimonial: "Delusion Feeds Addiction",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST DIRECTOR",
        winner: "NEW YORK FILM CRITICS CIRCLE"
      },
      {
        category: "BEST DIRECTOR · MALE LEAD · EDITING",
        winner: "INDEPENDENT SPIRIT AWARDS"
      },
      {
        category: "BEST ACTOR · SCREENPLAY",
        winner: "NATIONAL BOARD OF REVIEW"
      },
      {
        category: "BEST SCREENPLAY · SCORE",
        winner: "FLORIDA FILM CRITICS CIRCLE"
      },
      {
        category: "BEST DIRECTOR · EDITING",
        winner: "SAN DIEGO FILM CRITICS SOCIETY"
      },
      {
        category: "BEST EDITING · SCORE",
        winner: "SEATTLE FILM CRITICS SOCIETY"
      },
      {
        category: "+2 more",
        winner: ""
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/uncut-gems/disc.webp",
        alt: "Uncut Gems disc artwork"
      },
      trailerPoster: {
        src: "/media/films/uncut-gems/trailer.webp",
        alt: "Uncut Gems — trailer still"
      },
      vector: {
        src: "/media/films/uncut-gems/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "This is how I win",
      youtubeId: "vTfJp2Ts9X8"
    },
    links: {
      streaming: "https://tv.apple.com/movie/uncut-gems/umc.cmc.6gvajoorjuatgnry10hca2rm2",
      purchase: "https://www.criterion.com/films/31917-uncut-gems"
    }
  },
  {
    id: "hereditary",
    slug: "hereditary",
    title: "Hereditary",
    category: "Film",
    releaseYear: "2018",
    synopsis: "When Ellen, the matriarch of the Graham family, passes away, her daughter's family begins to unravel cryptic and increasingly terrifying secrets about their ancestry.",
    metaDescription: "After the family matriarch dies, the Grahams inherit something far worse than grief. Ari Aster's Hereditary (2018) — trailer, cast, awards and reviews on A24.",
    credits: {
      directors: ["Ari Aster"],
      writers: ["Ari Aster"],
      cast: ["Toni Collette", "Alex Wolff", "Milly Shapiro", "Ann Dowd", "Gabriel Byrne"]
    },
    metadata: {
      genres: ["Supernatural Horror", "Psychological Horror"],
      languages: ["English"],
      runtime: "2:07:00"
    },
    reviews: [
      {
        publication: "The Guardian",
        testimonial: "A Brilliant Machine For Scaring Us",
        stars: 5
      },
      {
        publication: "RogerEbert.com",
        testimonial: "Creepy Beyond Belief",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST ACTRESS",
        winner: "GOTHAM AWARDS"
      },
      {
        category: "BEST ACTRESS · PROMISING FILMMAKER",
        winner: "CHICAGO FILM CRITICS ASSOCIATION"
      },
      {
        category: "BEST ACTRESS",
        winner: "DETROIT FILM CRITICS SOCIETY"
      },
      {
        category: "BEST ACTRESS",
        winner: "ST. LOUIS FILM CRITICS"
      },
      {
        category: "BEST WIDE RELEASE · DIRECTOR · ACTRESS",
        winner: "FANGORIA CHAINSAW AWARDS"
      },
      {
        category: "SUPPORTING ACTOR · SCREENPLAY · BEST KILL",
        winner: "FANGORIA CHAINSAW AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/hereditary/disc.webp",
        alt: "Hereditary disc artwork"
      },
      trailerPoster: {
        src: "/media/films/hereditary/trailer.webp",
        alt: "Hereditary — trailer still"
      },
      vector: {
        src: "/media/films/hereditary/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I am your mother!",
      youtubeId: "V6wWKNij_1M"
    },
    links: {
      streaming: "https://tv.apple.com/movie/hereditary/umc.cmc.1p8skf72cqba9t91v2rqjbeyv",
      purchase: "https://www.amazon.com/Hereditary-Gabriel-Byrne/dp/B07FLG9Z7N"
    }
  },
  {
    id: "lady-bird",
    slug: "lady-bird",
    title: "Lady Bird",
    category: "Film",
    releaseYear: "2017",
    synopsis: "Set in Sacramento in 2002, Christine \"Lady Bird\" McPherson fights against but is exactly like her wildly loving, deeply opinionated and strong-willed mother, in an affecting look at the relationships that shape us and the unmatched beauty of a place called home.",
    metaDescription: "Sacramento, 2002: Christine 'Lady Bird' McPherson and the mother she can't stop fighting. Greta Gerwig's Lady Bird (2017) — trailer, cast, awards and reviews.",
    credits: {
      directors: ["Greta Gerwig"],
      writers: ["Greta Gerwig"],
      cast: ["Saoirse Ronan", "Laurie Metcalf", "Tracy Letts", "Lucas Hedges", "Timothée Chalamet", "Beanie Feldstein", "Stephen McKinley Henderson", "Lois Smith"]
    },
    metadata: {
      genres: ["Coming-Of-Age", "Comedy", "Drama"],
      languages: ["English"],
      runtime: "1:34:00"
    },
    reviews: [
      {
        publication: "The New York Times",
        testimonial: "Never Quite Like This",
        stars: 5
      },
      {
        publication: "Los Angeles Times",
        testimonial: "As Warm As It Is Smart",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST COMEDY · BEST ACTRESS",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "BEST FILM",
        winner: "NEW YORK FILM CRITICS CIRCLE"
      },
      {
        category: "BEST FILM · DIRECTOR · SUPPORTING ACTRESS",
        winner: "NATIONAL SOCIETY OF FILM CRITICS"
      },
      {
        category: "BEST SCREENPLAY",
        winner: "INDEPENDENT SPIRIT AWARDS"
      },
      {
        category: "BEST DIRECTOR · SUPPORTING ACTRESS",
        winner: "NATIONAL BOARD OF REVIEW"
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/lady-bird/disc.webp",
        alt: "Lady Bird disc artwork"
      },
      trailerPoster: {
        src: "/media/films/lady-bird/trailer.webp",
        alt: "Lady Bird — trailer still"
      },
      vector: {
        src: "/media/films/lady-bird/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "But do you like me?",
      youtubeId: "cNi_HC839Wo"
    },
    links: {
      streaming: "https://tv.apple.com/movie/lady-bird/umc.cmc.f3kclpn70i0yz3sh6yw52lmw",
      purchase: "https://www.amazon.com/Lady-Bird-Blu-ray-Saoirse-Ronan/dp/B0788XVVWG"
    }
  },
  {
    id: "ex-machina",
    slug: "ex-machina",
    title: "Ex Machina",
    category: "Film",
    releaseYear: "2015",
    synopsis: "A young programmer wins a competition to spend a week at the private mountain estate of his company's brilliant, reclusive CEO, where he is charged with evaluating the consciousness of Ava, an artificial intelligence more sophisticated and more deceptive than either man imagined.",
    metaDescription: "A programmer is invited to test Ava, an AI more human — and more dangerous — than anyone expected. Alex Garland's Ex Machina (2015) — trailer, cast, awards.",
    credits: {
      directors: ["Alex Garland"],
      writers: ["Alex Garland"],
      cast: ["Oscar Isaac", "Domhnall Gleeson", "Alicia Vikander"]
    },
    metadata: {
      genres: ["Science Fiction", "Thriller"],
      languages: ["English"],
      runtime: "1:48:00"
    },
    reviews: [
      {
        publication: "RogerEbert.com",
        testimonial: "A Rare And Welcome Exception",
        stars: 5
      },
      {
        publication: "Los Angeles Times",
        testimonial: "Shrewdly Imagined And Persuasively Made",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST VISUAL EFFECTS",
        winner: "ACADEMY AWARDS"
      },
      {
        category: "BEST SCI-FI/HORROR MOVIE",
        winner: "CRITICS CHOICE AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/films/ex-machina/disc.webp",
        alt: "Ex Machina disc artwork"
      },
      trailerPoster: {
        src: "/media/films/ex-machina/trailer.webp",
        alt: "Ex Machina — trailer still"
      },
      vector: {
        src: "/media/films/ex-machina/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Creating something that hates you",
      youtubeId: "s-HiQ9K2uf4"
    },
    links: {
      streaming: "https://tv.apple.com/movie/ex-machina/umc.cmc.3px5tjkllmjkrluv2ui9m6hbw",
      purchase: "https://www.amazon.com/Machina-DVD-Digital-Oscar-Isaac/dp/B00XI059W8"
    }
  },
  {
    id: "hazbin-hotel",
    slug: "hazbin-hotel",
    title: "Hazbin Hotel",
    category: "Television",
    releaseYear: "2024–",
    synopsis: "Charlie, the princess of Hell, pursues her seemingly impossible goal of rehabilitating demons, opening a hotel in the hope that its patrons can prove their souls are redeemable.",
    metaDescription: "Charlie, princess of Hell, opens a hotel to rehabilitate demons — in song. Hazbin Hotel (2024–), A24's animated musical comedy — trailer, cast and reviews.",
    credits: {
      directors: ["Vivienne Medrano"],
      writers: ["Vivienne Medrano"],
      cast: ["Erika Henningsen", "Stephanie Beatriz", "Blake Roman"]
    },
    metadata: {
      genres: ["Musical", "Black Comedy", "Adult Animation"],
      languages: ["English"],
      episodes: "16"
    },
    reviews: [
      {
        publication: "Collider",
        testimonial: "Outperformed Every Expectation I Had",
        stars: 4.5
      },
      {
        publication: "IGN",
        testimonial: "Lovably Layered Characters",
        stars: 4
      }
    ],
    awards: [
      {
        category: "BEST ANIMATED SERIES · VOICE-OVER",
        winner: "ASTRA TV AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/hazbin-hotel/disc.webp",
        alt: "Hazbin Hotel disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/hazbin-hotel/trailer.webp",
        alt: "Hazbin Hotel — trailer still"
      },
      vector: {
        src: "/media/tv/hazbin-hotel/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I was an Overlord once",
      youtubeId: "ngS7iQ7ehn0"
    },
    links: {
      streaming: "https://www.primevideo.com/detail/0HZWTBZYQQXYW48YBANMDM2MZE"
    }
  },
  {
    id: "the-sympathizer",
    slug: "the-sympathizer",
    title: "The Sympathizer",
    category: "Television",
    releaseYear: "2024",
    synopsis: "Based on Viet Thanh Nguyen's Pulitzer Prize-winning novel, an espionage thriller and cross-culture satire about a half-French, half-Vietnamese communist spy during the final days of the Vietnam War and his new life as a refugee in Los Angeles, where he learns his spying days aren't over.",
    metaDescription: "A half-French, half-Vietnamese spy's war doesn't end when Saigon falls. The Sympathizer (2024), Park Chan-wook's series with A24 and HBO — trailer, cast, awards.",
    credits: {
      directors: ["Park Chan-wook"],
      writers: ["Park Chan-wook", "Don McKellar"],
      cast: ["Hoa Xuande", "Fred Nguyen Khan", "Toan Le", "Vy Le", "Alan Trong", "Ky Duyen", "Sandra Oh", "Robert Downey Jr."]
    },
    metadata: {
      genres: ["Black Comedy", "Historical Drama", "Spy Thriller"],
      languages: ["English", "Vietnamese"],
      episodes: "7"
    },
    reviews: [
      {
        publication: "Time",
        testimonial: "Vibrant, Faithful Yet Often Audacious",
        stars: 5
      },
      {
        publication: "Collider",
        testimonial: "A Future Television Classic",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "BEST SUPPORTING ACTOR",
        winner: "SATELLITE AWARDS"
      },
      {
        category: "GOLDEN BIRD PRIZE",
        winner: "SEOUL DRAMA AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/the-sympathizer/disc.webp",
        alt: "The Sympathizer disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/the-sympathizer/trailer.webp",
        alt: "The Sympathizer — trailer still"
      },
      vector: {
        src: "/media/tv/the-sympathizer/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Feeling is believing",
      youtubeId: "47dRkhiERpE"
    },
    links: {
      streaming: "https://www.primevideo.com/detail/0MOJS45VB25VAVG2TMJ5PQIDVE"
    }
  },
  {
    id: "sunny",
    slug: "sunny",
    title: "Sunny",
    category: "Television",
    releaseYear: "2024",
    synopsis: "The life of an American woman living in Kyoto, Japan, is upended when her husband and son disappear in a mysterious plane crash. As consolation, she's given Sunny, one of a new class of domestic robots made by her husband's electronics company.",
    metaDescription: "In Kyoto, a grieving American woman is handed a domestic robot named Sunny, and answers she never asked for. Sunny (2024), an A24 series — trailer, cast, reviews.",
    credits: {
      directors: ["Katie Robbins", "Lucy Tcherniak"],
      writers: ["Katie Robbins"],
      cast: ["Rashida Jones", "Hidetoshi Nishijima", "Joanna Sotomura", "Judy Ongg", "Jun Kunimura"]
    },
    metadata: {
      genres: ["Black Comedy", "Mystery Thriller", "Science Fiction"],
      languages: ["English", "Japanese"],
      episodes: "10"
    },
    reviews: [
      {
        publication: "The Observer",
        testimonial: "Original And Tonally Arresting",
        stars: 5
      },
      {
        publication: "RogerEbert.com",
        testimonial: "Not Only An Engaging Thriller",
        stars: 4.5
      }
    ],
    awards: [],
    artwork: {
      disc: {
        src: "/media/tv/sunny/disc.webp",
        alt: "Sunny disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/sunny/trailer.webp",
        alt: "Sunny — trailer still"
      },
      vector: {
        src: "/media/tv/sunny/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I don't want a robot",
      youtubeId: "zYYixvqjiuE"
    },
    links: {
      streaming: "https://tv.apple.com/show/sunny/umc.cmc.7c5t9dde8dxoaxwyl5rkuw38p"
    }
  },
  {
    id: "beef",
    slug: "beef",
    title: "Beef",
    category: "Television",
    releaseYear: "2023–",
    synopsis: "A road rage incident between two strangers — Danny Cho, a failing contractor with a chip on his shoulder, and Amy Lau, a self-made entrepreneur with a picturesque life — escalates into a feud that unravels their lives and relationships.",
    metaDescription: "A road-rage standoff between two strangers curdles into an all-consuming feud. Beef (2023–), Lee Sung Jin's Emmy-winning A24 series — trailer, cast, awards.",
    credits: {
      directors: ["Lee Sung Jin"],
      writers: ["Lee Sung Jin"],
      cast: ["Steven Yeun", "Ali Wong", "Joseph Lee", "Young Mazino", "Patti Yasutake"]
    },
    metadata: {
      genres: ["Black Comedy", "Comedy Drama", "Psychological Thriller"],
      languages: ["English", "Korean"],
      episodes: "18"
    },
    reviews: [
      {
        publication: "The Hollywood Reporter",
        testimonial: "Their Energy Crackles",
        stars: 5
      },
      {
        publication: "Time",
        testimonial: "A Smart, Sophisticated Comedy",
        stars: 5
      }
    ],
    awards: [
      {
        category: "BEST LIMITED SERIES · ACTOR · ACTRESS",
        winner: "PRIMETIME EMMY AWARDS"
      },
      {
        category: "BEST LIMITED SERIES · ACTOR · ACTRESS",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "BEST ACTOR · BEST ACTRESS",
        winner: "SCREEN ACTORS GUILD AWARDS"
      },
      {
        category: "BEST LIMITED SERIES · ACTOR · ACTRESS",
        winner: "CRITICS CHOICE AWARDS"
      },
      {
        category: "BEST NEW SERIES · LEAD PERFORMANCE",
        winner: "INDEPENDENT SPIRIT AWARDS"
      },
      {
        category: "BREAKTHROUGH SERIES · PERFORMANCE",
        winner: "GOTHAM AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/beef/disc.webp",
        alt: "Beef disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/beef/trailer.webp",
        alt: "Beef — trailer still"
      },
      vector: {
        src: "/media/tv/beef/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I'm so sick of smiling",
      youtubeId: "ZtQoofDhJOM"
    },
    links: {
      streaming: "https://www.netflix.com/title/81447461"
    }
  },
  {
    id: "the-curse",
    slug: "the-curse",
    title: "The Curse",
    category: "Television",
    releaseYear: "2023–2024",
    synopsis: "Whitney and Asher Siegel, a newlywed couple, struggle to bring their vision for eco-conscious housing to the small community of Española, New Mexico — until an eccentrically flawed reality TV producer sees opportunity in their story.",
    metaDescription: "Newlyweds shoot an eco-housing reality show in Española, New Mexico, and something follows them home. The Curse (2023) with Nathan Fielder and Emma Stone — trailer.",
    credits: {
      directors: ["Nathan Fielder", "Benny Safdie"],
      writers: ["Nathan Fielder", "Benny Safdie", "Carrie Kemper"],
      cast: ["Emma Stone", "Nathan Fielder", "Benny Safdie"]
    },
    metadata: {
      genres: ["Black Comedy", "Psychological Thriller", "Satire"],
      languages: ["English"],
      episodes: "10"
    },
    reviews: [
      {
        publication: "Consequence",
        testimonial: "Loaded, Unsettling, And Magnificent",
        stars: 5
      },
      {
        publication: "Time",
        testimonial: "Strange, Riveting, And Often Hilarious",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "BEST ACTRESS · COMEDY SERIES",
        winner: "SATELLITE AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/the-curse/disc.webp",
        alt: "The Curse disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/the-curse/trailer.webp",
        alt: "The Curse — trailer still"
      },
      vector: {
        src: "/media/tv/the-curse/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I curse you",
      youtubeId: "SIusr9mBO2g"
    },
    links: {
      streaming: "https://www.skyshowtime.com/nl/stream/tv/the-curse/0c43b559-944f-3787-89b6-f13f220da68b/seasons/1"
    }
  },
  {
    id: "such-brave-girls",
    slug: "such-brave-girls",
    title: "Such Brave Girls",
    category: "Television",
    releaseYear: "2023–",
    synopsis: "Josie, her sister Billie and their mother Deb risk everything they have for a single scrap of love and adoration, still desperately trying to escape the reality of their cramped, crumbling, debt-ridden home.",
    metaDescription: "Josie, Billie and their mother Deb will do anything for a scrap of love. Anything. Such Brave Girls (2023–), BAFTA-winning A24 comedy — trailer, cast, awards.",
    credits: {
      directors: ["Kat Sadler"],
      writers: ["Kat Sadler"],
      cast: ["Kat Sadler", "Lizzie Davidson", "Louise Brealey"]
    },
    metadata: {
      genres: ["Sitcom", "Comedy"],
      languages: ["English"],
      episodes: "12"
    },
    reviews: [
      {
        publication: "The Guardian",
        testimonial: "A Total Knockout",
        stars: 5
      },
      {
        publication: "The Hollywood Reporter",
        testimonial: "Lethally Droll And Riotously Depressing",
        stars: 4
      }
    ],
    awards: [
      {
        category: "BEST SCRIPTED COMEDY",
        winner: "BAFTA TV AWARDS"
      },
      {
        category: "WRITER – COMEDY",
        winner: "ROYAL TELEVISION SOCIETY"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/such-brave-girls/disc.webp",
        alt: "Such Brave Girls disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/such-brave-girls/trailer.webp",
        alt: "Such Brave Girls — trailer still"
      },
      vector: {
        src: "/media/tv/such-brave-girls/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Trauma's all we've got",
      youtubeId: "eoy_V7lH4m0"
    },
    links: {
      streaming: "https://www.disneyplus.com/browse/entity-bd74b544-7840-4066-aef0-1385ceb8d6a5"
    }
  },
  {
    id: "irma-vep",
    slug: "irma-vep",
    title: "Irma Vep",
    category: "Television",
    releaseYear: "2022",
    synopsis: "Mira, an American movie star disillusioned by her career and a recent breakup, comes to France to star as Irma Vep in a remake of the silent film classic Les Vampires. As she struggles, the distinctions between herself and the character she plays begin to blur and merge.",
    metaDescription: "A disillusioned American star arrives in Paris to play Irma Vep, and the role starts playing her. Olivier Assayas' Irma Vep (2022), Alicia Vikander — trailer, cast.",
    credits: {
      directors: ["Olivier Assayas"],
      writers: ["Olivier Assayas"],
      cast: ["Alicia Vikander", "Adria Arjona", "Carrie Brownstein", "Jerrod Carmichael"]
    },
    metadata: {
      genres: ["Comedy", "Drama"],
      languages: ["English", "French"],
      episodes: "8"
    },
    reviews: [
      {
        publication: "The A.V. Club",
        testimonial: "Wistful But Believable Dialogue",
        stars: 5
      },
      {
        publication: "The Atlantic",
        testimonial: "A Pleasurable Lightness",
        stars: 4.5
      }
    ],
    awards: [],
    artwork: {
      disc: {
        src: "/media/tv/irma-vep/disc.webp",
        alt: "Irma Vep disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/irma-vep/trailer.webp",
        alt: "Irma Vep — trailer still"
      },
      vector: {
        src: "/media/tv/irma-vep/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "There is no plan",
      youtubeId: "KCPgRPEE4GY"
    },
    links: {
      streaming: "https://www.primevideo.com/detail/0KNJ5SWCK66XJVZVYHV5YH7YBD"
    }
  },
  {
    id: "mo",
    slug: "mo",
    title: "Mo",
    category: "Television",
    releaseYear: "2022–2025",
    synopsis: "Mohammed \"Mo\" Najjar, a Palestinian refugee living in Houston, Texas, seeks asylum and US citizenship while supporting his family and straddling the cultures, languages and religions of his adopted home.",
    metaDescription: "Palestinian refugee Mo Najjar chases asylum, family and a living in Houston, Texas. Mo (2022–2025), Mo Amer's Peabody-winning A24 comedy — trailer, cast, awards.",
    credits: {
      directors: ["Mohammed Amer", "Ramy Youssef"],
      writers: ["Mohammed Amer", "Ramy Youssef"],
      cast: ["Mohammed Amer", "Teresa Ruiz", "Omar Elba"]
    },
    metadata: {
      genres: ["Comedy Drama"],
      languages: ["English", "Arabic", "Spanish"],
      episodes: "16"
    },
    reviews: [
      {
        publication: "The A.V. Club",
        testimonial: "Masterful Comic Relief",
        stars: 5
      },
      {
        publication: "Time",
        testimonial: "Self-Deprecating Humor And Slice-Of-Life Scope",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "ENTERTAINMENT",
        winner: "PEABODY AWARDS"
      },
      {
        category: "BREAKTHROUGH SERIES",
        winner: "GOTHAM AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/mo/disc.webp",
        alt: "Mo disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/mo/trailer.webp",
        alt: "Mo — trailer still"
      },
      vector: {
        src: "/media/tv/mo/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "We carry on!",
      youtubeId: "dtohea4CFbE"
    },
    links: {
      streaming: "https://www.netflix.com/title/81134264"
    }
  },
  {
    id: "dreaming-whilst-black",
    slug: "dreaming-whilst-black",
    title: "Dreaming Whilst Black",
    category: "Television",
    releaseYear: "2023–",
    synopsis: "Kwabena, a Black Londoner stuck in a recruitment job, tries to break into filmmaking with his producer friend Amy while navigating the gig economy, workplace discrimination and a budding relationship.",
    metaDescription: "Kwabena wants to make films; the recruitment job, the gig economy and London have other plans. Dreaming Whilst Black (2023–), BAFTA-winning A24 comedy — trailer.",
    credits: {
      directors: ["Adjani Salmon", "Maximilian Evans", "Natasha Jatania", "Laura Seixas"],
      writers: ["Adjani Salmon", "Ali Hughes"],
      cast: ["Adjani Salmon", "Dani Moseley", "Rachel Adedeji", "Babirye Bukilwa"]
    },
    metadata: {
      genres: ["Comedy"],
      languages: ["English"],
      episodes: "12"
    },
    reviews: [
      {
        publication: "The Guardian",
        testimonial: "Quietly Rips Up The Formula",
        stars: 5
      },
      {
        publication: "RogerEbert.com",
        testimonial: "Hilarious And Authentic Portrayal",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "EMERGING TALENT",
        winner: "BAFTA CRAFT AWARDS"
      },
      {
        category: "BREAKTHROUGH AWARD",
        winner: "ROYAL TELEVISION SOCIETY"
      },
      {
        category: "INTERNATIONAL PROGRAMME",
        winner: "BROADCAST AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/dreaming-whilst-black/disc.webp",
        alt: "Dreaming Whilst Black disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/dreaming-whilst-black/trailer.webp",
        alt: "Dreaming Whilst Black — trailer still"
      },
      vector: {
        src: "/media/tv/dreaming-whilst-black/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I've been Googling Black Oscar films",
      youtubeId: "kClYnLkRR1Q"
    },
    links: {
      streaming: "https://www.disneyplus.com/browse/entity-f38c9076-15e0-4445-a3bb-6a6fde7a0c0c"
    }
  },
  {
    id: "euphoria",
    slug: "euphoria",
    title: "Euphoria",
    category: "Television",
    releaseYear: "2019–2026",
    synopsis: "Euphoria follows a group of high school students as they navigate love and friendships in a world of drugs, sex, trauma, and social media.",
    metaDescription: "Rue and her classmates navigate love, drugs, trauma and the internet in Sam Levinson's Euphoria (2019–), Emmy-winning HBO series with A24 — trailer, cast, awards.",
    credits: {
      directors: ["Sam Levinson"],
      writers: ["Sam Levinson"],
      cast: ["Zendaya", "Hunter Schafer", "Jacob Elordi", "Sydney Sweeney", "Alexa Demie", "Maude Apatow"]
    },
    metadata: {
      genres: ["Teen Drama", "Psychological Drama"],
      languages: ["English"],
      episodes: "26"
    },
    reviews: [
      {
        publication: "The Hollywood Reporter",
        testimonial: "An Absolute Revelation Here",
        stars: 5
      },
      {
        publication: "Consequence",
        testimonial: "A Remarkable Zendaya Anchors Euphoria",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "OUTSTANDING LEAD ACTRESS",
        winner: "PRIMETIME EMMY AWARDS"
      },
      {
        category: "OUTSTANDING GUEST ACTOR",
        winner: "PRIMETIME EMMY AWARDS"
      },
      {
        category: "ORIGINAL MUSIC AND LYRICS",
        winner: "CREATIVE ARTS EMMY AWARDS"
      },
      {
        category: "CINEMATOGRAPHY · PICTURE EDITING",
        winner: "CREATIVE ARTS EMMY AWARDS"
      },
      {
        category: "MAKEUP · CHOREOGRAPHY",
        winner: "CREATIVE ARTS EMMY AWARDS"
      },
      {
        category: "+1 more",
        winner: ""
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/euphoria/disc.webp",
        alt: "Euphoria disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/euphoria/trailer.webp",
        alt: "Euphoria — trailer still"
      },
      vector: {
        src: "/media/tv/euphoria/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "I have never, ever been happier!",
      youtubeId: "uMu5_tDRxmU"
    },
    links: {
      streaming: "https://www.hbo.com/euphoria"
    }
  },
  {
    id: "ramy",
    slug: "ramy",
    title: "Ramy",
    category: "Television",
    releaseYear: "2019–2022",
    synopsis: "First-generation Egyptian-American Ramy Hassan and his family navigate spirituality in their politically divided New Jersey neighborhood, caught between a religious community that believes life is a moral test and a millennial generation that doubts an afterlife exists.",
    metaDescription: "Ramy Hassan, first-generation Egyptian-American, tries to be good in a New Jersey that makes it hard. Ramy (2019–2022), Golden Globe-winning A24 comedy — trailer.",
    credits: {
      directors: ["Ramy Youssef"],
      writers: ["Ramy Youssef"],
      cast: ["Ramy Youssef", "Amr Waked", "Mohammed Amer", "Hiam Abbass"]
    },
    metadata: {
      genres: ["Comedy Drama"],
      languages: ["English", "Arabic"],
      episodes: "30"
    },
    reviews: [
      {
        publication: "Entertainment Weekly",
        testimonial: "Ramy Is Essential Viewing",
        stars: 4.5
      },
      {
        publication: "The Hollywood Reporter",
        testimonial: "Depth And Diversity Of Perspectives",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "BEST ACTOR · COMEDY SERIES",
        winner: "GOLDEN GLOBES"
      },
      {
        category: "ENTERTAINMENT",
        winner: "PEABODY AWARDS"
      },
      {
        category: "EPISODIC AUDIENCE AWARD",
        winner: "SXSW FILM FESTIVAL"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/ramy/disc.webp",
        alt: "Ramy disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/ramy/trailer.webp",
        alt: "Ramy — trailer still"
      },
      vector: {
        src: "/media/tv/ramy/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "God knows me",
      youtubeId: "m-_U6WfFz6E"
    },
    links: {
      streaming: "https://www.disneyplus.com/browse/entity-4bcb6c3a-3d9a-4d49-b8e0-57fb7de9c8d6"
    }
  },
  {
    id: "random-acts-of-flyness",
    slug: "random-acts-of-flyness",
    title: "Random Acts of Flyness",
    category: "Television",
    releaseYear: "2018–2022",
    synopsis: "A late-night stream-of-consciousness response to the contemporary American mediascape, built from interconnected vignettes blending verité documentary, musical performance, surrealist melodrama and animation.",
    metaDescription: "Terence Nance's late-night fever dream of the American mediascape: documentary, music, melodrama, animation. Random Acts of Flyness (2018–2022) — trailer, cast.",
    credits: {
      directors: ["Terence Nance"],
      writers: ["Terence Nance"],
      cast: ["Terence Nance", "Jon Hamm", "Whoopi Goldberg", "Lakeith Stanfield"]
    },
    metadata: {
      genres: ["Surrealist", "Anthology"],
      languages: ["English"],
      episodes: "12"
    },
    reviews: [
      {
        publication: "The New Yorker",
        testimonial: "A Work Of Meticulous Composition",
        stars: 5
      },
      {
        publication: "The New York Times",
        testimonial: "Like Almost Nothing You've Seen",
        stars: 4.5
      }
    ],
    awards: [
      {
        category: "ENTERTAINMENT",
        winner: "PEABODY AWARDS"
      }
    ],
    artwork: {
      disc: {
        src: "/media/tv/random-acts-of-flyness/disc.webp",
        alt: "Random Acts of Flyness disc artwork"
      },
      trailerPoster: {
        src: "/media/tv/random-acts-of-flyness/trailer.webp",
        alt: "Random Acts of Flyness — trailer still"
      },
      vector: {
        src: "/media/tv/random-acts-of-flyness/vector.webp",
        alt: ""
      }
    },
    trailer: {
      quote: "Do you suffer from white thoughts?",
      youtubeId: "HAAl3vXHWLs"
    },
    links: {
      streaming: "https://www.primevideo.com/detail/0R297ZRAXX7SVUI0SJP1T0X8H5"
    }
  }
];
