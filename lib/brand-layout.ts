export const BRAND_BLOCK_LABELS = {
  badges: "Badges",
  about: "About",
  models: "Models",
  issues: "Common issues",
  services: "Service cards",
  cities: "City coverage",
  text: "Text section",
  image: "Image",
  process: "How it works",
  testimonials: "Testimonials",
  faq: "FAQs",
  benefits: "Why choose us",
  related: "Related brands",
  carGrid: "Car brand directory",
  bikeGrid: "Bike brand directory",
  booking: "Booking call to action",
} as const;

export const BRAND_THEMES = ["blue", "red", "amber", "green", "purple", "teal", "orange"] as const;
export const BRAND_BACKGROUNDS = ["white", "muted", "tint", "accent"] as const;
export const BRAND_SPACING = ["compact", "normal", "spacious"] as const;
export const BRAND_WIDTHS = ["wide", "narrow"] as const;
export const BRAND_ALIGNMENTS = ["center", "left"] as const;
export const MAX_BRAND_BLOCKS = 36;
export const MAX_BRAND_ITEMS = 36;
export const SHARED_BRAND_BLOCKS = ["badges", "process", "benefits", "testimonials", "booking"] as const;
export const BRAND_SETTINGS_KEYS = { directory: "brand_directory_editor", shared: "brand_shared_sections_editor" } as const;
export type BrandSettingsMode = keyof typeof BRAND_SETTINGS_KEYS;
export type BrandDirectorySeo = { title: string; description: string; keywords: string };

export type BrandBlockType = keyof typeof BRAND_BLOCK_LABELS;
type Theme = (typeof BRAND_THEMES)[number];
type Alignment = (typeof BRAND_ALIGNMENTS)[number];
type Background = (typeof BRAND_BACKGROUNDS)[number];
type Spacing = (typeof BRAND_SPACING)[number];
type Width = (typeof BRAND_WIDTHS)[number];
export type BrandItem = { title: string; body: string; href: string };
export type BrandBlock = {
  id: string;
  type: BrandBlockType;
  enabled: boolean;
  heading: string;
  body: string;
  background: Background;
  alignment: Alignment;
  spacing: Spacing;
  width: Width;
  items: BrandItem[];
  selection: string[] | null;
  inherit?: boolean;
  showPrices?: boolean;
  showDurations?: boolean;
};
export type BrandLayout = {
  version: 1;
  theme: Theme;
  index: boolean;
  ogImage: string;
  displayName?: string;
  hero: {
    heading: string;
    body: string;
    badge: string;
    showLogo: boolean;
    showBreadcrumbs: boolean;
    alignment: Alignment;
    background: Background;
    spacing: Spacing;
    buttons: BrandItem[];
    inheritButtons?: boolean;
  };
  blocks: BrandBlock[];
};

type BrandSeed = {
  slug: string;
  brand_name: string;
  vehicle_type: "car" | "bike";
  hero_heading?: unknown;
  hero_subheading?: unknown;
  description?: unknown;
  models?: unknown;
  common_issues?: unknown;
  sections?: unknown;
  faqs?: unknown;
};

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value.slice(0, MAX_BRAND_ITEMS) : [];
}

export function brandText(value: unknown, limit = 2500): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

export function safeBrandLink(value: unknown): string {
  const href = brandText(value, 1000);
  if (/[\\\u0000-\u0020\u007f]/.test(href)) return "";
  if (/^\/(?!\/)/.test(href) || /^#[a-z][\w-]*$/i.test(href) || /^tel:\+?[0-9]{7,15}$/.test(href)) return href;
  if (!href.startsWith("https://")) return "";
  try {
    const url = new URL(href);
    return url.username || url.password ? "" : url.href;
  } catch {
    return "";
  }
}

export function safeBrandImage(value: unknown, supabaseUrl?: string) {
  const href = safeBrandLink(value);
  if (href.startsWith("/")) {
    return /^\/(?!api(?:\/|$)|_next(?:\/|$)|admin-preview(?:\/|$))[^?#]+\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(href) ? href : "";
  }
  if (!href.startsWith("https://") || !supabaseUrl) return "";
  try {
    const url = new URL(href);
    return url.origin === new URL(supabaseUrl).origin && url.pathname.startsWith("/storage/v1/object/public/") ? href : "";
  } catch {
    return "";
  }
}

export const BRAND_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RESERVED_BRAND_SLUGS = ["directory", "shared-sections", "new"] as const;

export function isSharedBrandBlock(type: BrandBlockType) {
  return SHARED_BRAND_BLOCKS.some((section) => section === type);
}

export function isDirectoryGrid(type: BrandBlockType) {
  return type === "carGrid" || type === "bikeGrid";
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? value as T : fallback;
}

function entries(value: unknown): BrandItem[] {
  return list(value).map((entry) => {
    const item = record(entry);
    return itemOf(brandText(item.title, 240), brandText(item.body), safeBrandLink(item.href));
  }).filter((item) => item.title || item.body || item.href);
}

export function itemOf(title = "", body = "", href = ""): BrandItem {
  return { title, body, href };
}

export const brandBookingButtons = [
  itemOf("Book a service", "", "/contact#contact-form"),
  itemOf("Call +91 8197459732", "", "tel:+918197459732"),
];

export function newBrandBlock(type: BrandBlockType, id: string, name: string): BrandBlock {
  const headings: Record<BrandBlockType, string> = {
    badges: "", about: `Doorstep ${name} service`, models: `${name} models we service`,
    issues: `Common ${name} issues we check`, services: `${name} services available`,
    cities: `${name} service coverage by city`, text: "About this service", image: "",
    process: "How doorstep service works", testimonials: "Customer feedback", faq: `${name} service FAQs`,
    benefits: "Why choose doorstep service?", related: "Other brands we service",
    carGrid: "Car brands we service", bikeGrid: "Bike brands we service",
    booking: `Book ${name} service`,
  };
  const narrow = ["about", "text", "faq"].includes(type);
  return {
    id, type, enabled: true, heading: headings[type], body: "",
    width: narrow ? "narrow" : "wide",
    alignment: narrow ? "left" : "center",
    spacing: type === "badges" ? "compact" : "normal",
    background: type === "booking" ? "accent" : type === "models" ? "tint" : ["services", "related"].includes(type) ? "muted" : "white",
    items: [], selection: null,
  };
}

function defaults(row: BrandSeed): BrandLayout {
  const name = row.brand_name;
  const royalEnfield = row.slug === "royal-enfield";
  const make = (type: BrandBlockType, patch: Partial<BrandBlock> = {}) => ({
    ...newBrandBlock(type, type, name), ...patch,
  });
  const genericAbout = brandText(row.description);
  const content = list(row.sections).map(record).filter((part) => brandText(part.heading) || brandText(part.body));
  const issues = list(row.common_issues).map(record).map((issue) => itemOf(brandText(issue.issue), brandText(issue.description))).filter((issue) => issue.title);
  const faqs = list(row.faqs).map(record).map((faq) => itemOf(brandText(faq.q), brandText(faq.a))).filter((faq) => faq.title && faq.body);

  const blocks = [
    make("badges", {
      body: "Arrival time depends on the address, traffic and technician availability.",
      items: [itemOf("Arrival estimate confirmed for each booking"), itemOf("Extra work quoted before approval"),
        itemOf("Applicable warranty confirmed before work"), itemOf("Doorstep, roadside and partner-garage support")],
    }),
    make("about", { body: royalEnfield
      ? "Fiixup provides independent Royal Enfield maintenance, fault diagnosis and roadside help. Share your model, year, symptoms and location when booking. We’ll confirm which work can be done where the bike is parked and which work needs a workshop."
      : genericAbout }),
    make("models", { items: list(row.models).map((model) => itemOf(brandText(model))).filter((model) => model.title) }),
    make("issues", { items: royalEnfield ? [
      itemOf("Bike won’t start", "Tell us whether the starter clicks, cranks or stays silent. The technician can check the battery, connections, starting circuit and relevant fuel or ignition symptoms."),
      itemOf("Clutch slips or feels heavy", "Share when it happens and your model year. Inspection can identify whether adjustment or further workshop diagnosis is needed."),
      itemOf("Chain noise and uneven drive", "A technician can check for chain slack, tight spots and sprocket wear and explain whether cleaning, adjustment or replacement is appropriate."),
      itemOf("Brake noise or an ABS warning", "Tell us what changed and whether a warning light stays on. If braking feels unsafe, avoid riding and ask about recovery."),
    ] : issues }),
    make("services"),
    ...(royalEnfield ? [make("cities", {
      body: "Choose your city for local service details. Share your neighbourhood or PIN code so Fiixup can confirm doorstep availability.",
      items: [
        itemOf("Bengaluru", "See the Bengaluru Royal Enfield guide for what you can book at home and when a workshop visit makes sense.", "/bangalore/royal-enfield-service-bangalore"),
        itemOf("Chennai", "Check local bike service options and share parking or apartment access details when booking.", "/chennai/services/bike"),
        itemOf("Hyderabad", "Browse local bike services and confirm technician availability at your address.", "/hyderabad/services/bike"),
        itemOf("Mumbai", "See what a doorstep bike service covers and confirm access to a suitable work area.", "/mumbai/bike-service-at-home"),
      ],
    })] : []),
    ...(royalEnfield ? [
      make("text", { id: "model-and-year", heading: "Service differs by model and year",
        body: "Classic, Bullet, Hunter and Meteor 350 riders should share their model year when booking. The Himalayan and the Interceptor and Continental GT 650 twins have different service needs. Ask the technician to confirm the fluid and parts specification against the owner’s manual before approving the job.",
        items: [itemOf("Find your Royal Enfield owner’s manual", "", "https://www.royalenfield.com/in/en/support/owners-manual/")] }),
    ] : content.map((part, index) => make("text", { id: `text-${index + 1}`, heading: brandText(part.heading), body: brandText(part.body) }))),
    make("process", { items: [
      itemOf("Share the vehicle and issue", "Tell us your model, symptoms, address and preferred time."),
      itemOf("Confirm the visit", "Fiixup confirms availability, the starting scope and an arrival estimate."),
      itemOf("Review the diagnosis", "The technician explains the work, quotes additional labour or parts and flags any workshop work."),
      itemOf("Approve the work", "Approve the quote and ask for the invoice and any applicable warranty terms."),
    ] }),
    make("testimonials"),
    make("faq", { items: royalEnfield ? [
      itemOf("Which Royal Enfield models can I book?", "Share your model and year, whether it is a Classic, Bullet, Hunter, Meteor, Himalayan, Interceptor or Continental GT. Fiixup confirms the technician, job scope and parts availability for your bike."),
      itemOf("Can Fiixup help if my Royal Enfield won’t start?", "You can request a doorstep or roadside diagnosis. If a safe repair needs workshop tools or parts, we’ll explain the available options."),
      itemOf("Can I use Fiixup for scheduled warranty service?", "Fiixup is an independent service provider. Check your owner’s manual and use a Royal Enfield authorised service centre for warranty work, recalls and scheduled service required by your warranty."),
      itemOf("How much will the service cost?", "The quote depends on the bike, work required and parts. Fiixup confirms the starting scope and asks you to approve any extra cost before proceeding."),
    ] : faqs }),
    make("benefits", { items: [
      itemOf("Service where you park", "Suitable maintenance and diagnosis can be done at home or work when there’s a safe space."),
      itemOf("Approve the price first", "Review the proposed work and any additional labour or parts before approving it."),
      itemOf("A plan for workshop repairs", "If a repair needs a lift or workshop tools, we’ll explain the appropriate next step."),
    ] }),
    make("related"),
    make("booking", {
      body: "Share your model, location and the work you need. We’ll confirm availability and the next step.",
      items: [itemOf("Book a service", "", "/contact#contact-form"), brandBookingButtons[1]],
    }),
  ];

  return {
    version: 1, theme: row.vehicle_type === "car" ? "blue" : "red", index: true, ogImage: "",
    hero: {
      heading: royalEnfield ? "Royal Enfield Doorstep Service & Repair"
        : brandText(row.hero_heading) || `${name} ${row.vehicle_type === "car" ? "Car" : "Bike"} Service at Home`,
      body: royalEnfield ? "Book routine maintenance, fault diagnosis or roadside help for your Royal Enfield. We’ll confirm what can be done at your address."
        : brandText(row.hero_subheading),
      badge: "", showLogo: true, showBreadcrumbs: true, alignment: "center", background: "tint", spacing: "normal",
      buttons: brandBookingButtons, inheritButtons: true,
    },
    blocks: blocks.slice(0, MAX_BRAND_BLOCKS).map((block) => isSharedBrandBlock(block.type) ? { ...block, inherit: true } : block),
  };
}

export function parseBrandLayout(value: unknown): BrandLayout | null {
  const layout = record(value);
  const hero = record(layout.hero);
  const heading = brandText(hero.heading, 240);
  if (layout.version !== 1 || !Array.isArray(layout.blocks) || !heading) return null;
  const ids = new Set<string>();
  const blocks = layout.blocks.slice(0, MAX_BRAND_BLOCKS).flatMap((entry: unknown): BrandBlock[] => {
    const block = record(entry);
    const id = brandText(block.id, 80);
    const type = brandText(block.type) as BrandBlockType;
    if (!BRAND_SLUG.test(id) || ids.has(id) || !Object.hasOwn(BRAND_BLOCK_LABELS, type)) return [];
    ids.add(id);
    return [{
      id, type, enabled: block.enabled !== false, heading: brandText(block.heading, 240), body: brandText(block.body),
      background: oneOf(block.background, BRAND_BACKGROUNDS, "white"),
      alignment: oneOf(block.alignment, BRAND_ALIGNMENTS, "center"),
      spacing: oneOf(block.spacing, BRAND_SPACING, "normal"),
      width: oneOf(block.width, BRAND_WIDTHS, "wide"),
      items: entries(block.items),
      selection: Array.isArray(block.selection) ? [...new Set(list(block.selection).map((slug) => brandText(slug, 120)).filter((slug) => BRAND_SLUG.test(slug)))] : null,
      ...(block.inherit === true && isSharedBrandBlock(type) && { inherit: true }),
      ...(type === "services" && block.showPrices === false && { showPrices: false }),
      ...(type === "services" && block.showDurations === false && { showDurations: false }),
    }];
  });
  return {
    version: 1, theme: oneOf(layout.theme, BRAND_THEMES, "blue"), index: layout.index !== false, ogImage: safeBrandLink(layout.ogImage),
    ...(brandText(layout.displayName, 120) && { displayName: brandText(layout.displayName, 120) }),
    hero: {
      heading, body: brandText(hero.body), badge: brandText(hero.badge, 120),
      showLogo: hero.showLogo !== false, showBreadcrumbs: hero.showBreadcrumbs !== false,
      alignment: oneOf(hero.alignment, BRAND_ALIGNMENTS, "center"),
      background: oneOf(hero.background, BRAND_BACKGROUNDS, "tint"),
      spacing: oneOf(hero.spacing, BRAND_SPACING, "normal"),
      buttons: entries(hero.buttons).slice(0, 3),
      ...(hero.inheritButtons === true && { inheritButtons: true }),
    },
    blocks,
  };
}

export function resolveBrandLayout(row: BrandSeed & { page_layout?: unknown }): BrandLayout {
  return parseBrandLayout(row.page_layout) ?? defaults(row);
}

export const DEFAULT_DIRECTORY_SEO: BrandDirectorySeo = {
  title: "Car & Bike Brands We Service | Doorstep Repair | Fiixup",
  description: "Doorstep repair and service for major car and bike brands sold in India — Maruti Suzuki, Hyundai, Tata, Honda, Royal Enfield, Bajaj & more. Certified mechanics, upfront pricing, and service-specific terms.",
  keywords: "car brand service center at home, bike brand doorstep repair, maruti suzuki service at home, honda car service, royal enfield doorstep mechanic, all brand car repair India",
};

export function defaultBrandDirectory(): BrandLayout {
  const seed = defaults({ slug: "directory", brand_name: "Fiixup", vehicle_type: "car" });
  const section = (type: BrandBlockType) => seed.blocks.find((block) => block.type === type)!;
  return {
    ...seed,
    hero: {
      ...seed.hero, showLogo: false, showBreadcrumbs: false,
      heading: "Every Major Car & Bike Brand, Serviced at Your Door",
      body: "Find your vehicle brand to see supported models, doorstep service options and how to book.",
    },
    blocks: [
      section("badges"),
      newBrandBlock("carGrid", "car-brands", "Fiixup"),
      { ...newBrandBlock("bikeGrid", "bike-brands", "Fiixup"), background: "muted" },
      section("process"),
      section("benefits"),
      { ...section("booking"), inherit: false, heading: "Need help with a different brand?", body: "Share your make, model and location so Fiixup can confirm service options." },
    ],
  };
}

export function defaultSharedBrandLayout(): BrandLayout {
  const layout = defaults({ slug: "shared-sections", brand_name: "{brand}", vehicle_type: "car" });
  const blocks = layout.blocks.filter((block) => isSharedBrandBlock(block.type));
  return {
    ...layout,
    hero: { ...layout.hero, heading: "Shared brand sections", showBreadcrumbs: false, showLogo: false, inheritButtons: false },
    blocks: blocks.map((block) => ({ ...block, inherit: false, enabled: block.type !== "testimonials" })),
  };
}

export function readBrandSettings(value: unknown, mode: BrandSettingsMode) {
  let data: Record<string, unknown> = {};
  if (typeof value === "string") {
    try { data = record(JSON.parse(value)); } catch { /* Use the starter layout for older or empty settings. */ }
  }
  const fallback = mode === "directory" ? defaultBrandDirectory() : defaultSharedBrandLayout();
  const layout = parseBrandLayout(data.layout) ?? fallback;
  const meta = record(data.seo);
  return {
    layout,
    seo: {
      title: brandText(meta.title, 240) || DEFAULT_DIRECTORY_SEO.title,
      description: brandText(meta.description, 500) || DEFAULT_DIRECTORY_SEO.description,
      keywords: typeof meta.keywords === "string" ? brandText(meta.keywords, 500) : DEFAULT_DIRECTORY_SEO.keywords,
    },
  };
}

export function applySharedBrandBlocks(layout: BrandLayout, shared: BrandLayout, brandName: string): BrandLayout {
  const replaceBrand = (value: string) => value.replaceAll("{brand}", () => brandName);
  const sections = new Map(shared.blocks.filter((block) => isSharedBrandBlock(block.type)).map((block) => [block.type, block]));
  return {
    ...layout,
    hero: layout.hero.inheritButtons ? { ...layout.hero, buttons: shared.hero.buttons.map((button) => ({
      ...button, title: replaceBrand(button.title),
    })) } : layout.hero,
    blocks: layout.blocks.map((block) => {
      const template = block.inherit && sections.get(block.type);
      if (!template) return block;
      return {
        ...template,
        id: block.id, inherit: true, enabled: block.enabled && template.enabled,
        heading: replaceBrand(template.heading), body: replaceBrand(template.body),
        items: template.items.map((item) => ({ ...item, title: replaceBrand(item.title), body: replaceBrand(item.body) })),
      };
    }),
  };
}

export function resolveBrandSeo(row: BrandSeed & { meta_title?: string | null; meta_description?: string | null }) {
  const vehicle = row.vehicle_type === "car" ? "Car" : "Bike";
  return {
    title: row.meta_title || `${row.brand_name} ${vehicle} Service at Home | Fiixup`,
    description: row.meta_description || (typeof row.description === "string" ? row.description : ""),
  };
}
