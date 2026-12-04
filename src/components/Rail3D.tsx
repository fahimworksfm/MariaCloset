"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Item } from "@/lib/types";
import type { RailApi } from "@/lib/rail3d";
import { money } from "@/data/config";
import Rail from "./Rail";

/**
 * The homepage rail in 3D: brass rail, walnut hangers, each piece's photo on a
 * hanger. Drag, scroll sideways or use the arrow keys to move along it; tap the
 * centred piece to open it.
 *
 * Rendered with three.js's WebGPURenderer on its WebGL2 backend; ?gpu=webgpu tries
 * the WebGPU backend instead.
 *
 * Progressive: the plain scrolling rail renders first (and stays for visitors who
 * prefer reduced motion, or whose browser can't run WebGL/WebGPU). The 3D scene
 * loads only when the rail comes near the screen, in its own chunk.
 */
export default function Rail3D({ items }: { items: Item[] }) {
  const router = useRouter();
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<RailApi | null>(null);
  const [ready, setReady] = useState(false);
  const [backend, setBackend] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = host.current;
    if (!el || items.length === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let created: RailApi | null = null;
    const io = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        try {
          const { createRailScene } = await import("@/lib/rail3d");
          const pieces = items.map((i) => ({ id: i.id, image: i.image, name: i.name }));
          const start = async (forceWebGL: boolean) => {
            const scene = await createRailScene(el, pieces, {
              forceWebGL,
              onIndexChange: setIndex,
              onOpen: (i) => router.push(`/items/${items[i].id}`),
              onFail: (err) => {
                scene.destroy();
                if (cancelled) return;
                if (forceWebGL) {
                  // WebGL failed too: back to the plain rail.
                  console.warn("[rail] 3D failed:", err);
                  api.current = null;
                  setReady(false);
                  return;
                }
                console.warn("[rail] WebGPU failed, switching to WebGL:", err);
                start(true).catch((e) => {
                  console.warn("[rail] WebGL failed too:", e);
                  api.current = null;
                  setReady(false);
                });
              },
            });
            if (cancelled) {
              scene.destroy();
              return;
            }
            created = scene;
            api.current = scene;
            setBackend(scene.backend);
            setReady(true);
          };
          if (cancelled) return;
          // WebGL2 by default: it is the path verified in testing. Add ?gpu=webgpu to the
          // address to try WebGPU instead; any GPU error there hands over to WebGL.
          const tryWebGPU = new URLSearchParams(window.location.search).get("gpu") === "webgpu";
          await start(!tryWebGPU);
        } catch (err) {
          // No WebGPU or WebGL2 here: the plain rail stays.
          console.warn("[rail] 3D unavailable:", err);
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      created?.destroy();
      api.current = null;
    };
  }, [items, router]);

  if (items.length === 0) return <Rail items={items} />;
  const active = items[Math.min(index, items.length - 1)];

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      api.current?.next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      api.current?.prev();
    } else if (e.key === "Enter") {
      router.push(`/items/${active.id}`);
    }
  }

  return (
    <div>
      <div className="relative">
        {/* The 3D canvas lives here. Until it's ready it sits invisibly over the plain rail. */}
        <div
          ref={host}
          data-backend={backend || undefined}
          tabIndex={ready ? 0 : -1}
          role={ready ? "region" : undefined}
          aria-roledescription={ready ? "carousel" : undefined}
          aria-label={ready ? "The rail. Drag, or use the left and right arrow keys, to browse; Enter opens a piece." : undefined}
          aria-hidden={ready ? undefined : true}
          onKeyDown={ready ? onKey : undefined}
          className={
            ready
              ? "relative h-[460px] bg-[radial-gradient(55%_60%_at_50%_42%,rgba(201,164,92,0.09),transparent_72%)] outline-none focus-visible:ring-1 focus-visible:ring-brass sm:h-[580px]"
              : "pointer-events-none absolute inset-0 opacity-0"
          }
        />
        {!ready && <Rail items={items} />}
      </div>

      {ready && (
        <div className="mx-auto mt-4 flex max-w-7xl flex-wrap items-end justify-between gap-5 px-5 sm:px-8">
          <div aria-live="polite" className="min-w-0">
            <p className="kicker">
              {active.category}
              {active.brand ? ` · ${active.brand}` : ""}
            </p>
            <p className="mt-3 truncate font-display text-3xl font-light text-zari sm:text-4xl">{active.name}</p>
            <p className="mt-2 text-[15px] text-cream">
              {money(active.pricePerDay)} <span className="text-mute">/ day</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => api.current?.prev()}
              disabled={index === 0}
              aria-label="Previous piece"
              className="grid h-12 w-12 place-items-center border border-cream/45 text-lg text-cream transition hover:bg-cream/5 disabled:opacity-30"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => api.current?.next()}
              disabled={index >= items.length - 1}
              aria-label="Next piece"
              className="grid h-12 w-12 place-items-center border border-cream/45 text-lg text-cream transition hover:bg-cream/5 disabled:opacity-30"
            >
              →
            </button>
            <Link href={`/items/${active.id}`} className="btn-primary">
              View &amp; rent
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
