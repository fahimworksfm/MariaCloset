/**
 * Editorial "lookbook" entries for the homepage "The Edit" section.
 *
 * Each tile shows a refined accent-gradient plate until a real photo exists at
 * `image`. Drop a file at that path under `public/lookbook/` (or point `image`
 * at an uploaded file) and the tile upgrades to the photo automatically —
 * no code change needed. Recommended: clean editorial / lifestyle shots,
 * portrait, roughly 4:5 (tiles crop to 4:5; keep ~15% headroom above the subject).
 */
export type LookEntry = {
  id: string;
  kicker: string;
  title: string;
  caption: string;
  accent: string;
  /** Path under /public (e.g. "/lookbook/wedding.jpg") or a full uploaded-file URL. */
  image?: string;
  /** Optional short muted clip that plays on hover over this tile. */
  video?: string;
  /** Optional piece this look links to. */
  itemId?: string;
  /** Whose lookbook this tile belongs to; empty = Maria's (the homepage edit). */
  closet?: string;
};

export const lookbook: LookEntry[] = [
  {
    id: "rose-anarkali",
    kicker: "Mehndi & sangeet",
    title: "Rose & Olive",
    caption: "A deep rose anarkali with woven gold motifs, finished with an olive dupatta.",
    accent: "#B23A5A",
    image: "/lookbook/rose-anarkali.jpg",
  },
  {
    id: "teal-gharara",
    kicker: "Reception",
    title: "After Dark",
    caption: "Deep teal and a rose gharara, with a hand-embellished yoke that catches the light.",
    accent: "#2F5A5E",
    image: "/lookbook/teal-gharara.jpg",
  },
  {
    id: "ivory-jacket-set",
    kicker: "Wedding season",
    title: "Ivory Hour",
    caption: "A sheer ivory jacket set, embroidered with pearls and gold palms.",
    accent: "#CDBFA6",
    image: "/lookbook/ivory-jacket-set.jpg",
  },
  {
    id: "gold-yoke-kurta",
    kicker: "Dinners & soirées",
    title: "Gold Thread",
    caption: "A dark kurta with a maroon yoke worked in gold thread.",
    accent: "#7A2232",
    image: "/lookbook/gold-yoke-kurta.jpg",
  },
  {
    id: "printed-skirt",
    kicker: "Everyday luxe",
    title: "Colour Story",
    caption: "A printed lehenga skirt and a crisp red shirt: festive without the fuss.",
    accent: "#2C6FB0",
    image: "/lookbook/printed-skirt.jpg",
  },
];
