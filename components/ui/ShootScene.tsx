// Teklif bölümündeki sahne: drone ekranından bakılan bir arsa, cevaplar
// geldikçe canlanır. Aşamalar tek bir `stage` sayısından türer ve hepsi CSS
// geçişidir; sayı azalınca aynı hareket kendiliğinden tersten oynar.
//
//   0  boş arazi, kamera yakın
//   1  arsa sınırı parlak çizgiyle çizilir
//   2  konum çizgisi yükselir, ucunda yerin adı yazar
//   3  binalar kat kat yükselir
//   4  ışıklar yanar, tarama çizgisi geçer
//
// Video ya da ağır bir kütüphane yok; yalnızca SVG, opaklık ve kaydırma.

type ShootSceneProps = {
  stage: 0 | 1 | 2 | 3 | 4;
  /** Konum çizgisinin ucundaki yazı. */
  place?: string;
  /** Sol alttaki ekran bilgileri; değeri boş olan "—" görünür. */
  readouts: { label: string; value?: string }[];
  status: "idle" | "sending" | "sent";
  className?: string;
};

const UNIT = 26;
const CENTER = { x: 240, y: 270 };
const LINE = "#f5ee3c";
const ALTITUDE = [30, 45, 70, 100, 120];
const CAMERA = [1.42, 1.26, 1.1, 1, 0.95];

/** Zemindeki (x, y) ve yükseklik (z) → ekrandaki nokta. */
const iso = (x: number, y: number, z = 0) =>
  `${(CENTER.x + (x - y) * UNIT * 0.866).toFixed(1)} ${(CENTER.y + (x + y) * UNIT * 0.5 - z * UNIT).toFixed(1)}`;
const shape = (...points: string[]) => `M${points.join("L")}Z`;
const ground = (x0: number, y0: number, x1: number, y1: number) =>
  shape(iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1));

const ROADS = [-4.3, 4.3].flatMap((at) => [
  `M${iso(at, -16)}L${iso(at, 16)}`,
  `M${iso(-16, at)}L${iso(16, at)}`,
]);
/** Komşu parseller ve üstlerindeki küçük evler. */
const NEIGHBOURS = [-11.4, -8.2, 5.2, 8.4].flatMap((a) =>
  [-11.4, -8.2, -2.9, 0.3, 5.2, 8.4].flatMap((b) =>
    b > -4 && b < 4 ? [[a, b], [b, a]] : [[a, b]],
  ),
);
const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) => ({
  top: shape(iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)),
  left: shape(iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)),
  right: shape(iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)),
});

const FLOOR = 0.6;
const TOWERS = [
  { x: -2.3, y: -0.3, floors: 4 },
  { x: 0, y: -2.3, floors: 6 },
].map(({ x, y, floors }) => {
  const size = 1.75;
  return Array.from({ length: floors }, (_, floor) => {
    const z = floor * FLOOR;
    const windows = [0.2, 0.72, 1.24].flatMap((at) => [
      shape(
        iso(x + at, y + size, z + 0.16),
        iso(x + at + 0.32, y + size, z + 0.16),
        iso(x + at + 0.32, y + size, z + 0.46),
        iso(x + at, y + size, z + 0.46),
      ),
      shape(
        iso(x + size, y + at, z + 0.16),
        iso(x + size, y + at + 0.32, z + 0.16),
        iso(x + size, y + at + 0.32, z + 0.46),
        iso(x + size, y + at, z + 0.46),
      ),
    ]);
    return { ...box(x, y, x + size, y + size, z, z + FLOOR - 0.05), windows: windows.join("") };
  });
});
const MAX_FLOORS = 6;
const TREES = [
  [-2.5, 2.4],
  [-1.5, 2.5],
  [2.4, 0.4],
  [2.5, 1.4],
  [2.3, 2.4],
].map(([x, y]) => iso(x, y).split(" ").map(Number));
const CORNERS = [
  [-3, -3],
  [3, -3],
  [3, 3],
  [-3, 3],
].map(([x, y]) => iso(x, y).split(" ").map(Number));

/** Sıralı beliren parçalar geri giderken de ters sırayla kaybolsun. */
const order = (on: boolean, index: number, count: number, step: number) => ({
  transitionDelay: `${(on ? index : count - 1 - index) * step}ms`,
});

function Hud({ stage, readouts, status }: Pick<ShootSceneProps, "stage" | "readouts" | "status">) {
  const corner = "absolute h-6 w-6 border-white/55";
  return (
    <div className="pointer-events-none absolute inset-4 text-[11px] font-semibold tracking-wider text-white/85 [text-shadow:0_1px_4px_rgba(0,0,0,.8)] max-md:inset-3">
      <span className={`${corner} top-0 left-0 border-t-2 border-l-2`} />
      <span className={`${corner} top-0 right-0 border-t-2 border-r-2`} />
      <span className={`${corner} bottom-0 left-0 border-b-2 border-l-2`} />
      <span className={`${corner} right-0 bottom-0 border-r-2 border-b-2`} />

      <span className="absolute top-3 left-4 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${
            status === "sent"
              ? "bg-[#7dffb0]"
              : stage > 0
                ? "animate-rec-blink bg-red-500"
                : "bg-white/40"
          }`}
        />
        {status === "sent" ? (
          <span className="text-[#7dffb0]">GÖNDERİLDİ</span>
        ) : status === "sending" ? (
          "GÖNDERİLİYOR"
        ) : stage > 0 ? (
          "KAYIT"
        ) : (
          "HAZIR"
        )}
      </span>
      <span className="absolute top-3 right-4 flex items-center gap-2 tabular-nums">
        {ALTITUDE[stage]} m
        <svg width="24" height="12" viewBox="0 0 24 12" fill="none" aria-hidden>
          <rect x="0.75" y="0.75" width="19.5" height="10.5" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3" y="3" width="13" height="6" rx="1" fill="currentColor" />
          <path d="M22 4v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>

      {/* Nişangâh: hedef seçilince çekilir. */}
      <svg
        viewBox="0 0 80 80"
        fill="none"
        stroke="white"
        strokeWidth="1.5"
        className={`absolute top-1/2 left-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 transition-[opacity,scale] duration-500 ${stage === 0 ? "opacity-60" : "scale-150 opacity-0"}`}
      >
        <circle cx="40" cy="40" r="22" strokeDasharray="6 5" />
        <path d="M40 6v16M40 58v16M6 40h16M58 40h16" />
      </svg>

      <dl className="absolute bottom-3 left-4 space-y-1 max-md:hidden">
        {readouts.map(({ label, value }) => (
          <div key={label} className="flex gap-2.5">
            <dt className="w-16 text-white/50">{label}</dt>
            <dd className={value ? "text-white" : "text-white/35"}>{value || "—"}</dd>
          </div>
        ))}
      </dl>

      <div className="absolute right-4 bottom-3 flex gap-1">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className="h-3.5 w-1.5 overflow-hidden rounded-[2px] bg-white/20">
            <span
              className={`block h-full origin-bottom transition-[scale] duration-500 ${status === "sent" ? "bg-[#7dffb0]" : "bg-brand-blue-light"} ${stage >= step ? "" : "scale-y-0"}`}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ShootScene({ stage, place, readouts, status, className = "" }: ShootSceneProps) {
  const [plot, pin, built, lit] = [stage >= 1, stage >= 2, stage >= 3, stage >= 4];
  // Uzun yer adı küçülür; sığmayacak kadar uzunsa kısaltılır.
  const fullName = (place || "Ankara").toLocaleUpperCase("tr");
  const label = fullName.length > 16 ? `${fullName.slice(0, 15).trim()}…` : fullName;
  const labelSize = Math.min(25, 235 / label.length);

  return (
    <div aria-hidden className={`relative overflow-hidden bg-[#0a1420] ${className}`}>
      <svg
        viewBox="0 10 480 420"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id="scene-ground" cx="50%" cy="58%" r="65%">
            <stop offset="0" stopColor="#1d3650" />
            <stop offset="1" stopColor="#0a1420" />
          </radialGradient>
          <radialGradient id="scene-sun" cx="78%" cy="18%" r="75%">
            <stop offset="0" stopColor="#ffb45e" stopOpacity="0.42" />
            <stop offset="1" stopColor="#ffb45e" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect y="10" width="480" height="420" fill="url(#scene-ground)" />

        {/* Kamera: her aşamada biraz daha yükselir. */}
        <g
          className="transition-transform duration-900 ease-in-out"
          style={{ transformOrigin: "240px 240px", transform: `scale(calc(${CAMERA[stage]} * var(--fit, 1)))` }}
        >
          <g stroke="#31506f" strokeWidth="15" strokeOpacity="0.55">
            {ROADS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          <g stroke="#9db8d2" strokeWidth="1" strokeOpacity="0.35" strokeDasharray="8 8">
            {ROADS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          {NEIGHBOURS.map(([x, y]) => {
            const house = box(x + 0.7, y + 0.7, x + 1.9, y + 1.9, 0, 0.55);
            return (
              <g key={`${x},${y}`}>
                <path d={ground(x, y, x + 2.7, y + 2.7)} fill="#16293c" stroke="#36536f" strokeOpacity="0.5" />
                <path d={house.left} fill="#1d344b" />
                <path d={house.right} fill="#172a3e" />
                <path d={house.top} fill="#294560" />
              </g>
            );
          })}

          {/* 1 — arsa */}
          <path d={ground(-3, -3, 3, 3)} fill="#1a3044" />
          <path
            d={ground(-3, -3, 3, 3)}
            fill={LINE}
            className={`transition-opacity duration-500 ${plot ? "opacity-[.16] delay-500" : "opacity-0"}`}
          />
          {[
            { width: 11, opacity: 0.25 },
            { width: 3, opacity: 1 },
          ].map(({ width, opacity }) => (
            <path
              key={width}
              d={ground(-3, -3, 3, 3)}
              pathLength={1}
              fill="none"
              stroke={LINE}
              strokeWidth={width}
              strokeOpacity={opacity}
              strokeLinejoin="round"
              strokeDasharray="1 1.1"
              className="transition-[stroke-dashoffset] duration-900 ease-in-out"
              style={{ strokeDashoffset: plot ? 0 : 1.05 }}
            />
          ))}
          {CORNERS.map(([cx, cy], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r="5"
              fill="#fff"
              stroke={LINE}
              strokeWidth="2.5"
              className={`transition-[opacity,scale] duration-300 [transform-box:fill-box] origin-center ${plot ? "" : "scale-0 opacity-0"}`}
              style={order(plot, i, CORNERS.length, 200)}
            />
          ))}

          {/* 3 — binalar; konum çizgisi iki kulenin arasındaki boşluktan yükselir */}
          {TREES.map(([cx, cy], i) => (
            <g
              key={i}
              className={`transition-[opacity,scale] duration-400 [transform-box:fill-box] origin-bottom ${built ? "" : "scale-0 opacity-0"}`}
              style={order(built, i, TREES.length, 110)}
            >
              <ellipse cx={cx} cy={cy} rx="7" ry="3.5" fill="#0a1420" opacity="0.5" />
              <circle cx={cx} cy={cy - 9} r="8" fill="#2f7d5b" />
              <circle cx={cx - 2} cy={cy - 12} r="4.5" fill="#46a077" />
            </g>
          ))}
          {TOWERS.map((floors, tower) =>
            floors.map((floor, i) => (
              <g
                key={`${tower}-${i}`}
                className={`transition-[opacity,translate] duration-450 ease-out ${built ? "" : "translate-y-5 opacity-0"}`}
                style={order(built, i, MAX_FLOORS, 120)}
              >
                <g stroke="#7fc0f5" strokeOpacity="0.45" strokeWidth="0.8" strokeLinejoin="round">
                  <path d={floor.left} fill="#2b4f75" />
                  <path d={floor.right} fill="#1c3858" />
                  <path d={floor.top} fill="#4a78a6" />
                </g>
                <path d={floor.windows} fill="#0d1e31" />
                <path
                  d={floor.windows}
                  fill="#ffd98a"
                  className={`transition-opacity duration-400 ${lit ? "" : "opacity-0"}`}
                  style={order(lit, i * 2 + tower, MAX_FLOORS * 2, 70)}
                />
              </g>
            )),
          )}

          {/* 2 — konum çizgisi: kendi videolarındaki gibi yükselip adı gösterir */}
          {[
            { width: 9, opacity: 0.25 },
            { width: 3, opacity: 1 },
          ].map(({ width, opacity }) => (
            <path
              key={width}
              d={`M${iso(0, 0)}V136Q240 112 220 110`}
              pathLength={1}
              fill="none"
              stroke={LINE}
              strokeWidth={width}
              strokeOpacity={opacity}
              strokeDasharray="1 1.1"
              className={`transition-[stroke-dashoffset] duration-700 ease-in-out ${pin ? "" : "delay-150"}`}
              style={{ strokeDashoffset: pin ? 0 : 1.05 }}
            />
          ))}
          <text
            x="212"
            y="117"
            textAnchor="end"
            fill={LINE}
            fontSize={labelSize}
            className={`font-display tracking-wide transition-opacity duration-300 ${pin ? "delay-500" : "opacity-0"}`}
            style={{ paintOrder: "stroke", stroke: "rgba(8,12,16,.65)", strokeWidth: 4 }}
          >
            {label}
          </text>
        </g>

        <rect
          y="10"
          width="480"
          height="420"
          fill="url(#scene-sun)"
          className={`transition-opacity duration-1000 ${lit ? "" : built ? "opacity-45" : "opacity-0"}`}
        />
      </svg>

      {/* 4 — tarama çizgisi; geri gidilince aşağıdan yukarı döner. */}
      <span
        className={`pointer-events-none absolute inset-x-0 top-0 h-full transition-[translate] duration-1100 ease-in-out ${lit ? "translate-y-full" : "-translate-y-full"}`}
      >
        <span className="absolute inset-x-0 bottom-0 h-24 border-b-2 border-brand-blue-light/80 bg-linear-to-t from-brand-blue/25 to-transparent" />
      </span>

      <Hud stage={stage} readouts={readouts} status={status} />
    </div>
  );
}
