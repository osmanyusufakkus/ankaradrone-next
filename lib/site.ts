// Single source of truth for every piece of company/contact information on the
// site. Footer, Navbar, contact form, WhatsApp button, JSON-LD schema, sitemap
// and metadata all read from here — change a value once, it updates everywhere.
//
// Anything still carrying a `TODO(içerik)` marker is placeholder data. Before
// going live, list everything that still needs a real value with:
//
//   grep -rn "TODO(içerik)" app components lib
//
// See PUBLISH_CHECKLIST.md for the full pre-launch pass.

/**
 * Production origin, no trailing slash. Drives metadataBase, the sitemap,
 * robots.txt and the JSON-LD `url` — set NEXT_PUBLIC_SITE_URL in the hosting
 * provider's env vars and this follows automatically.
 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
  "https://ankara-drone.com";

export const SITE_NAME = "AnkaraDrone";

export const SITE_TITLE = "AnkaraDrone – Profesyonel Drone Çekimleri";

export const SITE_DESCRIPTION =
  "İnşaat, gayrimenkul ve kurumsal projeleriniz için profesyonel drone çekimleri, 3D modelleme ve animasyonlu videolar. Ankara merkezli.";

/**
 * Umami → Settings → Websites → Edit ekranındaki "Website ID". Gizli değildir,
 * sayfanın kaynağında görünür. Boşken istatistik betiği hiç yüklenmez.
 */
export const UMAMI_WEBSITE_ID: string | undefined =
  "cb58655c-25d6-44c1-9d41-51b4eb437b13";

/** Digits only, international format — the form wa.me and tel: links are built from this. */
const PHONE_E164 = "905545480697";

export const CONTACT = {
  email: "info@ankara-drone.com",
  /** Human-readable, used as link text. */
  phoneDisplay: "+90 554 548 06 97",
  phoneHref: `tel:+${PHONE_E164}`,
  whatsappHref: `https://wa.me/${PHONE_E164}`,
  city: "Ankara",
  country: "TR",
  // TODO(içerik): tam açık adres (cadde, no, ilçe) — JSON-LD ve footer için.
  addressLine: "Ankara, Türkiye",
} as const;

export const SOCIAL_LINKS = [
  // Instagram ve YouTube aynı kullanıcı adını kullanıyor (ankaranin.dronecusu).
  // YouTube kanalı, sitedeki videoların YouTube kaydındaki sahip bilgisinden
  // doğrulandı; Instagram kullanıcı adını işletme sahibi teyit etti.
  {
    href: "https://www.instagram.com/ankaranin.dronecusu/",
    label: "Instagram",
    key: "instagram",
  },
  {
    href: "https://www.youtube.com/@ankaranin.dronecusu",
    label: "YouTube",
    key: "youtube",
  },
] as const;

/**
 * Feeds the contact form's "proje tipi" dropdown. Keeping the ids in sync with
 * components/sections/Packages.tsx means an incoming lead already tells you
 * which package it's about.
 */
export const PROJECT_TYPES = [
  { id: "3d-modelleme", label: "3D Modelleme & Animasyonlu Video" },
  { id: "ilerleme-takip", label: "İlerleme Takip Çekimleri" },
  { id: "konut-tanitim", label: "Konut & Site Tanıtım Filmi" },
  { id: "kurumsal-etkinlik", label: "Kurumsal & Etkinlik Çekimi" },
  { id: "diger", label: "Diğer / Emin değilim" },
] as const;
