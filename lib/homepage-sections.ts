export type HomeContentItem = { heading: string; text: string };
export type HomeContentSection = { heading: string; text: string; items: HomeContentItem[] };
export type HomeBrandSection = { heading: string; text: string; linkBrands: boolean };

export const HOME_COPY = {
  seoTitle: "Doorstep Car & Bike Repair and Roadside Assistance | Fiixup",
  seoDescription: "Request doorstep car or bike repair, a battery jump-start, puncture help or roadside assistance. Fiixup confirms availability, charges and arrival time for your area.",
  heroHeading: "Doorstep Car & Bike Repair and Roadside Assistance",
  heroText: "Get help with a dead battery, a flat tyre, a vehicle that won't start or routine servicing. Fiixup comes to homes, workplaces and safe roadside locations in supported areas.",
  heroFeatures: ["Book at home, at work or on the roadside", "Know the visit charge before you confirm"],
  formTitle: "Request a mechanic",
  formSubtitle: "Share your city, locality and vehicle issue. We’ll confirm availability, charges and the estimated arrival time.",
  aboutHeading: "Doorstep mechanics with Bangalore workshop roots",
  aboutIntro: "Fiixup grew out of Quick Mechanic, a workshop established in HSR Layout, Bengaluru. We started Fiixup in 2020 to bring car and bike repairs to people at home, at work and on the roadside.",
  aboutDetails: "If your vehicle won’t start, has a flat tyre or needs routine maintenance, we’ll check what a mechanic can do at your location. When the repair needs workshop equipment or an on-site visit isn’t suitable, our team can discuss a tow or the next service option.",
  coverageHeading: "Find doorstep mechanics and roadside help in your city",
  coverageText: "Choose your city to see the neighbourhoods and vehicle services we cover. For a breakdown, share your nearest landmark so the team can confirm what help is available there.",
  coverageNote: "Service availability, visit charges and estimated arrival times vary by locality and vehicle issue.",
  contactHeading: "Need roadside help or an update on a booking?",
  contactText: "Call us if you’re stranded or need to change an existing booking. For a new doorstep visit, send the booking form and we’ll call to confirm the details.",
} as const;

type HomeSections = { trust: HomeContentSection; bookingGuide: HomeContentSection; brands: HomeBrandSection; faq: HomeContentSection };

export const HOME_SECTIONS: HomeSections = {
  trust: {
    heading: "What you can expect from Fiixup",
    text: "",
    items: [
      { heading: "Visit charge confirmed", text: "We explain the applicable charges and arrival estimate before dispatch." },
      { heading: "You approve extra work", text: "Your mechanic explains the issue and asks before fitting parts or doing extra paid work." },
      { heading: "Repair terms explained", text: "Ask what warranty applies to the work or parts you’ve chosen." },
    ],
  },
  bookingGuide: {
    heading: "How booking a mechanic works",
    text: "Request a doorstep visit or roadside assistance online, by phone or over WhatsApp.",
    items: [
      { heading: "Tell us where you are", text: "Share your city, locality and what happened to your car or bike. For roadside help, include a nearby landmark." },
      { heading: "Confirm the visit", text: "We check availability and explain the estimated arrival time and any visit or service charges before dispatch." },
      { heading: "Approve the repair", text: "The mechanic inspects the vehicle, explains the options and gets your approval before starting additional paid work." },
    ],
  },
  brands: {
    heading: "Car and bike brands we service",
    text: "Choose your vehicle brand to see available services and support.",
    linkBrands: true,
  },
  faq: {
    heading: "Questions before you book",
    text: "",
    items: [
      { heading: "When should I call for roadside assistance?", text: "If you’re stranded or your vehicle can’t be moved, call Fiixup and share your location and vehicle type. The team can check whether a mechanic, jump-start, puncture repair or towing is available." },
      { heading: "Can I book a mechanic at my apartment or office?", text: "Yes, where Fiixup serves your locality and there’s a suitable place to work on your vehicle. Mention any parking or access restrictions when you book." },
      { heading: "How much will it cost to send a mechanic?", text: "Charges depend on your locality and the service. We explain the applicable visit charge before dispatch. The mechanic confirms any additional labour or parts after inspection." },
    ],
  },
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function homeCopy(value: unknown, fallback: string, legacy: readonly string[] = []) {
  const text = typeof value === "string" ? value.trim() : "";
  return text && !legacy.includes(text) ? text : fallback;
}

export const LEGACY_HOME_COPY = {
  heroHeading: ["24/7 Doorstep Car & Bike Repair & Roadside Assistance", "24/7 Car & Bike Service at Your Doorstep"],
  heroText: ["Book in seconds and get trusted car and bike repair, battery support, puncture repair and roadside assistance at your home, office or breakdown location."],
  formTitle: ["Book in 30 seconds. 20-Min Quick Arrival*.", "Book in 30 seconds. Mechanic at your doorstep in 30 minutes."],
  formSubtitle: ["Fiixup aims to get a mechanic to your location in around 20 minutes after dispatch for eligible doorstep and roadside bookings.", "Tell us your issue — our nearby mechanic team will contact you shortly"],
  aboutHeading: ["Why Vehicle Owners Choose Fiixup for Emergency Repairs", "Why Vehicle Owners Choose Fiixup"],
  aboutIntro: ["Fiixup brings trusted car and bike repair support directly to your location, reducing garage visits and helping customers get fast help during breakdowns."],
  aboutDetails: ["Our team focuses on transparent pricing, trained technicians, genuine process, warranty-backed work and reliable support for everyday riders and drivers."],
  coverageHeading: ["24/7 Breakdown & Mechanic Services Across Major Cities", "Doorstep Car & Bike Mechanic Services Across Major Indian Cities"],
  coverageText: ["Book nearby car and bike mechanics for emergency breakdown help, battery replacement, puncture repair, oil change and roadside assistance."],
  coverageNote: ["Expanding soon to more Indian cities", "Expanding soon to more Indian cities."],
  contactHeading: ["Book a Nearby Car or Bike Mechanic at Your Location"],
  contactText: ["Need help with a dead battery, puncture, engine issue, oil change, brake problem or vehicle not starting? Fiixup provides doorstep car and bike repair support at your location."],
  seoTitle: ["24/7 Doorstep Car & Bike Repair Services | Fiixup", "Fiixup — 24/7 Doorstep Car & Bike Repair in India"],
};

export function refreshHomeSeoDescription(value: unknown) {
  const text = homeCopy(value, HOME_COPY.seoDescription);
  return /\brepair in 20 mins?\b/i.test(text) ? HOME_COPY.seoDescription : text;
}

export function homeBookingHref(value: unknown) {
  const href = homeCopy(value, "#hero-booking", ["/contact#contact-form"]);
  return /^#[\w-]+$/.test(href) || /^\/(?!\/)[^\\\s\u0000-\u001f]*$/.test(href) ? href : "#hero-booking";
}

function readSection(value: unknown, fallback: HomeContentSection): HomeContentSection {
  const section = record(value);
  const items = Array.isArray(section.items) ? section.items : fallback.items;
  return {
    heading: homeCopy(section.heading, fallback.heading).slice(0, 160),
    text: (typeof section.text === "string" ? section.text.trim() : fallback.text).slice(0, 650),
    items: items.slice(0, 8).map((value) => {
      const item = record(value);
      return { heading: homeCopy(item.heading, "").slice(0, 160), text: homeCopy(item.text, "").slice(0, 650) };
    }).filter(({ heading, text }) => heading && text),
  };
}

export function readHomepageSections(value: unknown, legacyBookingHeading?: unknown): HomeSections {
  const home = record(value);
  const brands = record(home.brands);
  const bookingGuide = {
    ...HOME_SECTIONS.bookingGuide,
    heading: homeCopy(legacyBookingHeading, HOME_SECTIONS.bookingGuide.heading, ["How Fiixup Works"]),
  };
  return {
    trust: readSection(home.trust, HOME_SECTIONS.trust),
    bookingGuide: readSection(home.bookingGuide, bookingGuide),
    brands: {
      heading: homeCopy(brands.heading, HOME_SECTIONS.brands.heading).slice(0, 160),
      text: (typeof brands.text === "string" ? brands.text.trim() : HOME_SECTIONS.brands.text).slice(0, 650),
      linkBrands: brands.linkBrands !== false,
    },
    faq: readSection(home.faq, HOME_SECTIONS.faq),
  };
}
