"use server";

import { Resend } from "resend";
import { buildContactNotification } from "@/lib/email/contact-notification";
import { CONTACT, PROJECT_TYPES } from "@/lib/site";
import { isValidEmail, isValidTurkishMobile } from "@/lib/validation/contact";

export type ContactField =
  | "name"
  | "email"
  | "phone"
  | "contact"
  | "projectType"
  | "message"
  | "consent";

export type ContactFormState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Partial<Record<ContactField, string>>;
  /** Echoed back on failure so the visitor never loses what they typed. */
  values?: Partial<Record<Exclude<ContactField, "consent">, string>>;
};

// NOTE: a "use server" file may only export async functions — the type exports
// above are erased at compile time so they're fine, but a plain value export
// (the form's initial state used to live here) throws at runtime while still
// passing both `tsc` and `next build`. It lives in ContactForm.tsx instead.

const MAX_LENGTHS: Record<Exclude<ContactField, "consent">, number> = {
  name: 100,
  email: 254,
  phone: 24,
  contact: 254,
  projectType: 60,
  message: 2000,
};

type Lead = {
  name: string;
  email?: string;
  phone?: string;
  projectType: string;
  message: string;
};

const SPAM_REPLY: ContactFormState = {
  status: "success",
  message: "Mesajınız alındı. En kısa sürede dönüş yapacağız.",
};

// Honeypot: a field hidden from humans via CSS. Bots fill every input they
// find, so anything arriving here is automated — answer with a normal-looking
// success so the bot doesn't learn to retry, but send nothing.
function isSpam(formData: FormData) {
  const honeypot = formData.get("form_guard");
  if (typeof honeypot !== "string" || honeypot.trim() === "") return false;
  console.warn("[contact] Honeypot tetiklendi; Resend çağrısı yapılmadı.");
  return true;
}

function readField(formData: FormData, field: Exclude<ContactField, "consent">) {
  return (formData.get(field) as string | null)?.trim().slice(0, MAX_LENGTHS[field]) ?? "";
}

/** İki formun ortak son adımı: bildirimi hazırlar ve Resend ile gönderir. */
async function deliver(
  lead: Lead,
  values: ContactFormState["values"],
): Promise<ContactFormState> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.CONTACT_FROM_EMAIL?.trim();
  const recipient = process.env.CONTACT_TO_EMAIL?.trim();

  if (!apiKey || !sender || !recipient) {
    // Misconfiguration, not the visitor's fault — never leave them staring at a
    // dead form, hand them the WhatsApp/mail route instead.
    console.error(
      "[contact] Resend yapılandırması eksik — RESEND_API_KEY, CONTACT_FROM_EMAIL ve CONTACT_TO_EMAIL değerlerini kontrol edin.",
    );
    return {
      status: "error",
      message: `Form şu anda gönderilemiyor. Bize doğrudan ${CONTACT.email} adresinden veya WhatsApp'tan ulaşabilirsiniz.`,
      values,
    };
  }

  const notification = buildContactNotification({
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    projectLabel:
      PROJECT_TYPES.find((type) => type.id === lead.projectType)?.label ?? "Belirtilmedi",
    message: lead.message,
    receivedAt: new Date(),
  });

  try {
    const { data, error } = await new Resend(apiKey).emails.send({
      // Test: onboarding@resend.dev. Production: an address on the verified
      // notify.ankara-drone.com subdomain; see EMAIL_SETUP.md.
      from: sender,
      to: [recipient],
      // Replies from the notification email go directly to the visitor.
      replyTo: lead.email,
      subject: notification.subject,
      text: notification.text,
      html: notification.html,
    });

    if (error) throw new Error(error.message);
    console.info("[contact] Resend gönderimi kabul etti.", { id: data?.id ?? "unknown" });
  } catch (cause) {
    console.error(
      "[contact] Mail gönderilemedi:",
      cause instanceof Error ? cause.message : "Bilinmeyen hata",
    );
    return {
      status: "error",
      message: `Mesaj gönderilemedi. Lütfen WhatsApp'tan veya ${CONTACT.email} adresinden ulaşın.`,
      values,
    };
  }

  return {
    status: "success",
    message: "Teşekkürler! Mesajınız bize ulaştı, 24 saat içinde dönüş yapacağız.",
  };
}

/**
 * Adım adım teklif: üç kısa cevap, ad ve tek bir iletişim bilgisi (telefon ya da
 * e-posta). İletişim bilgisi olmadan talebe dönüş yapılamayacağı için zorunlu.
 */
export async function submitQuoteRequest(
  _prevState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  if (isSpam(formData)) return SPAM_REPLY;

  const values = {
    name: readField(formData, "name"),
    contact: readField(formData, "contact"),
    projectType: readField(formData, "projectType"),
    message: readField(formData, "message"),
  };
  const email = isValidEmail(values.contact) ? values.contact : undefined;
  const phone = isValidTurkishMobile(values.contact) ? values.contact : undefined;

  const fieldErrors: Partial<Record<ContactField, string>> = {};
  if (values.name.length < 2) fieldErrors.name = "Lütfen adınızı yazın.";
  if (!email && !phone) {
    fieldErrors.contact = "Cep telefonu (05xx…) ya da e-posta adresi yazın.";
  }
  if (values.message.length < 10) {
    fieldErrors.message = "Projenizden biraz bahsedin (en az 10 karakter).";
  }
  if (formData.get("consent") !== "on") {
    fieldErrors.consent = "Devam etmek için aydınlatma metnini onaylamanız gerekiyor.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Lütfen işaretli alanları kontrol edin.",
      fieldErrors,
      values,
    };
  }

  return deliver(
    { name: values.name, email, phone, projectType: values.projectType, message: values.message },
    values,
  );
}

export async function submitContactForm(
  _prevState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  if (isSpam(formData)) return SPAM_REPLY;

  const values = {
    name: readField(formData, "name"),
    email: readField(formData, "email"),
    phone: readField(formData, "phone"),
    projectType: readField(formData, "projectType"),
    message: readField(formData, "message"),
  };

  const fieldErrors: Partial<Record<ContactField, string>> = {};
  if (values.name.length < 2) fieldErrors.name = "Lütfen adınızı yazın.";
  if (!isValidEmail(values.email)) {
    fieldErrors.email = "Geçerli bir e-posta adresi girin.";
  }
  if (!isValidTurkishMobile(values.phone)) {
    fieldErrors.phone = "Geçerli bir Türkiye mobil numarası girin.";
  }
  if (values.message.length < 10) {
    fieldErrors.message = "Projenizden biraz bahsedin (en az 10 karakter).";
  }
  if (formData.get("consent") !== "on") {
    fieldErrors.consent = "Devam etmek için aydınlatma metnini onaylamanız gerekiyor.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    console.warn(
      `[contact] Doğrulama başarısız: ${Object.keys(fieldErrors).join(", ")}`,
    );
    return {
      status: "error",
      message: "Lütfen işaretli alanları kontrol edin.",
      fieldErrors,
      values,
    };
  }

  return deliver(values, values);
}
