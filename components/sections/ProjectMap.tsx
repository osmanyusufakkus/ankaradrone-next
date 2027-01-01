"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import ProjectCardFace from "@/components/ui/ProjectCardFace";
import VideoLightbox from "@/components/ui/VideoLightbox";
import { MAP_LANDMARK, type MapArea, type MapStop } from "@/lib/map";
import { COVER_BLUR_DATA_URL } from "@/lib/youtube";

/**
 * Projeler sayfasının üstündeki uçuş haritası.
 *
 * Drone semtten semte uçar, arkasında ışıklı bir iz bırakır; durduğu noktada
 * firmanın logosu açılır. Altındaki kart şeridi kaydıkça drone da uçar. Karta
 * ya da logoya basınca harita o noktaya yaklaşır ("iniş") ve video noktanın
 * içinden büyüyerek açılır.
 *
 * Zemin, sitenin renklerinde hazır bir görsel (scripts/build-map.mjs). Google
 * Haritalar gibi gömülü bir harita bilerek kullanılmadı: ziyaretçiyi üçüncü bir
 * servise bağlar, sayfayı yavaşlatır ve sitenin görünümüne uymaz.
 *
 * Hareket yalnızca uçuş sırasında hesaplanır (tek requestAnimationFrame
 * döngüsü); drone dururken hiçbir şey çalışmaz.
 */

/** İz çiziminin birimleri — ankara-harita.svg ile aynı. */
const VIEW = { width: 1000, height: 984 };
const LANDING_MS = 620;
/** Aynı yerler arasında tekrar tekrar uçulsa da çizgi yığını büyümesin. */
const MAX_LEGS = 30;

type Leg = {
  id: number;
  /** Aynı iki semt arasındaki uçuşlar tek iz bırakır. */
  pair: string;
  d: string;
  area: MapArea;
  duration: number;
};

/** Haritadaki yer (yüzde) ve drone'un noktadan hangi yana kaydığı (-1…1). */
type Position = { x: number; y: number; offsetX: number; offsetY: number };

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Drone noktanın üst çaprazında durur; haritanın üst kenarında alta geçer. */
const parkingSide = (area: MapArea) => ({
  offsetX: area.droneSide === "left" ? -1 : 1,
  offsetY: area.y < 15 ? 1 : -1,
});

function curve(from: Position, to: MapArea) {
  const scaleY = VIEW.height / 100;
  const [x0, y0, x1, y1] = [from.x * 10, from.y * scaleY, to.x * 10, to.y * scaleY];
  // Yay hep yukarı kabarır: düz çizgi uçuştan çok cetvele benziyor.
  const side = x1 >= x0 ? 1 : -1;
  const cx = (x0 + x1) / 2 + (y1 - y0) * 0.2 * side;
  const cy = (y0 + y1) / 2 - (x1 - x0) * 0.2 * side;
  const n = (value: number) => value.toFixed(1);
  return `M${n(x0)} ${n(y0)}Q${n(cx)} ${n(cy)} ${n(x1)} ${n(y1)}`;
}

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function DroneIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" fill="none" aria-hidden>
      <path d="M14 14 34 34M34 14 14 34" stroke="#f0f4f8" strokeWidth="3" strokeLinecap="round" />
      {[11, 37].flatMap((cx) =>
        [11, 37].map((cy) => (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r="8"
            fill="rgba(11,18,32,.55)"
            stroke="#f0f4f8"
            strokeWidth="2.4"
          />
        )),
      )}
      <rect x="17.5" y="16.5" width="13" height="15" rx="4.5" fill="#2196f3" stroke="#f0f4f8" strokeWidth="1.6" />
    </svg>
  );
}

export default function ProjectMap({ areas, stops }: { areas: MapArea[]; stops: MapStop[] }) {
  const [active, setActive] = useState(0);
  const [legs, setLegs] = useState<Leg[]>([]);
  /** Drone'un durduğu semt; uçarken null. */
  const [landed, setLanded] = useState<string | null>(null);
  const [visited, setVisited] = useState<string[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [playing, setPlaying] = useState<{ index: number; from: { x: number; y: number } } | null>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const droneRef = useRef<HTMLDivElement>(null);
  const currentLegRef = useRef<SVGGElement>(null);
  const stripRef = useRef<HTMLUListElement>(null);
  const openerRef = useRef<HTMLElement>(null);

  const position = useRef<Position>({ ...MAP_LANDMARK, offsetX: 1, offsetY: -1 });
  const activeRef = useRef(0);
  const origin = useRef<string | null>("start");
  const target = useRef<string | null>(null);
  const nextId = useRef(0);
  const watchOnArrival = useRef<number | null>(null);
  const landingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fly = useCallback((area: MapArea) => {
    const from = position.current;
    const id = nextId.current++;
    const pair = origin.current ? [origin.current, area.name].sort().join("|") : `yarim-${id}`;
    const distance = Math.hypot(area.x - from.x, area.y - from.y);
    target.current = area.name;
    origin.current = null;
    setLanded(null);
    setLegs((previous) => [
      ...previous.filter((leg) => leg.pair !== pair).slice(-MAX_LEGS),
      { id, pair, d: curve(from, area), area, duration: Math.min(650 + distance * 13, 1500) },
    ]);
  }, []);

  const centerOf = (element: Element | null | undefined) => {
    const box = element?.getBoundingClientRect();
    return box
      ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  };

  /** Haritadaki noktanın ekrandaki yeri; nokta görünmüyorsa null. */
  const pointOnScreen = useCallback((area: MapArea) => {
    const box = mapRef.current?.getBoundingClientRect();
    if (!box) return null;
    const point = { x: box.left + (box.width * area.x) / 100, y: box.top + (box.height * area.y) / 100 };
    return point.y > 70 && point.y < window.innerHeight - 30 ? point : null;
  }, []);

  const land = useCallback(
    (index: number) => {
      const point = pointOnScreen(stops[index].area);
      if (!point || prefersReducedMotion()) {
        setPlaying({ index, from: point ?? centerOf(stripRef.current?.children[index]) });
        return;
      }
      setZoomed(true);
      landingTimer.current = setTimeout(() => setPlaying({ index, from: point }), LANDING_MS);
    },
    [pointOnScreen, stops],
  );

  // Uçuş: drone ve arkasındaki iz aynı eğri üzerinde ilerler.
  useEffect(() => {
    const leg = legs.at(-1);
    const trail = currentLegRef.current;
    const path = trail?.querySelector("path");
    const drone = droneRef.current;
    if (!leg || !trail || !path || !drone) return;

    const start = { ...position.current };
    const end = parkingSide(leg.area);
    const lean = Math.max(-14, Math.min(14, (leg.area.x - start.x) * 0.5));
    const length = path.getTotalLength();
    const instant = prefersReducedMotion();
    let startedAt = 0;
    let frame = 0;

    const tick = (now: number) => {
      startedAt ||= now;
      const t = instant ? 1 : Math.min((now - startedAt) / leg.duration, 1);
      const progress = ease(t);
      const point = path.getPointAtLength(length * progress);
      const lift = Math.sin(Math.PI * t);
      const parked = Math.cos(Math.PI * t) ** 2;
      const side = t < 0.5 ? start : end;
      const at: Position = {
        x: point.x / 10,
        y: (point.y / VIEW.height) * 100,
        offsetX: side.offsetX * parked,
        offsetY: side.offsetY * parked,
      };
      position.current = at;
      trail.style.strokeDashoffset = String(1 - progress);
      drone.style.transform =
        `translate(${at.x}cqw, ${at.y}cqh) ` +
        `translate(calc(-50% + var(--park) * ${at.offsetX}), calc(-50% + var(--park) * ${at.offsetY})) ` +
        `rotate(${lean * lift}deg) scale(${1 + lift * 0.4})`;

      if (t < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      origin.current = leg.area.name;
      setLanded(leg.area.name);
      setVisited((names) => (names.includes(leg.area.name) ? names : [...names, leg.area.name]));
      if (watchOnArrival.current !== null) {
        land(watchOnArrival.current);
        watchOnArrival.current = null;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [legs, land]);

  // İlk kalkış: harita ekrana girince drone Kızılay'dan ilk semte uçar.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !stops[0]) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (target.current === null) fly(stops[0].area);
      },
      { threshold: 0.35 },
    );
    observer.observe(map);
    return () => observer.disconnect();
  }, [fly, stops]);

  useEffect(
    () => () => {
      if (landingTimer.current) clearTimeout(landingTimer.current);
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  const closeVideo = useCallback(() => {
    setPlaying(null);
    setZoomed(false);
  }, []);

  const centerCard = (index: number) => {
    const strip = stripRef.current;
    const card = strip?.children[index] as HTMLElement | undefined;
    if (!strip || !card) return;
    strip.scrollTo({
      left: card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  const select = (index: number, { watch = false } = {}) => {
    if (landingTimer.current) clearTimeout(landingTimer.current);
    setZoomed(false);
    setHovered(null);
    watchOnArrival.current = null;
    activeRef.current = index;
    setActive(index);

    const { area } = stops[index];
    const alreadyThere = target.current === area.name;
    if (!alreadyThere) fly(area);
    if (!watch) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    // Harita ekranda değilse uçuş beklenmez, video hemen açılır.
    if ((alreadyThere && landed === area.name) || !pointOnScreen(area)) land(index);
    else watchOnArrival.current = index;
  };

  const goTo = (index: number, options?: { watch?: boolean }) => {
    select(index, options);
    centerCard(index);
  };

  /** Kaydırma durunca ortadaki kart seçilir, drone oraya uçar. */
  const handleScroll = () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      const strip = stripRef.current;
      if (!strip) return;
      const middle = strip.scrollLeft + strip.clientWidth / 2;
      const distances = Array.from(strip.children, (child) => {
        const card = child as HTMLElement;
        return Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
      });
      const nearest = distances.indexOf(Math.min(...distances));
      if (nearest !== activeRef.current) select(nearest);
    }, 110);
  };

  const handleAreaClick = (area: MapArea) => {
    const first = stops.findIndex((stop) => stop.area.name === area.name);
    goTo(first);
  };

  const current = stops[active];
  if (!current) return null;

  const areaProjects = current.area.projects;
  const isLast = active === stops.length - 1;
  const complete = visited.length === areas.length;
  const landedArea = areas.find((area) => area.name === landed);
  const playingProject = playing ? stops[playing.index].project : undefined;

  /** Açılan logonun altında kalan komşu noktaları dışarı iter. */
  const pushed = (area: MapArea) => {
    const base = { left: `${area.x}%`, top: `${area.y}%` };
    if (!landedArea || landedArea === area) return base;
    const dx = area.x - landedArea.x;
    const dy = (area.y - landedArea.y) * (VIEW.height / VIEW.width);
    const distance = Math.hypot(dx, dy);
    if (distance > 25) return base;
    const push = `max(0px, var(--clear) - ${distance.toFixed(2)}cqw)`;
    return {
      left: `calc(${area.x}% + ${(dx / distance).toFixed(3)} * ${push})`,
      top: `calc(${area.y}% + ${(dy / distance).toFixed(3)} * ${push})`,
    };
  };

  return (
    <div className="mb-16 grid grid-cols-[1.13fr_1fr] overflow-hidden rounded-drone border-[1.5px] border-white/8 bg-[#0b1220] max-lg:grid-cols-1 max-md:-mx-4 max-md:mb-12 max-md:rounded-3xl">
      <div className="flex items-center overflow-hidden">
        <div
          ref={mapRef}
          className="relative aspect-[1000/984] w-full transition-transform duration-600 ease-in [--clear:76px] [--logo:112px] [--park:44px] [container-type:size] max-lg:mx-auto max-lg:max-w-160 max-md:[--clear:58px] max-md:[--logo:84px] max-md:[--park:31px]"
          style={{
            transformOrigin: `${current.area.x}% ${current.area.y}%`,
            transform: zoomed ? "scale(2.7)" : undefined,
          }}
        >
          <Image
            src="/images/ankara-harita.svg"
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 600px"
            priority
            className="[mask-image:radial-gradient(ellipse_75%_75%_at_50%_50%,#000_60%,transparent_100%)]"
          />

          {/* Uçuş izi. Tur bitince bütün semtleri bağlayan hat bir kez parlar. */}
          <svg
            aria-hidden
            viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
            fill="none"
            className={`pointer-events-none absolute inset-0 h-full w-full ${complete ? "animate-trail-complete" : ""}`}
          >
            {legs.map((leg, i) => (
              <g key={leg.id} ref={i === legs.length - 1 ? currentLegRef : undefined} strokeDashoffset={1}>
                <path
                  d={leg.d}
                  pathLength={1}
                  strokeDasharray="1 2"
                  stroke="#2196f3"
                  strokeOpacity={complete ? 0.3 : 0.2}
                  className="[stroke-width:15] max-md:[stroke-width:22]"
                />
                <path
                  d={leg.d}
                  pathLength={1}
                  strokeDasharray="1 2"
                  stroke="#8fd0ff"
                  strokeOpacity={complete ? 1 : 0.8}
                  className="[stroke-width:3] max-md:[stroke-width:5]"
                />
              </g>
            ))}
          </svg>

          <span
            aria-hidden
            className={`pointer-events-none absolute flex -translate-x-[3px] -translate-y-1/2 items-center gap-1.5 text-[11px] text-white/45 transition-opacity duration-300 ${zoomed ? "opacity-0" : ""}`}
            style={{ left: `${MAP_LANDMARK.x}%`, top: `${MAP_LANDMARK.y}%` }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white/45" />
            {MAP_LANDMARK.name}
          </span>

          {areas.map((area) => {
            const isLanded = area.name === landed;
            return (
              <button
                key={area.name}
                type="button"
                onClick={() => handleAreaClick(area)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(area.name)}
                onPointerLeave={() => setHovered(null)}
                tabIndex={isLanded ? -1 : undefined}
                aria-label={`${area.name} semtine uç, ${area.projects.length} proje`}
                // Dokunma alanı noktadan büyük. Telefonda 32px: semtler sıkışık,
                // daha yükseği komşu düğmenin (Çayyolu/Beytepe) üstüne biniyor.
                className={`group absolute flex h-11 -translate-y-1/2 items-center gap-1.5 rounded-pill transition-[left,top,opacity] duration-400 focus-visible:outline-2 focus-visible:outline-brand-blue max-md:h-8 ${
                  area.side === "left"
                    ? "translate-x-[calc(-100%+1.375rem)] flex-row-reverse pl-2"
                    : "-translate-x-[1.375rem] pr-2"
                } ${isLanded || zoomed ? "pointer-events-none opacity-0" : ""}`}
                style={pushed(area)}
              >
                <span className="flex w-11 shrink-0 justify-center">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-brand-blue bg-[#0e2a48] text-xs font-bold text-white transition-colors duration-250 group-hover:bg-brand-blue-cta">
                    {area.projects.length}
                  </span>
                </span>
                <span
                  className={`-mx-1.5 text-[13px] font-semibold whitespace-nowrap text-brand-offwhite/80 transition-[color,translate] duration-250 [text-shadow:0_0_6px_#0b1220,0_0_6px_#0b1220,0_0_3px_#0b1220] group-hover:text-white ${
                    area.side === "left" ? "group-hover:-translate-x-7" : "group-hover:translate-x-7"
                  }`}
                >
                  {area.name}
                  {area.offMap && <span aria-hidden> ↑</span>}
                </span>
              </button>
            );
          })}

          {/* Drone'un durduğu noktada açılan logo. Fareyle bir noktanın üstüne
              gelince de küçük hâliyle görünür. */}
          {areas.map((area) => {
            const isLanded = area.name === landed;
            const isHovered = !isLanded && area.name === hovered;
            const index =
              current.area.name === area.name
                ? active
                : stops.findIndex((stop) => stop.area.name === area.name);
            const { client, title } = stops[index].project;
            return (
              <button
                key={area.name}
                type="button"
                onClick={() => goTo(index, { watch: true })}
                inert={!isLanded}
                aria-label={`${title} videosunu izle`}
                className={`absolute z-10 flex h-(--logo) w-(--logo) -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-brand-blue bg-[#0a1422] shadow-[0_0_0_6px_rgba(33,150,243,.16),0_0_40px_rgba(33,150,243,.5)] transition-[scale,opacity] duration-400 ease-[cubic-bezier(.34,1.4,.64,1)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  isLanded ? "scale-100" : isHovered ? "scale-[.72]" : "scale-0 opacity-0"
                }`}
                style={{
                  left: `clamp(var(--logo) / 2 + 8px, ${area.x}%, 100% - var(--logo) / 2 - 8px)`,
                  top: `clamp(var(--logo) / 2 + 8px, ${area.y}%, 100% - var(--logo) / 2 - 8px)`,
                }}
              >
                {isLanded && (
                  <span
                    aria-hidden
                    className="animate-map-ring absolute inset-0 rounded-full border-2 border-brand-blue-light"
                  />
                )}
                {client?.logoUrl ? (
                  <span className="relative h-[58%] w-[84%]">
                    <Image src={client.logoUrl} alt="" fill sizes="100px" className="object-contain" />
                  </span>
                ) : (
                  <span className="px-2 text-center font-display text-lg leading-none tracking-wide text-brand-white max-md:text-sm">
                    {client?.name ?? title.split(" – ")[0]}
                  </span>
                )}
              </button>
            );
          })}

          <div
            ref={droneRef}
            aria-hidden
            className={`pointer-events-none absolute top-0 left-0 z-20 h-12 w-12 drop-shadow-[0_8px_10px_rgba(0,0,0,.55)] transition-opacity duration-300 max-md:h-9.5 max-md:w-9.5 ${zoomed ? "opacity-0" : ""}`}
            style={{
              transform: `translate(${MAP_LANDMARK.x}cqw, ${MAP_LANDMARK.y}cqh) translate(calc(-50% + var(--park)), calc(-50% - var(--park)))`,
            }}
          >
            <DroneIcon />
          </div>
        </div>
      </div>

      <div className="relative z-10 flex min-w-0 flex-col justify-center border-l-[1.5px] border-white/8 bg-[#0b1220] py-6 max-lg:border-t-[1.5px] max-lg:border-l-0 max-md:pt-3 max-md:pb-5">
        <div className="flex items-end justify-between gap-4 px-8 max-md:px-5">
          <div aria-live="polite">
            <h2 className="font-display text-4xl leading-none tracking-wide text-brand-white max-md:text-3xl">
              {current.area.name}
            </h2>
            <p className="mt-1.5 text-sm text-brand-offwhite/80">
              {areaProjects.length > 1
                ? `Buradaki ${areaProjects.length} projenin ${areaProjects.indexOf(current.project) + 1}.`
                : "Buradaki projemiz"}
            </p>
          </div>
          <p className="shrink-0 text-right text-xs leading-relaxed text-brand-offwhite/70">
            {complete ? (
              <>
                Tur tamamlandı
                <br />
                {areas.length} semt birbirine bağlandı
              </>
            ) : (
              <>
                Uçuş izi
                <br />
                {visited.length} / {areas.length} semt
              </>
            )}
          </p>
        </div>

        <ul
          ref={stripRef}
          onScroll={handleScroll}
          className="relative mt-5 flex list-none snap-x snap-mandatory gap-3.5 overflow-x-auto px-[calc(50%-var(--card)/2)] py-2 [--card:208px] [scrollbar-width:none] max-md:mt-4 max-md:[--card:148px] [&::-webkit-scrollbar]:hidden"
        >
          {stops.map(({ project, area }, index) => {
            const isActive = index === active;
            return (
              <li key={project.slug} className="w-(--card) shrink-0 snap-center">
                <button
                  type="button"
                  onClick={() => goTo(index, { watch: true })}
                  aria-current={isActive || undefined}
                  aria-haspopup="dialog"
                  aria-label={`${project.title}, ${area.name}. Videoyu izle`}
                  className={`group relative block aspect-9/16 w-full overflow-hidden rounded-[18px] border-[1.5px] bg-brand-card transition-all duration-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue ${
                    isActive
                      ? "border-brand-blue shadow-[0_0_34px_rgba(33,150,243,.28)]"
                      : "scale-[.93] border-white/8 opacity-45 hover:opacity-80"
                  }`}
                >
                  {project.coverImage && (
                    <Image
                      src={project.coverImage}
                      alt=""
                      fill
                      sizes="(max-width: 768px) 148px, 208px"
                      placeholder="blur"
                      blurDataURL={COVER_BLUR_DATA_URL}
                      className="object-cover"
                    />
                  )}
                  <ProjectCardFace project={project} playIcon="always" />
                </button>
              </li>
            );
          })}
        </ul>

        {/* Telefonda düğmeler haritanın hemen altında: uçuş basarken görünsün. */}
        <div className="mt-5 flex items-center justify-center gap-3 px-8 max-md:order-first max-md:mt-0 max-md:mb-4 max-md:px-4">
          <button
            type="button"
            onClick={() => goTo((active - 1 + stops.length) % stops.length)}
            aria-label="Önceki projeye uç"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white/20 text-brand-offwhite transition-colors duration-250 hover:border-brand-blue hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => goTo(isLast ? 0 : active + 1)}
            className="min-h-12 rounded-pill bg-brand-blue-cta px-8 max-md:flex-1 text-sm font-bold tracking-wide text-white transition-colors duration-250 hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            {isLast ? "Başa dön" : "Sıradaki projeye uç"}
          </button>
        </div>

        <p className="mt-5 px-8 text-center text-[11px] leading-relaxed text-white/45 max-md:mt-4 max-md:px-5">
          Konumlar semt düzeyindedir. Harita verisi: ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-white"
          >
            OpenStreetMap katkıcıları
          </a>
        </p>
      </div>

      <VideoLightbox
        open={Boolean(playing)}
        onClose={closeVideo}
        label={playingProject?.title ?? ""}
        youtubeId={playingProject?.youtubeId}
        youtubeVertical={playingProject?.youtubeVertical}
        videoSrc={playingProject?.videoSrc}
        projectHref={`/projeler/${playingProject?.slug}`}
        caption={playingProject?.title}
        meta={playingProject?.client?.name}
        returnFocusTo={openerRef}
        growFrom={playing?.from}
      />
    </div>
  );
}
