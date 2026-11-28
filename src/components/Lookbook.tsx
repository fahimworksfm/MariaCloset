"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { type LookEntry } from "@/data/lookbook";

/** Elegant fallback shown until a real photo exists for this entry. */
function Plate({ entry }: { entry: LookEntry }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-white/[0.03]">
      <span className="px-6 text-center font-display text-3xl tracking-wide text-cream/25 sm:text-4xl">
        {entry.title}
      </span>
    </div>
  );
}

function Tile({
  entry,
  aspect,
  className = "",
  priority = false,
  feature = false,
  label,
}: {
  entry: LookEntry;
  label?: string;
  /** The large first tile, which always shows its full caption. */
  feature?: boolean;
  /** Tile aspect ratio; the feature tile overrides it to fill two rows on desktop. */
  aspect: string;
  className?: string;
  priority?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();
  const [broken, setBroken] = useState(false);

  // Subtle parallax: the image drifts within its overflow-hidden frame.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-6%", "6%"]);

  const showImg = Boolean(entry.image) && !broken;

  function playHover() {
    const v = videoRef.current;
    if (!v || reduce) return;
    v.play().catch(() => {});
  }
  function stopHover() {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    try {
      v.currentTime = 0;
    } catch {
      /* ignore */
    }
  }

  return (
    <motion.div
      ref={ref}
      onMouseEnter={playHover}
      onMouseLeave={stopHover}
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative overflow-hidden ${aspect} ${className}`}
    >
      {showImg ? (
        <motion.div style={{ y }} className="absolute inset-x-0 -top-[10%] h-[120%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={entry.image}
            alt={entry.title}
            loading={priority ? "eager" : "lazy"}
            onError={() => setBroken(true)}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
          />
        </motion.div>
      ) : (
        <Plate entry={entry} />
      )}

      {entry.video && (
        <>
          <video
            ref={videoRef}
            src={entry.video}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
          {/* subtle "has motion" cue, fades once the clip plays */}
          <span className="pointer-events-none absolute right-3 top-3 z-10 grid h-7 w-7 place-items-center rounded-full border border-gold/30 bg-night/50 text-[9px] text-gold/90 backdrop-blur transition-opacity duration-300 group-hover:opacity-0">
            ▶
          </span>
        </>
      )}

      {/* scrim for caption legibility, deep enough for light garments */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night/90 via-night/30 to-transparent to-70%" />

      {label && (
        <span className="pointer-events-none absolute left-3 top-3 z-10 bg-night/70 px-2.5 py-1 text-[11px] font-medium text-cream backdrop-blur sm:left-4 sm:top-4">
          {label}
        </span>
      )}

      <div className={`absolute inset-x-0 bottom-0 ${feature ? "p-5 sm:p-6" : "p-4 sm:p-6"}`}>
        <p className={`eyebrow ${feature ? "" : "hidden sm:block"}`}>{entry.kicker}</p>
        <h3 className={`font-display text-cream ${feature ? "mt-1 text-2xl sm:text-3xl" : "text-xl sm:mt-1 sm:text-3xl"}`}>
          {entry.title}
        </h3>
        {/* Small tiles are too narrow on phones for the caption; the title carries them. */}
        <p className={`mt-1 max-w-sm text-sm text-cream/80 ${feature ? "" : "hidden sm:block"}`}>{entry.caption}</p>
        {entry.itemId && (
          <Link
            href={`/items/${entry.itemId}`}
            className="mt-3 inline-block py-2 text-sm text-brass transition hover:text-zari"
          >
            View the piece →
          </Link>
        )}
      </div>
    </motion.div>
  );
}

/** Editorial "The Edit" lookbook — magazine-spread layout with scroll reveals.
 *  The first tile is the large feature; the rest flow beside and below it, so
 *  any number of tiles (managed in the admin Lookbook editor) composes cleanly. */
export default function Lookbook({
  entries,
  eyebrow = "The Edit",
  title = "Styled for the season",
  subtitle = "A closer look at how each piece wears — from grand entrances to quiet evenings.",
  tileLabel,
}: {
  entries: LookEntry[];
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  /** Small tag in each tile's corner, e.g. whose closet the look is from. */
  tileLabel?: string;
}) {
  if (!entries || entries.length === 0) return null;

  return (
    <section id="lookbook" className="mx-auto max-w-7xl scroll-mt-20 px-5 pt-28 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="kicker">{eyebrow}</p>
          <h2 className="headline mt-4 text-[clamp(2.25rem,5vw,3.75rem)]">{title}</h2>
        </div>
        <p className="max-w-sm text-mute">{subtitle}</p>
      </div>

      {/* Portrait tiles: the first is the large feature (two columns, two rows), the
          rest are 4:5 and flow beside and below it, so any number of tiles composes. */}
      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {entries.map((entry, i) => (
          <Tile
            key={entry.id}
            entry={entry}
            priority={i === 0}
            feature={i === 0}
            label={tileLabel}
            aspect="aspect-[4/5]"
            className={i === 0 ? "col-span-2 md:row-span-2 md:aspect-auto md:h-full" : ""}
          />
        ))}
      </div>
    </section>
  );
}
