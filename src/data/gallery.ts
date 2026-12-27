export interface GalleryPhotoItem {
  file: string;
  caption: string;
}

export interface HeroSlideItem {
  src: string;
  alt: string;
  tag: string;
  title: string;
  objectPosition?: string;
}

export const GALLERY_ITEMS: GalleryPhotoItem[] = [
  { file: '11.jpg', caption: 'Live Stage Band Showcase — AAKANKSHA Main Stage' },
  { file: '28.jpg', caption: 'Dramatic Group Dance Performance in Stage Lights' },
  { file: '19.jpg', caption: 'Synchronized Lotus Choreography Formation' },
  { file: '09.jpg', caption: 'Classical Solo Dance under Misty Spotlight' },
  { file: '23.jpg', caption: 'Classical Vocal & Harmonium Recital at Swatantrata Bhawan' },
  { file: '10.jpg', caption: 'Solo Western Vocalist on the Main LED Stage' },
  { file: '06.jpg', caption: 'Mythological Theatre & Monoacting Character Showcase' },
  { file: '27.jpg', caption: 'Traditional Indian Music Ensemble in Concert' },
  { file: '08.jpg', caption: 'Folk Group Dance with Glowing Mandala Backdrop' },
  { file: '04.jpg', caption: 'Solo Western Dance under Crimson Stage Beams' },
  { file: '17.jpg', caption: 'Vocal Trio Performance on Main Stage' },
  { file: '40.jpg', caption: 'High-Energy Bollywood Duet Dance Performance' },
  { file: '25.jpg', caption: 'Fine Arts Corridor Exhibition & Student Artworks' },
  { file: '26.jpg', caption: 'Solo Performer Commanding the Packed Auditorium' },
  { file: '38.jpg', caption: 'Backlit Classical Dance Pose before Full House' },
  { file: '39.jpg', caption: 'Expressive Semi-Classical Dance Recital' },
  { file: '36.jpg', caption: 'Odissi Classical Dance Grace on Main Stage' },
  { file: '13.jpg', caption: 'Acoustic & Devotional Evening Soundscape' },
  { file: '03.jpg', caption: 'Instrumental Solo — Bansuri Flute Recital' },
  { file: '20.jpg', caption: 'Solo Vocalist Performing on the Main Stage' },
  { file: '01.jpg', caption: 'Cheering Student Audience in the Auditorium' },
  { file: '15.jpg', caption: 'Folk Group Winners Receiving Trophy on Stage' },
  { file: '16.jpg', caption: 'Felicitation of Competition Winners on Stage' },
  { file: '22.jpg', caption: 'AAKANKSHA Student Organizers & Volunteers Squad' },
  { file: '21.jpg', caption: 'Organizing Committee Coordinators Behind the Scenes' },
  { file: '30.jpg', caption: 'Inaugural Deep Prajwalan Ceremony beside Malaviya ji Bust' },
  { file: '31.jpg', caption: 'Grand Inaugural Panel at Swatantrata Bhawan' },
  { file: '29.jpg', caption: 'Tribute to Mahamana Pandit Madan Mohan Malaviya' },
  { file: '32.jpg', caption: 'Chief Guest Welcome & Felicitation Ceremony' },
  { file: '33.jpg', caption: 'Inaugural Address at the Main Podium' },
  { file: '34.jpg', caption: 'Festival Advisor Addressing the Gathering' },
  { file: '35.jpg', caption: 'Chief Guest Keynote Speech on Stage' },
  { file: '37.jpg', caption: 'Faculty & Dignitaries Watching Live Performances' },
  { file: '05.jpg', caption: 'Literary & Written Rounds at New Lecture Theatre Complex' },
  { file: '07.jpg', caption: 'Participants Engaged in Literary Competitions' },
  { file: '02.jpg', caption: 'Focused Rounds at the Lecture Hall Complex' },
  { file: '24.jpg', caption: 'Campus Fest Stalls, Crafts & Fun Fair Highlights' },
  { file: '12.jpg', caption: 'Spotlight Cutting Across Packed Swatantrata Bhawan' },
  { file: '14.jpg', caption: 'Standing Ovation from the BHU Student Crowd' },
  { file: '18.jpg', caption: 'Full House at the Institute of Science Cultural Night' },
];

const HERO_PICK_FILES = ['11.jpg', '28.jpg', '19.jpg', '09.jpg', '23.jpg', '08.jpg', '38.jpg', '36.jpg', '25.jpg', '14.jpg'];

export const HERO_GALLERY_SLIDES: HeroSlideItem[] = [
  {
    src: '/img/hero-section.webp',
    alt: 'AAKANKSHA cultural festival live stage showcase at Institute of Science, BHU',
    tag: 'Swatantrata Bhawan · Grand Finale',
    title: 'Main Stage Vocal Showcase',
    objectPosition: 'object-[center_15%]',
  },
  ...HERO_PICK_FILES.map((file) => {
    const found = GALLERY_ITEMS.find((item) => item.file === file);
    return {
      src: `/img/gallery/2027/${file}`,
      alt: found?.caption || 'AAKANKSHA BHU Gallery Moment',
      tag: 'AAKANKSHA Photo Archive',
      title: found?.caption || 'Stage Highlights',
      objectPosition: 'object-center',
    };
  }),
];
