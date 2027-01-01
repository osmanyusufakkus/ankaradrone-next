"use client";

import { useState } from "react";
import Image from "next/image";
import VideoCard from "@/components/ui/VideoCard";
import { MAP_LANDMARK, type MapArea } from "@/lib/map";

/**
 * Projeler sayfasının üstündeki çekim haritası: semte dokununca oradaki işler
 * yanda (telefonda altta) açılır, karta dokununca video oynar.
 *
 * Zemin, sitenin renklerinde hazır bir görsel (scripts/build-map.mjs). Google
 * Haritalar gibi gömülü bir harita bilerek kullanılmadı: ziyaretçiyi üçüncü bir
 * servise bağlar, sayfayı yavaşlatır ve sitenin görünümüne uymaz.
 */
export default function ProjectMap({ areas }: { areas: MapArea[] }) {
  const [selectedName, setSelectedName] = useState(areas[0]?.name);
  const selected = areas.find((area) => area.name === selectedName);
  if (!selected) return null;

  return (
    <div className="mb-16 grid grid-cols-[1.05fr_1fr] overflow-hidden rounded-drone border-[1.5px] border-white/8 bg-[#0b1220] max-lg:grid-cols-1 max-md:mb-12 max-md:rounded-3xl">
      <div className="relative max-lg:mx-auto max-lg:w-full max-lg:max-w-160">
        <Image
          src="/images/ankara-harita.svg"
          alt=""
          width={1000}
          height={984}
          priority
          className="h-auto w-full [mask-image:radial-gradient(ellipse_75%_75%_at_50%_50%,#000_60%,transparent_100%)]"
        />

        <span
          aria-hidden
          className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 text-[11px] text-white/45"
          style={{ left: `${MAP_LANDMARK.x}%`, top: `${MAP_LANDMARK.y}%` }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white/45" />
          {MAP_LANDMARK.name}
        </span>

        {areas.map((area) => {
          const isSelected = area.name === selected.name;
          return (
            <button
              key={area.name}
              type="button"
              onClick={() => setSelectedName(area.name)}
              aria-pressed={isSelected}
              aria-label={`${area.name}: ${area.projects.length} proje`}
              // Dokunma alanı noktadan büyük. Telefonda 32px: semtler sıkışık,
              // daha yükseği komşu düğmenin (Çayyolu/Beytepe) üstüne biniyor.
              className={`group absolute flex h-11 -translate-y-1/2 max-md:h-8 items-center gap-1.5 rounded-pill focus-visible:outline-2 focus-visible:outline-brand-blue ${
                area.side === "left"
                  ? "translate-x-[calc(-100%+1.375rem)] flex-row-reverse pl-2"
                  : "-translate-x-[1.375rem] pr-2"
              } ${isSelected ? "z-10" : ""}`}
              style={{ left: `${area.x}%`, top: `${area.y}%` }}
            >
              <span className="flex w-11 shrink-0 justify-center">
                <span
                  className={`relative flex items-center justify-center rounded-full font-bold text-white transition-all duration-250 ${
                    isSelected
                      ? "h-9 w-9 bg-brand-blue-cta text-sm shadow-[0_0_0_6px_rgba(33,150,243,.25),0_0_28px_rgba(33,150,243,.6)]"
                      : "h-7 w-7 border-[1.5px] border-brand-blue bg-[#0e2a48] text-xs group-hover:bg-brand-blue-cta"
                  }`}
                >
                  {area.projects.length}
                </span>
              </span>
              <span
                className={`-mx-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors duration-250 [text-shadow:0_0_6px_#0b1220,0_0_6px_#0b1220,0_0_3px_#0b1220] ${
                  isSelected ? "text-white" : "text-brand-offwhite/80 group-hover:text-white"
                }`}
              >
                {area.name}
                {area.offMap && <span aria-hidden> ↑</span>}
              </span>
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className="flex flex-col border-l-[1.5px] border-white/8 p-9 max-lg:border-t-[1.5px] max-lg:border-l-0 max-md:p-6"
      >
        <h2 className="font-display text-4xl leading-none tracking-wide text-brand-white max-md:text-3xl">
          {selected.name}
        </h2>
        <p className="mt-2 mb-6 text-sm text-brand-offwhite/80 max-md:mb-4">
          {selected.projects.length} proje. İzlemek için karta dokunun.
        </p>

        <ul className="grid list-none grid-cols-3 gap-3.5 max-sm:grid-cols-2">
          {selected.projects.map((project) => (
            <li key={project.slug}>
              <VideoCard
                youtubeId={project.youtubeId}
                youtubeVertical={project.youtubeVertical}
                posterSrc={project.coverImage}
                label={project.title}
                posterSizes="(max-width: 640px) 45vw, 200px"
                hoverPreview={false}
                projectHref={`/projeler/${project.slug}`}
                caption={project.title}
                meta={project.client?.name}
                className="aspect-9/16 rounded-[18px] border-[1.5px] border-white/8 bg-brand-card transition-all duration-300 hover:-translate-y-1 hover:border-brand-blue"
                placeholder={
                  <>
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,12,16,0)_45%,rgba(8,12,16,.92)_100%)]"
                    />
                    <span className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                      <span className="block font-display text-lg leading-tight tracking-wide text-brand-white">
                        {project.title.split(" – ")[0]}
                      </span>
                      {project.client?.sector && (
                        <span className="mt-0.5 block text-[11px] text-white/70">
                          {project.client.sector}
                        </span>
                      )}
                    </span>
                  </>
                }
              />
            </li>
          ))}
        </ul>

        <p className="mt-auto pt-6 text-[11px] leading-relaxed text-white/45">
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
    </div>
  );
}
