import bounds from "@/lib/map-bounds.json";
import { PROJECTS, type Project } from "@/lib/projects";

// Projeler sayfasındaki haritanın noktaları.
//
// Konumlar SEMT düzeyindedir: video başlığında geçen semtten geliyor
// (lib/projects.tsx → LOCATIONS), projenin açık adresi değil. Yeni bir semt
// için aşağıya enlem/boylam ekleyin; burada karşılığı olmayan projeler haritada
// görünmez, listede durmaya devam eder.

type Place = {
  lat: number;
  lon: number;
  /** Etiketin noktanın hangi yanında duracağı — yakın semtler çakışmasın diye. */
  side: "left" | "right";
  /** Haritanın kapsamadığı yer: bu kenara yaslanır, yanında ok görünür. */
  offMap?: "north";
  /** Drone noktanın hangi yanında dursun. Varsayılan sağ; komşu oradaysa sol. */
  drone?: "left";
};

// Koordinatlar: © OpenStreetMap katkıcıları
// Sıra, drone'un uçuş sırasıdır: şehri tek turda dolaşan, kendini kesmeyen yol.
const PLACES: Record<string, Place> = {
  "İncek, Ankara": { lat: 39.8075, lon: 32.6976, side: "left", drone: "left" },
  "Gölbaşı, Ankara": { lat: 39.7925, lon: 32.8067, side: "right" },
  "Beytepe, Ankara": { lat: 39.8564, lon: 32.7405, side: "right" },
  "Çayyolu, Ankara": { lat: 39.8863, lon: 32.6953, side: "right" },
  "Bağlıca, Ankara": { lat: 39.8941, lon: 32.648, side: "left" },
  "Yeni Batı, Ankara": { lat: 39.9711, lon: 32.6997, side: "left", drone: "left" },
  "İvedik, Ankara": { lat: 39.992, lon: 32.7486, side: "right" },
  "Esenboğa, Ankara": { lat: 40.1232, lon: 33.0015, side: "left", drone: "left" },
  Karabük: { lat: 41.2, lon: 32.63, side: "right", offMap: "north" },
};

const toX = (lon: number) => ((lon - bounds.west) / (bounds.east - bounds.west)) * 100;
const toY = (lat: number) => ((bounds.north - lat) / (bounds.north - bounds.south)) * 100;

/** Yön bulmaya yarayan, tıklanmayan işaret. */
export const MAP_LANDMARK = { name: "Kızılay", x: toX(32.8541), y: toY(39.9206) };

export type MapArea = {
  name: string;
  /** Harita kutusuna göre yüzde. */
  x: number;
  y: number;
  side: "left" | "right";
  offMap: boolean;
  droneSide: "left" | "right";
  projects: Project[];
};

export const MAP_AREAS: MapArea[] = Object.entries(PLACES)
  .map(([location, place]) => ({
    name: location.split(",")[0],
    x: toX(place.lon),
    y: place.offMap ? 6 : toY(place.lat),
    side: place.side,
    offMap: Boolean(place.offMap),
    droneSide: place.drone === "left" ? ("left" as const) : ("right" as const),
    projects: PROJECTS.filter((project) => project.location === location),
  }))
  .filter((area) => area.projects.length > 0);

export type MapStop = { area: MapArea; project: Project };

/**
 * Uçuş turu. Semtlerin ilk projeleri önce, ikincileri sonra gelir: böylece
 * "sıradaki projeye uç" her basışta gerçekten başka bir semte uçar.
 */
export const MAP_STOPS: MapStop[] = MAP_AREAS.flatMap((area) =>
  area.projects.map((project, round) => ({ area, project, round })),
)
  .sort((a, b) => a.round - b.round)
  .map(({ area, project }) => ({ area, project }));
