"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import ContactForm, { PROGRESS_FIELDS, type FormProgress } from "@/components/ui/ContactForm";
import ShootScene from "@/components/ui/ShootScene";
import { submitQuoteRequest, type ContactFormState } from "@/lib/actions/contact";
import { PROJECT_TYPES } from "@/lib/site";

// Teklif bölümü: solda üç kısa soru ve gönderme adımı, sağda (telefonda üstte)
// cevaplarla canlanan çekim sahnesi. Dört adım = sahnenin dört aşaması; geri
// dönünce sahne de geri sarar. Son aşama yalnızca e-posta gerçekten gidince
// tamamlanır. Uzun formda da her dolu alan bir aşamadır.

const PLACES = ["Çankaya", "İncek", "Çayyolu", "Gölbaşı", "Etimesgut", "Ankara dışı"];
const TIMES = ["Bu hafta", "Bu ay içinde", "1–3 ay içinde", "Tarih belli değil"];

const QUESTIONS = [
  { title: "Ne çekilecek?", hint: "Size en yakın olanı seçin." },
  { title: "Nerede?", hint: "Semt ya da ilçe yeterli." },
  { title: "Ne zaman?", hint: "Yaklaşık bir zaman yeterli." },
  { title: "Size nasıl ulaşalım?", hint: "Teklifi bu bilgiye göndereceğiz." },
] as const;
const LAST = QUESTIONS.length - 1;

/** Sahnenin sol altında görünen kısa karşılıklar. */
const SHORT_TYPES: Record<(typeof PROJECT_TYPES)[number]["id"], string> = {
  "3d-modelleme": "3D Modelleme",
  "ilerleme-takip": "İlerleme Takip",
  "konut-tanitim": "Tanıtım Filmi",
  "kurumsal-etkinlik": "Kurumsal",
  diger: "Diğer",
};
const FORM_LABELS = { name: "AD", email: "E-POSTA", phone: "TELEFON", projectType: "PROJE" } as const;

const INITIAL_STATE: ContactFormState = { status: "idle", message: "" };

const OPTION_CLASSES =
  "rounded-2xl border-[1.5px] px-5 py-4 text-left text-[15px] transition-all duration-200 hover:border-brand-blue hover:bg-brand-blue/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const optionState = (selected: boolean) =>
  selected
    ? "border-brand-blue bg-brand-blue/15 text-brand-white"
    : "border-white/10 bg-brand-black/40 text-brand-offwhite";
const INPUT_CLASSES =
  "w-full min-w-0 rounded-2xl border-[1.5px] border-white/10 bg-brand-black/40 px-4 py-3 text-base text-brand-white placeholder:text-white/40 focus:border-brand-blue focus:outline-none aria-[invalid=true]:border-red-400/70";
const LABEL_CLASSES = "mb-1.5 block text-sm text-brand-offwhite/80";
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

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-red-400">
      {children}
    </p>
  );
}

export default function QuotePanel() {
  const [mode, setMode] = useState<"steps" | "form">("steps");
  const [step, setStep] = useState(0);
  const [typeId, setTypeId] = useState("");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  /** Son adımda elle düzeltilen metin; null = cevaplardan üretilen. */
  const [edited, setEdited] = useState<string | null>(null);
  const [progress, setProgress] = useState<FormProgress>({});
  const [sending, setSending] = useState(false);
  /** Gönderim onayı; doluysa iki yol da bitmiştir. */
  const [sent, setSent] = useState<string | null>(null);

  const [state, submit] = useActionState(
    async (previous: ContactFormState, formData: FormData) => {
      const next = await submitQuoteRequest(previous, formData);
      setSending(false);
      if (next.status === "success") setSent(next.message);
      return next;
    },
    INITIAL_STATE,
  );

  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const message = edited ?? buildMessage(typeId, place, time);

  // Adım değişince odağı yeni soruya taşı: yoksa basılan düğme kaybolduğu için
  // klavye ve ekran okuyucu sayfanın başına düşüyor.
  useEffect(() => {
    if (!moved.current) return;
    titleRef.current?.focus({ preventScroll: true });
    // Aşağıdaki bir düğmeye basıldıysa yeni soru (ya da onay) yukarıda kalıyor.
    const panel = panelRef.current;
    if (panel && panel.getBoundingClientRect().top < 70) panel.scrollIntoView({ block: "start" });
  }, [step, mode, sent]);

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
    setProgress({ projectType: Boolean(typeId) });
    setMode(next);
  };
  const restart = () => {
    setSent(null);
    setTypeId("");
    setPlace("");
    setTime("");
    setEdited(null);
    setProgress({});
    setMode("steps");
    goTo(0);
  };

  const filled = PROGRESS_FIELDS.filter((field) => progress[field]).length;
  const stage = (sent ? 4 : mode === "form" ? filled : step) as 0 | 1 | 2 | 3 | 4;
  const readouts =
    mode === "form"
      ? PROGRESS_FIELDS.map((field) => ({
          label: FORM_LABELS[field],
          value: progress[field] ? "Tamam" : undefined,
        }))
      : [
          // Geri dönülen adımın cevabı ekrandan da silinir.
          {
            label: "ÇEKİM",
            value: step > 0 ? SHORT_TYPES[typeId as keyof typeof SHORT_TYPES] : undefined,
          },
          { label: "YER", value: step > 1 ? place.trim() : undefined },
          { label: "ZAMAN", value: step > 2 ? time : undefined },
        ];

  const scene = (
    <ShootScene
      stage={stage}
      place={mode === "steps" && place.trim() !== "Ankara dışı" ? place.trim() : undefined}
      readouts={readouts}
      status={sent ? "sent" : sending ? "sending" : "idle"}
      // Telefonda üstte sabit kalır: form doldurulurken de sahne görünsün.
      className={`rounded-r-[calc(1.5rem-1.5px)] max-lg:[--fit:.72] max-md:sticky max-md:top-[88px] max-md:z-10 max-md:order-first max-md:rounded-t-[calc(1.5rem-1.5px)] max-md:rounded-br-none max-md:shadow-[0_14px_24px_-8px_rgba(8,12,16,.7)] ${
        mode === "form" && !sent ? "max-md:h-38 max-md:[--fit:.78]" : "max-md:h-52 max-md:[--fit:.86]"
      }`}
    />
  );

  let content: React.ReactNode;

  if (sent) {
    content = (
      <div role="status" className="flex h-full min-h-130 flex-col items-start max-md:min-h-80 justify-center">
        <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-[#7dffb0]/50 bg-[#7dffb0]/10 text-[#7dffb0]">
          <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <h3
          ref={titleRef}
          tabIndex={-1}
          className="font-display text-4xl leading-none tracking-wide text-brand-white outline-none"
        >
          Talebiniz bize ulaştı
        </h3>
        <p className="mt-3 max-w-90 text-[15px] leading-relaxed text-brand-offwhite">{sent}</p>
        <button type="button" onClick={restart} className={`${LINK_CLASSES} mt-6`}>
          Yeni bir talep oluştur
        </button>
      </div>
    );
  } else if (mode === "form") {
    content = (
      <>
        <button type="button" onClick={() => switchMode("steps")} className={`${LINK_CLASSES} mb-4`}>
          Adım adım teklife dön
        </button>
        <ContactForm
          initialProjectType={typeId || undefined}
          initialMessage={message || undefined}
          onProgress={setProgress}
          onSendingChange={setSending}
          onSent={setSent}
        />
      </>
    );
  } else {
    const question = QUESTIONS[step];
    const errors = state.status === "error" ? state.fieldErrors : undefined;

    content = (
      <div className="flex h-full min-h-130 flex-col text-left max-md:min-h-0">
        <p className="text-xs text-brand-offwhite/70">
          {step < LAST ? `Soru ${step + 1} / ${LAST}` : "Son adım"}
        </p>
        <h3
          ref={titleRef}
          tabIndex={-1}
          className="mt-1.5 font-display text-4xl leading-none tracking-wide text-brand-white outline-none"
        >
          {question.title}
        </h3>
        <p className="mt-2 mb-6 text-sm text-brand-offwhite/80 max-md:mb-5">{question.hint}</p>

        {step === 0 && (
          <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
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
            <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2">
              {PLACES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={place === option}
                  onClick={() => answer(setPlace, option)}
                  className={`${OPTION_CLASSES} ${optionState(place === option)}`}
                >
                  {option}
                </button>
              ))}
            </div>
            <label htmlFor="quote-place" className={`${LABEL_CLASSES} mt-5`}>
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
                className={INPUT_CLASSES}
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
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              setSending(true);
              startTransition(() => submit(formData));
            }}
          >
            {/* Honeypot — açıklaması ContactForm'da. */}
            <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="quote-guard">Bu alanı boş bırakın</label>
              <input
                id="quote-guard"
                type="text"
                name="form_guard"
                tabIndex={-1}
                autoComplete="off"
                data-1p-ignore="true"
                data-lpignore="true"
                data-form-type="other"
              />
            </div>
            <input type="hidden" name="projectType" value={typeId} />

            <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
              <div>
                <label htmlFor="quote-name" className={LABEL_CLASSES}>
                  Adınız
                </label>
                <input
                  id="quote-name"
                  name="name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={INPUT_CLASSES}
                  aria-invalid={errors?.name ? true : undefined}
                  aria-describedby={errors?.name ? "quote-name-error" : undefined}
                />
                <FieldError id="quote-name-error">{errors?.name}</FieldError>
              </div>
              <div>
                <label htmlFor="quote-contact" className={LABEL_CLASSES}>
                  Telefon veya e-posta
                </label>
                <input
                  id="quote-contact"
                  name="contact"
                  type="text"
                  required
                  maxLength={254}
                  autoComplete="tel"
                  autoCapitalize="none"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  placeholder="05xx xxx xx xx"
                  className={INPUT_CLASSES}
                  aria-invalid={errors?.contact ? true : undefined}
                  aria-describedby={errors?.contact ? "quote-contact-error" : undefined}
                />
                <FieldError id="quote-contact-error">{errors?.contact}</FieldError>
              </div>
            </div>

            <label htmlFor="quote-message" className={`${LABEL_CLASSES} mt-4`}>
              Mesajınız hazır, isterseniz ekleme yapın
            </label>
            <textarea
              id="quote-message"
              name="message"
              value={message}
              onChange={(event) => setEdited(event.target.value)}
              required
              minLength={10}
              maxLength={2000}
              className={`${INPUT_CLASSES} field-sizing-content min-h-36 resize-y leading-relaxed`}
              aria-invalid={errors?.message ? true : undefined}
              aria-describedby={errors?.message ? "quote-message-error" : undefined}
            />
            <FieldError id="quote-message-error">{errors?.message}</FieldError>

            <label className="mt-3 flex cursor-pointer items-start gap-3">
              <input
                name="consent"
                type="checkbox"
                required
                className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-brand-blue"
              />
              <span className="text-xs leading-relaxed text-brand-offwhite/70">
                Bilgilerimin yalnızca bu talebe dönüş için işlenmesine izin veriyorum.{" "}
                <a
                  href="/kvkk"
                  target="_blank"
                  className="rounded text-brand-blue-light underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                >
                  Aydınlatma metni
                </a>
              </span>
            </label>

            <p aria-live="polite" className="text-sm text-red-400">
              {state.status === "error" && !sending && !errors && (
                <span className="mt-3 block">{state.message}</span>
              )}
            </p>

            <button
              type="submit"
              disabled={sending}
              className="mt-4 inline-flex min-h-13 items-center justify-center rounded-pill bg-brand-blue-cta px-10 text-[15px] font-bold text-white transition-all duration-250 hover:-translate-y-0.5 hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-wait disabled:opacity-60 max-md:w-full"
            >
              {sending ? "Gönderiliyor…" : "E-posta gönder"}
            </button>
          </form>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-6 pt-5">
          {step > 0 ? (
            <button
              type="button"
              disabled={sending}
              onClick={() => goTo(step - 1)}
              className={LINK_CLASSES}
            >
              Geri
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={sending}
            onClick={() => switchMode("form")}
            className={LINK_CLASSES}
          >
            Formu doldurmayı tercih ederim
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={panelRef} className="grid scroll-mt-26 grid-cols-[1.1fr_1fr] max-md:grid-cols-1 max-md:scroll-mt-22">
      <div className="min-w-0 p-8 max-md:p-5">{content}</div>
      {scene}
    </div>
  );
}
