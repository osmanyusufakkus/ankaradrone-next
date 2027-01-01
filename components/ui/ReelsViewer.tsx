"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { youtubeReelUrl } from "@/lib/youtube";

/**
 * Instagram Reels tarzı izleme: karta dokununca video tam ekran açılır, yukarı
 * kaydırınca sıradaki proje gelir.
 *
 * NASIL ÇALIŞIYOR: Sahnede TEK bir YouTube oynatıcısı var ve yerinden hiç
 * oynamıyor. Üstünde kaydırılan kapaklar duruyor; kaydırma bir kartta durunca
 * oynatıcıya o video yükleniyor, video gerçekten oynamaya başlayınca kapak
 * saydamlaşıp onu gösteriyor. Her karta ayrı iframe koymamanın iki sebebi var:
 * 18 oynatıcı telefonu yorardı, ayrıca iOS'ta ses izni oynatıcıya özeldir —
 * tek oynatıcı sayesinde ziyaretçi sesi bir kez açınca hep açık kalıyor.
 */

export type ReelItem = {
  slug: string;
  youtubeId: string;
  title: string;
  clientName?: string;
  sector?: string;
  location?: string;
  cover?: string;
  logoUrl?: string;
  /** Logo projenin logosuysa firma adı ayrıca yazılır. */
  logoIsProject?: boolean;
};

const ReelsContext = createContext<((slug: string) => void) | null>(null);

/** Sarmalayan bir ReelsProvider varsa açma işlevini, yoksa null döndürür. */
export function useReels() {
  return useContext(ReelsContext);
}

type ReelsProviderProps = {
  items: ReelItem[];
  children: React.ReactNode;
};

export default function ReelsProvider({ items, children }: ReelsProviderProps) {
  const [startIndex, setStartIndex] = useState<number | null>(null);
  const isOpen = startIndex !== null;

  const open = useCallback(
    (slug: string) => {
      const index = items.findIndex((item) => item.slug === slug);
      if (index === -1) return;
      // Tam ekran görünümde telefonun "geri" tuşu herkesçe "kapat" demek. Aynı
      // adresi geçmişe ekliyoruz ki geri tuşu siteden çıkarmasın, burayı kapatsın.
      window.history.pushState(null, "", window.location.href);
      setStartIndex(index);
    },
    [items],
  );

  useEffect(() => {
    if (!isOpen) return;
    const onPopState = () => setStartIndex(null);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [isOpen]);

  const close = useCallback(() => window.history.back(), []);

  const goToContact = useCallback(() => {
    setStartIndex(null);
    window.history.replaceState(null, "", "#contact");
    // Kapanışta odak karta geri dönüyor ve sayfa kilidi kalkıyor; kaydırma
    // ikisinden de sonra olmalı.
    setTimeout(() => document.getElementById("contact")?.scrollIntoView(), 60);
  }, []);

  return (
    <ReelsContext.Provider value={open}>
      {children}
      {startIndex !== null && (
        <Viewer items={items} startIndex={startIndex} onClose={close} onContact={goToContact} />
      )}
    </ReelsContext.Provider>
  );
}

/** YouTube oynatıcısının postMessage ile gönderdiği durumun kullandığımız kısmı. */
type PlayerInfo = {
  playerState?: number;
  currentTime?: number;
  duration?: number;
  videoData?: { video_id?: string };
};

const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/** Kaydırma bu kadar süre durunca kart "seçilmiş" sayılır ve videosu yüklenir. */
const SETTLE_MS = 130;

type ViewerProps = {
  items: ReelItem[];
  startIndex: number;
  onClose: () => void;
  onContact: () => void;
};

function Viewer({ items, startIndex, onClose, onContact }: ViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useReducedMotion();
  // Oynatıcının adresi açılışta bir kez belirlenir; sonraki videolar aynı
  // oynatıcıya komutla yüklenir (adres değişseydi ses izni sıfırlanırdı).
  const [playerSrc] = useState(() =>
    youtubeReelUrl(items[startIndex].youtubeId, !reducedMotion, window.location.origin),
  );

  const [active, setActive] = useState(startIndex);
  const [moved, setMoved] = useState(false);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(reducedMotion);
  /** Görüntüsü gerçekten akmaya başlayan video; kapağı ancak o zaman çekiliyor. */
  const [visibleId, setVisibleId] = useState<string | null>(null);

  const wantedId = useRef(items[startIndex].youtubeId);
  const loadedId = useRef(items[startIndex].youtubeId);
  const playerReady = useRef(false);
  const duration = useRef(0);
  /** İstenen videonun ilk karesi aktı mı (önceki videonun haberlerini ayıklamak için). */
  const started = useRef(false);

  const command = useCallback((func: string, args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "*",
    );
  }, []);

  const loadWanted = useCallback(() => {
    if (!playerReady.current || loadedId.current === wantedId.current) return;
    loadedId.current = wantedId.current;
    command(reducedMotion ? "cueVideoById" : "loadVideoById", [wantedId.current]);
  }, [command, reducedMotion]);

  // <dialog> + showModal: odak içeride kalır, arka plan ekran okuyucuya
  // kapanır, close() odağı açan karta geri verir. Netlify rozeti de dahil her
  // şeyin üstünde (top layer) çizilir.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;
    dialog.showModal();
    scroller.focus({ preventScroll: true });
    scroller.scrollTop = startIndex * scroller.clientHeight;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      dialog.close();
    };
  }, [startIndex]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow || typeof e.data !== "string") return;
      let data: { event?: string; info?: PlayerInfo | number | null };
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }

      if (data.event === "onReady" || data.event === "initialDelivery") {
        playerReady.current = true;
        loadWanted();
      }
      if (!data.info || typeof data.info !== "object") return;

      const { playerState, currentTime, videoData } = data.info;
      if (data.info.duration) duration.current = data.info.duration;
      if (videoData?.video_id) loadedId.current = videoData.video_id;
      // Önceki videonun geç gelen haberi yeni kartı etkilemesin.
      if (loadedId.current !== wantedId.current) return;

      if (playerState === PLAYING) setPaused(false);
      // Video değişirken oynatıcı bir an "duraklatıldı" diyor; yalnızca akmaya
      // başlamış videonun duraklaması gerçek duraklamadır.
      if (playerState === PAUSED && started.current) setPaused(true);
      if (playerState === ENDED && started.current) {
        command("seekTo", [0, true]);
        command("playVideo");
      }
      if (currentTime !== undefined) {
        if (currentTime > 0.15 && !started.current) {
          started.current = true;
          // Sessiz oynatmada YouTube otomatik altyazıyı kendiliğinden açıyor ve
          // firma logosunun üstüne yazıyor.
          command("unloadModule", ["captions"]);
          setVisibleId(wantedId.current);
        }
        if (progressRef.current && duration.current) {
          progressRef.current.style.transform = `scaleX(${Math.min(1, currentTime / duration.current)})`;
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [command, loadWanted]);

  // Kaydırma bir kartta durunca o videoya geç.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      const index = Math.min(
        items.length - 1,
        Math.max(0, Math.round(scroller.scrollTop / scroller.clientHeight)),
      );
      const id = items[index].youtubeId;
      if (id === wantedId.current) return;
      wantedId.current = id;
      started.current = false;
      duration.current = 0;
      if (progressRef.current) progressRef.current.style.transform = "scaleX(0)";
      setActive(index);
      setMoved(true);
      setVisibleId(null);
      setPaused(reducedMotion);
      loadWanted();
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(settle, SETTLE_MS);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [items, loadWanted, reducedMotion]);

  const goTo = (index: number) => {
    const scroller = scrollerRef.current;
    if (!scroller || index < 0 || index >= items.length) return;
    scroller.scrollTo({
      top: index * scroller.clientHeight,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const togglePlay = () => command(paused ? "playVideo" : "pauseVideo");

  const toggleMute = () => {
    command(muted ? "unMute" : "mute");
    if (muted) command("setVolume", [100]);
    setMuted(!muted);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") goTo(active + 1);
    else if (e.key === "ArrowUp" || e.key === "PageUp") goTo(active - 1);
    else if (e.key === "m" || e.key === "M") toggleMute();
    else return;
    e.preventDefault();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Proje videoları"
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black p-0 text-brand-white backdrop:bg-transparent open:flex open:items-center open:justify-center md:bg-brand-black/85 md:backdrop-blur-xl"
    >
      <div className="relative h-full w-full overflow-hidden bg-black md:aspect-9/16 md:h-[min(90vh,860px)] md:w-auto md:rounded-drone md:ring-1 md:ring-white/10">
        {/* Oynatıcı. Dokunuşları almıyor: iframe parmak hareketini yutar ve
            kaydırma çalışmazdı. `inert` ayrıca klavye odağını kapmasını önlüyor
            (ok tuşları oynatıcıya gidiyordu). Oynat/duraklat ve ses kendi
            düğmelerimizle. */}
        <div className={MEDIA_BOX} inert>
          <iframe
            ref={iframeRef}
            src={playerSrc}
            title={items[active].title}
            tabIndex={-1}
            allow="autoplay; encrypted-media"
            onLoad={() =>
              // Oynatıcı durumunu bu mesajdan sonra bildirmeye başlıyor.
              iframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: "listening", id: "reels", channel: "widget" }),
                "*",
              )
            }
            // Kutudan 2x80px uzun: video kutuyu tam dolduruyor, YouTube'un ilk
            // saniyelerde gösterdiği başlık ve simgeler ise taşan kısımda kalıp
            // üst çubuğumuzla ve logoyla çakışmıyor.
            className="pointer-events-none absolute -top-20 left-0 h-[calc(100%+10rem)] w-full"
          />
        </div>

        <div
          ref={scrollerRef}
          tabIndex={-1}
          className="outline-none absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, i) => {
            const isActive = i === active;
            const showsVideo = isActive && visibleId === item.youtubeId;
            const near = Math.abs(i - active) <= 1;
            return (
              <section
                key={item.slug}
                aria-label={item.title}
                aria-hidden={!isActive}
                inert={!isActive}
                className="relative h-full w-full snap-start snap-always overflow-hidden"
              >
                <div
                  className={`absolute inset-0 bg-black transition-opacity duration-300 ${showsVideo ? "opacity-0" : "opacity-100"}`}
                >
                  {near && item.cover && (
                    <div className={MEDIA_BOX}>
                      <Image
                        src={item.cover}
                        alt=""
                        fill
                        sizes="(max-width: 768px) 100vw, 480px"
                        className="object-cover"
                      />
                      {isActive && !paused && (
                        <span
                          aria-hidden
                          className="absolute top-1/2 left-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-[3px] border-white/25 border-t-white"
                        />
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={paused ? "Oynat" : "Duraklat"}
                  className="absolute inset-0 flex items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand-blue"
                >
                  {isActive && paused && (
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm">
                      <svg width="34" height="34" fill="white" viewBox="0 0 24 24" aria-hidden>
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  )}
                </button>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/75 to-transparent px-5 pt-20 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                  {near && item.logoUrl && (
                    <span className="relative mb-3 block h-10 w-40">
                      <Image
                        src={item.logoUrl}
                        alt={item.clientName ?? ""}
                        fill
                        sizes="160px"
                        className="object-contain object-left-bottom"
                      />
                    </span>
                  )}
                  {item.clientName && (!item.logoUrl || item.logoIsProject) && (
                    <span className="mb-1 block text-[11px] font-bold tracking-[2px] text-brand-blue-light uppercase">
                      {item.clientName}
                    </span>
                  )}
                  <h2 className="font-display text-[26px] leading-tight tracking-wide">
                    {item.title}
                  </h2>
                  {(item.sector || item.location) && (
                    <p className="mt-0.5 text-[13px] text-white/75">
                      {[item.sector, item.location].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <div className="pointer-events-auto mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={onContact}
                      className="flex-1 rounded-pill bg-brand-blue-cta py-3 text-sm font-bold tracking-wide text-white transition-colors duration-200 hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Teklif Al
                    </button>
                    {/* replace: açarken geçmişe eklediğimiz kaydın yerine geçer,
                        proje sayfasından geri dönünce ana sayfaya inilir. */}
                    <Link
                      href={`/projeler/${item.slug}`}
                      replace
                      prefetch={false}
                      className="flex-1 rounded-pill border-[1.5px] border-white/40 bg-black/30 py-3 text-center text-sm font-bold tracking-wide text-white transition-colors duration-200 hover:border-brand-blue hover:text-brand-blue-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Projeyi İncele
                    </Link>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* Üst çubuk: sıra, ses, kapat. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-4 pt-[calc(0.875rem+env(safe-area-inset-top))] pb-8">
          <span
            aria-live="polite"
            className="rounded-pill bg-black/50 px-3 py-1.5 text-xs font-bold tracking-wider backdrop-blur-sm"
          >
            {active + 1} / {items.length}
          </span>
          <div className="pointer-events-auto flex gap-2.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Sesi aç" : "Sesi kapat"}
              className={`flex h-11 items-center gap-2 rounded-full bg-black/55 backdrop-blur-sm transition-colors duration-200 hover:bg-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${muted ? "px-4" : "w-11 justify-center"}`}
            >
              <svg width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
                {muted ? (
                  <>
                    <line x1="22" y1="9" x2="16" y2="15" />
                    <line x1="16" y1="9" x2="22" y2="15" />
                  </>
                ) : (
                  <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />
                )}
              </svg>
              {muted && <span className="text-xs font-bold">Sesi aç</span>}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm transition-colors duration-200 hover:bg-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <svg width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" viewBox="0 0 24 24" aria-hidden>
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* İlk açılışta kaydırılabildiğini söyle; bir kez kaydırınca kaybolur. */}
        {!moved && items.length > 1 && (
          <p
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-0 left-0 mt-16 text-center text-[13px] font-semibold text-white/90 [text-shadow:0_1px_8px_rgba(0,0,0,.9)] md:hidden"
          >
            <span className="inline-block animate-bounce">↑</span>
            <br />
            Yukarı kaydırın
          </p>
        )}

        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
          <div ref={progressRef} className="h-full origin-left scale-x-0 bg-brand-blue" />
        </div>
      </div>

      {/* Fareyle gezenler için önceki/sonraki. */}
      <div className="ml-6 flex flex-col gap-3 max-md:hidden">
        {[
          { step: -1, label: "Önceki video", points: "6 15 12 9 18 15" },
          { step: 1, label: "Sonraki video", points: "6 9 12 15 18 9" },
        ].map(({ step, label, points }) => (
          <button
            key={step}
            type="button"
            onClick={() => goTo(active + step)}
            disabled={active + step < 0 || active + step >= items.length}
            aria-label={label}
            className="flex h-13 w-13 items-center justify-center rounded-full border-[1.5px] border-white/20 bg-brand-card/80 transition-colors duration-200 hover:border-brand-blue hover:bg-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:pointer-events-none disabled:opacity-30"
          >
            <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
              <polyline points={points} />
            </svg>
          </button>
        ))}
      </div>
    </dialog>
  );
}

/**
 * Oynatıcı ile kapağın ortak kutusu: 9:16, üstten hizalı, ortada. İkisi aynı
 * yerde durmalı ki kapaktan videoya geçişte görüntü sıçramasın. Telefonlar
 * 9:16'dan uzun olduğu için altta kalan boşluk proje bilgisine yarıyor.
 */
const MEDIA_BOX =
  "absolute top-0 left-1/2 aspect-9/16 h-auto max-h-full w-[min(100%,calc(100dvh*9/16))] -translate-x-1/2 overflow-hidden";
