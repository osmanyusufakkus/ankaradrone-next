"use client";

import { useEffect, useRef, useState } from "react";
import ContactForm from "@/components/ui/ContactForm";
import { CONTACT, PROJECT_TYPES } from "@/lib/site";

// Teklif bölümünün sol kutusu: önce üç kısa soru, sonunda hazır WhatsApp
// mesajı. Uzun formu isteyen tek dokunuşla ona geçer; o ana kadarki cevaplar
// forma taşınır. Cevaplar yalnızca tarayıcıda durur, bir yere gönderilmez.

const PLACES = ["Çankaya", "İncek", "Çayyolu", "Gölbaşı", "Etimesgut", "Ankara dışı"];
const TIMES = ["Bu hafta", "Bu ay içinde", "1–3 ay içinde", "Tarih belli değil"];

const QUESTIONS = [
  { title: "Ne çekilecek?", hint: "Size en yakın olanı seçin." },
  { title: "Nerede?", hint: "Semt ya da ilçe yeterli." },
  { title: "Ne zaman?", hint: "Yaklaşık bir zaman yeterli." },
  { title: "Mesajınız hazır", hint: "İsterseniz ekleme yapın, sonra gönderin." },
] as const;
const LAST = QUESTIONS.length - 1;

const OPTION_CLASSES =
  "rounded-2xl border-[1.5px] px-5 py-4 text-left text-[15px] transition-all duration-200 hover:border-brand-blue hover:bg-brand-blue/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const optionState = (selected: boolean) =>
  selected
    ? "border-brand-blue bg-brand-blue/15 text-brand-white"
    : "border-white/10 bg-brand-black/40 text-brand-offwhite";
const LINK_CLASSES =
  "inline-flex min-h-11 items-center rounded text-sm text-brand-offwhite/80 underline underline-offset-4 transition-colors duration-200 hover:text-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

function buildMessage(typeId: string, place: string, time: string) {
  const type = PROJECT_TYPES.find((t) => t.id === typeId)?.label;
  const lines = [
    type && `Çekim: ${type}`,
    place.trim() && `Yer: ${place.trim()}`,
    time && `Zaman: ${time}`,
  ].filter(Boolean);
  return lines.length
    ? `Merhaba, drone çekimi için teklif almak istiyorum.\n\n${lines.join("\n")}`
    : "";
}

export default function QuotePanel() {
  const [mode, setMode] = useState<"steps" | "form">("steps");
  const [step, setStep] = useState(0);
  const [typeId, setTypeId] = useState("");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState("");
  /** Son adımda elle düzeltilen metin; null = cevaplardan üretilen. */
  const [edited, setEdited] = useState<string | null>(null);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const message = edited ?? buildMessage(typeId, place, time);

  // Adım değişince odağı yeni soruya taşı: yoksa basılan düğme kaybolduğu için
  // klavye ve ekran okuyucu sayfanın başına düşüyor.
  useEffect(() => {
    if (moved.current) titleRef.current?.focus({ preventScroll: true });
  }, [step, mode]);

  const goTo = (next: number) => {
    moved.current = true;
    setStep(next);
  };
  const answer = (set: (value: string) => void, value: string) => {
    set(value);
    setEdited(null);
    goTo(step + 1);
  };
  const switchMode = (next: "steps" | "form") => {
    moved.current = true;
    setMode(next);
  };

  if (mode === "form") {
    return (
      <>
        <button type="button" onClick={() => switchMode("steps")} className={`${LINK_CLASSES} mb-4`}>
          Adım adım teklife dön
        </button>
        <ContactForm initialProjectType={typeId || undefined} initialMessage={message || undefined} />
      </>
    );
  }

  const question = QUESTIONS[step];

  return (
    <div className="flex h-full min-h-110 flex-col text-left">
      <div aria-hidden className="mb-7 flex gap-2">
        {QUESTIONS.slice(0, LAST).map((q, i) => (
          <span key={q.title} className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <span
              className={`block h-full origin-left bg-brand-blue transition-transform duration-400 ${i < step ? "scale-x-100" : i === step ? "scale-x-50" : "scale-x-0"}`}
            />
          </span>
        ))}
      </div>

      <p className="text-xs text-brand-offwhite/70">
        {step < LAST ? `Soru ${step + 1} / ${LAST}` : "Tamamlandı"}
      </p>
      <h3
        ref={titleRef}
        tabIndex={-1}
        className="mt-1.5 font-display text-4xl leading-none tracking-wide text-brand-white outline-none"
      >
        {question.title}
      </h3>
      <p className="mt-2 mb-6 text-sm text-brand-offwhite/80">{question.hint}</p>

      {step === 0 && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          {PROJECT_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              aria-pressed={typeId === type.id}
              onClick={() => answer(setTypeId, type.id)}
              className={`${OPTION_CLASSES} ${optionState(typeId === type.id)}`}
            >
              {type.label}
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (place.trim()) goTo(2);
          }}
        >
          <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-2">
            {PLACES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={place === name}
                onClick={() => answer(setPlace, name)}
                className={`${OPTION_CLASSES} ${optionState(place === name)}`}
              >
                {name}
              </button>
            ))}
          </div>
          <label htmlFor="quote-place" className="mt-5 mb-2 block text-sm text-brand-offwhite/80">
            Listede yoksa yazın
          </label>
          <div className="flex gap-3">
            <input
              id="quote-place"
              type="text"
              value={place}
              maxLength={80}
              autoComplete="off"
              enterKeyHint="next"
              onChange={(event) => {
                setPlace(event.target.value);
                setEdited(null);
              }}
              placeholder="Örneğin Beytepe"
              className="min-w-0 flex-1 rounded-2xl border-[1.5px] border-white/10 bg-brand-black/40 px-4 py-3 text-base text-brand-white placeholder:text-white/40 focus:border-brand-blue focus:outline-none"
            />
            <button
              type="submit"
              disabled={!place.trim()}
              className="rounded-pill bg-brand-blue-cta px-6 text-sm font-bold text-white transition-colors duration-200 hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-40"
            >
              Devam
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <div className="grid grid-cols-2 gap-3">
          {TIMES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={time === option}
              onClick={() => answer(setTime, option)}
              className={`${OPTION_CLASSES} ${optionState(time === option)}`}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      {step === LAST && (
        <>
          <textarea
            aria-label="WhatsApp mesajı"
            value={message}
            onChange={(event) => setEdited(event.target.value)}
            rows={7}
            maxLength={1000}
            className="field-sizing-content min-h-40 w-full resize-y rounded-2xl rounded-tr-sm border-[1.5px] border-[#25D366]/25 bg-[#0d3b2e] px-4 py-3.5 text-base leading-relaxed text-white focus:border-[#25D366] focus:outline-none"
          />
          <a
            href={`${CONTACT.whatsappHref}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-13 items-center justify-center rounded-pill bg-[#25D366] px-8 text-[15px] font-bold text-[#06281a] transition-all duration-250 hover:-translate-y-0.5 hover:bg-[#3ae07b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
          >
            WhatsApp&apos;tan gönder
          </a>
          <p className="mt-3 text-xs leading-relaxed text-brand-offwhite/70">
            WhatsApp mesaj yazılı olarak açılır. Siz gönder tuşuna basmadan bize ulaşmaz.
          </p>
        </>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-6 pt-6">
        {step > 0 ? (
          <button type="button" onClick={() => goTo(step - 1)} className={LINK_CLASSES}>
            Geri
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => switchMode("form")} className={LINK_CLASSES}>
          {step === LAST ? "E-posta ile göndermek istiyorum" : "Formu doldurmayı tercih ederim"}
        </button>
      </div>
    </div>
  );
}
