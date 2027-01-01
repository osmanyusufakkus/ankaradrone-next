"use client";

import { useEffect, useRef, useState } from "react";

type MobileCarouselProps = {
  children: React.ReactNode;
  /** Noktaların ekran okuyucu etiketi için her kartın adı, sırayla. */
  labels: string[];
};

/**
 * Telefonda yana kaydırılan kart şeridi + altında noktalar. Masaüstünde hiçbir
 * şey yapmaz: çocuklar normal akışta alt alta durur.
 *
 * Kartlar `max-md:shrink-0 max-md:snap-center` ve kabın genişliğinden dar bir
 * genişlik almalı; sıradaki kartın ucu görünmezse kaydırılabildiği anlaşılmıyor.
 */
export default function MobileCarousel({ children, labels }: MobileCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const middle = scroller.scrollLeft + scroller.clientWidth / 2;
      let nearest = 0;
      let best = Number.POSITIVE_INFINITY;
      Array.from(scroller.children).forEach((child, i) => {
        const el = child as HTMLElement;
        const distance = Math.abs(el.offsetLeft + el.offsetWidth / 2 - middle);
        if (distance < best) {
          best = distance;
          nearest = i;
        }
      });
      setActive(nearest);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const goTo = (index: number) => {
    const scroller = scrollerRef.current;
    const card = scroller?.children[index] as HTMLElement | undefined;
    if (!scroller || !card) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({
      left: card.offsetLeft - (scroller.clientWidth - card.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  return (
    <>
      <div
        ref={scrollerRef}
        className="max-md:relative max-md:-mx-8 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:gap-3.5 max-md:overflow-x-auto max-md:px-8 max-md:pb-2 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>

      <div className="mt-4 flex justify-center md:hidden">
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`${i + 1}. paket: ${label}`}
            aria-current={i === active}
            className="group flex h-11 w-9 items-center justify-center focus-visible:outline-2 focus-visible:outline-brand-blue"
          >
            <span
              className={`h-2 rounded-full transition-all duration-300 ${i === active ? "w-7 bg-brand-blue" : "w-2 bg-white/30"}`}
            />
          </button>
        ))}
      </div>
    </>
  );
}
