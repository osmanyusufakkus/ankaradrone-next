import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Eyebrow from "@/components/ui/Eyebrow";
import ProjectCover from "@/components/ui/ProjectCover";
import ProjectMap from "@/components/sections/ProjectMap";
import { MAP_AREAS, MAP_STOPS } from "@/lib/map";
import { PROJECTS } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Projelerimiz – AnkaraDrone",
  description: "AnkaraDrone'un tamamladığı drone çekim projelerine göz atın.",
};

export default function ProjelerPage() {
  return (
    <section className="bg-brand-black pt-40 pb-25">
      <div className="mx-auto max-w-[1240px] px-8">
        <div className="mb-10">
          <Eyebrow>Projelerimiz</Eyebrow>
          <h1 className="font-display text-[clamp(42px,5.5vw,72px)] leading-[0.95] text-brand-white">
            TAMAMLANAN <span className="text-brand-blue">PROJELER</span>
          </h1>
          <p className="mt-4 max-w-[580px] text-base leading-relaxed font-light text-brand-offwhite">
            Drone&apos;u semt semt uçurun, orada çektiğimiz işleri izleyin. Tüm liste hemen altında.
          </p>
        </div>

        <ProjectMap areas={MAP_AREAS} stops={MAP_STOPS} />

        <h2 className="mb-6 font-display text-3xl tracking-wide text-brand-white">
          Tüm projeler ({PROJECTS.length})
        </h2>

        <div className="grid grid-cols-3 gap-6 max-md:grid-cols-2 max-sm:grid-cols-1">
          {PROJECTS.map((project) => (
            <Link
              key={project.slug}
              href={`/projeler/${project.slug}`}
              className="group relative block aspect-4/3 overflow-hidden rounded-2xl border-[1.5px] border-white/8 transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-blue hover:shadow-[0_20px_50px_rgba(33,150,243,.15)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <ProjectCover
                project={project}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5">
                {/* Logo varsa başlığın üstünde; yoksa kart yalnızca başlıkla
                    görünür (bkz. lib/project-overrides.ts → logoUrl). */}
                {project.client?.logoUrl && (
                  <span className="relative mb-3 block h-11 w-1/2">
                    <Image
                      src={project.client.logoUrl}
                      alt={project.client.name}
                      fill
                      sizes="200px"
                      className="object-contain object-left-bottom"
                    />
                  </span>
                )}
                <h3 className="font-display text-2xl leading-tight tracking-wide text-white">
                  {project.title}
                </h3>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
