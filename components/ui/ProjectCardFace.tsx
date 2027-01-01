import Image from "next/image";
import type { Project } from "@/lib/projects";

/**
 * Dikey proje kartının ön yüzü: sol üstte tür etiketi, sağ üstte oynat simgesi,
 * sol altta firmanın logosu ve proje adı. "Bize Güvenenler" kartları ile
 * /projeler haritasının kartları aynı yüzü kullanır.
 */
export default function ProjectCardFace({
  project,
  playIcon = "mouse",
}: {
  project: Project;
  /** "mouse": yalnızca fareyle gezenlere; dokunmatikte VideoCard kendi simgesini koyuyor. */
  playIcon?: "mouse" | "always";
}) {
  const { client } = project;

  return (
    <>
      <span
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,12,16,.05)_35%,rgba(8,12,16,.92)_100%)]"
      />
      <span
        aria-hidden
        className={`absolute top-3 right-3 h-7.5 w-7.5 items-center justify-center rounded-full border border-brand-blue/40 bg-brand-black/60 text-brand-blue-light backdrop-blur-sm transition-colors duration-300 group-hover:bg-brand-blue group-hover:text-white ${
          playIcon === "always" ? "flex" : "hidden [@media(hover:hover)_and_(pointer:fine)]:flex"
        }`}
      >
        <svg width="11" height="11" fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
      {client?.sector && (
        <span className="absolute top-3 left-3 rounded-pill border border-brand-blue/30 bg-brand-black/60 px-2.5 py-1 text-[9px] font-bold tracking-[2px] text-brand-blue-light uppercase backdrop-blur-sm">
          {client.sector}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 p-3.5 pr-12 text-left">
        {client?.logoUrl && (
          <span className="relative mb-2.5 block h-11 w-full">
            <Image
              src={client.logoUrl}
              alt={client.name}
              fill
              sizes="170px"
              className="object-contain object-left-bottom"
            />
          </span>
        )}
        {/* Logo firmanın kendisiyse ad tekrar yazılmıyor. */}
        {(!client?.logoUrl || client.logoIsProject) && (
          <span className="block font-display text-[21px] leading-none tracking-wide text-brand-white">
            {client?.name}
          </span>
        )}
        <span className="mt-1.5 block text-[11px] leading-snug text-white/65">
          {/* Kartta proje adı; tür ve konum proje sayfasında. */}
          {project.title.split(" – ")[0]}
        </span>
      </span>
    </>
  );
}
