import { EDITORIAL_ICONS, editorialYoutubeId, normalizeBreadcrumbItems, readEditorialBlocks } from "./editorial-blocks";

export const LOCATION_SHARED_DESIGN = "location_services_shared_design";
export const LOCATION_TEMPLATE_GROUP = "location_service_templates";

export const LOCATION_SECTIONS = {
  hero: "Hero",
  trust: "Trust badges",
  towing_guide: "Towing guide",
  about: "About and highlights",
  why_choose: "Benefits",
  how_it_works: "Booking steps",
  seo_content: "Editorial content",
  pricing: "Pricing",
  testimonials: "Reviews",
  faqs: "FAQs",
  nearby_areas: "Nearby areas",
  related_services: "Related services",
  booking: "Booking call to action",
} as const;

export const LOCATION_STYLES = {
  background: { white: "White", muted: "Light gray", tint: "Theme tint" },
  spacing: { compact: "Compact", regular: "Regular", roomy: "Roomy" },
  width: { narrow: "Narrow", wide: "Wide", full: "Full width" },
  align: { left: "Left", center: "Center" },
  phoneColumns: { one: "1 column", two: "2 columns" },
  desktopColumns: { one: "1 column", two: "2 columns", three: "3 columns", four: "4 columns" },
  device: {
    all: "All devices", phone: "Phone only", tablet: "Tablet only", desktopOnly: "Desktop only",
    desktop: "Tablet and desktop", phoneTablet: "Phone and tablet", phoneDesktop: "Phone and desktop", none: "Hidden on all devices",
  },
} as const;

export const LOCATION_BREAKPOINTS = ["phone", "tablet", "desktop"] as const;
export const LOCATION_DEVICE_GROUPS = {
  all: LOCATION_BREAKPOINTS, phone: ["phone"], tablet: ["tablet"], desktopOnly: ["desktop"],
  desktop: ["tablet", "desktop"], phoneTablet: ["phone", "tablet"], phoneDesktop: ["phone", "desktop"], none: [],
} as const satisfies Record<keyof typeof LOCATION_STYLES.device, readonly (typeof LOCATION_BREAKPOINTS)[number][]>;
export const LOCATION_RESPONSIVE_STYLES = {
  background: LOCATION_STYLES.background, spacing: LOCATION_STYLES.spacing, width: LOCATION_STYLES.width, align: LOCATION_STYLES.align,
} as const;

export const LOCATION_THEMES = ["category", "blue", "red", "green", "amber", "purple", "teal", "slate"] as const;
export const LOCATION_HERO_LAYOUTS = ["split", "reverse", "centered", "text"] as const;
export const LOCATION_HERO_IMAGES = ["desktop", "all", "hidden"] as const;
export const LOCATION_WIDGETS = ["text", "cards", "image", "buttons", "accordion", "checklist", "divider", "video", "html", "cities", "booking-form", "editorial"] as const;
export const LOCATION_FLOATING_BUTTONS = ["call", "whatsapp", "chat"] as const;
export const LOCATION_ICONS = EDITORIAL_ICONS;

export const LOCATION_COPY_FIELDS = [
  "eyebrow", "heroHeadingNote", "heroBookingTitle", "heroBookingText", "primaryLabel", "primaryHref", "secondaryLabel", "secondaryHref",
  "arrivalNote", "availabilityLabel", "arrivalLabel", "warrantyLabel",
  "pricingIntro", "pricingButton", "pricingHref", "faqIntro", "relatedButton", "nearbyCityLabel",
  "bookingHeading", "bookingBody", "bookingPrimaryLabel", "bookingPrimaryHref",
  "bookingSecondaryLabel", "bookingSecondaryHref", "guideHeading", "guideSecondaryHeading", "guideBody",
] as const;
export const LOCATION_FEATURES = [
  "breadcrumbs", "eyebrow", "coverageBadge", "stats", "arrivalNote", "rating", "heroPrimary", "heroSecondary",
  "pricingButton", "bookingPrimary", "bookingSecondary", "heroImage",
] as const;

type StyleKey = keyof typeof LOCATION_STYLES;
type Choice<T extends readonly string[]> = T[number];
export type LocationBreakpoint = Choice<typeof LOCATION_BREAKPOINTS>;
export type LocationDevice = keyof typeof LOCATION_DEVICE_GROUPS;
export type LocationResponsiveStyle = { [K in keyof typeof LOCATION_RESPONSIVE_STYLES]?: keyof (typeof LOCATION_RESPONSIVE_STYLES)[K] };
export type LocationStyle = { [K in StyleKey]?: keyof (typeof LOCATION_STYLES)[K] } & {
  anchor?: string;
  backgroundColor?: string;
  headingColor?: string;
  responsive?: Partial<Record<LocationBreakpoint, LocationResponsiveStyle>>;
};
export type LocationSectionId = keyof typeof LOCATION_SECTIONS;
export type LocationItem = { title: string; body: string; href: string; icon?: string };
export type LocationSection = {
  id: string; visible: boolean; heading: string; style: LocationStyle;
  widget?: Choice<typeof LOCATION_WIDGETS>; body?: string; items?: LocationItem[]; blocks?: Record<string, unknown>[];
};
export type LocationDesign = {
  inherit: boolean;
  heroPanel?: "image" | "booking";
  floating?: Partial<Record<Choice<typeof LOCATION_FLOATING_BUTTONS>, LocationDevice>>;
  theme?: Choice<typeof LOCATION_THEMES>;
  heroLayout?: Choice<typeof LOCATION_HERO_LAYOUTS>;
  heroImage?: Choice<typeof LOCATION_HERO_IMAGES>;
  style: Partial<Record<Choice<typeof LOCATION_FEATURES>, boolean>>;
  featureDevices?: Partial<Record<Choice<typeof LOCATION_FEATURES>, LocationDevice>>;
  copy: Partial<Record<Choice<typeof LOCATION_COPY_FIELDS>, string>>;
  trust: { icon: string; label: string }[] | null;
  crumbs: { name: string; url: string }[] | null;
  guide: { title: string; body: string }[] | null;
  guideDetails: string[] | null;
};
export type LocationLayout = { rows: LocationSection[]; design: LocationDesign };
export type LocationTemplate = { key: string; name: string; layout: LocationLayout };

export function locationDeviceSelection(device: LocationDevice | undefined, breakpoint: LocationBreakpoint, visible: boolean): LocationDevice {
  const selected = new Set<LocationBreakpoint>(LOCATION_DEVICE_GROUPS[device ?? "all"]);
  if (visible) selected.add(breakpoint);
  else selected.delete(breakpoint);
  return (Object.keys(LOCATION_DEVICE_GROUPS) as LocationDevice[]).find((option) => {
    const group: readonly LocationBreakpoint[] = LOCATION_DEVICE_GROUPS[option];
    return group.length === selected.size && group.every((entry) => selected.has(entry));
  }) ?? "all";
}

const SETTINGS_ROW = "layout_settings";
export const LOCATION_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_LOCATION_ROWS = 40;
export const MAX_LOCATION_ITEMS = 30;

export function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function textValue(value: unknown, limit = 4000): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function arrayValue(value: unknown, limit = MAX_LOCATION_ITEMS): unknown[] {
  return Array.isArray(value) ? value.slice(0, limit) : [];
}

export function locationHref(value: unknown) {
  const href = textValue(value, 1000);
  if (!href || href.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(href)) return "";
  if (href.startsWith("/") || /^#[\w-]+$/.test(href) || /^tel:\+?[0-9]{7,15}$/.test(href) || /^mailto:[^@]+@[^@]+$/.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && !url.username && !url.password ? href : "";
  } catch {
    return "";
  }
}

export function locationImage(value: unknown, supabaseUrl?: string) {
  const href = locationHref(value);
  if (/^\/assets\/.+\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(href)) return href;
  if (!supabaseUrl || !href.startsWith("https://")) return "";
  try {
    const url = new URL(href);
    return url.origin === new URL(supabaseUrl).origin && url.pathname.startsWith("/storage/v1/object/public/") ? href : "";
  } catch {
    return "";
  }
}

function oneOf<T extends string>(value: unknown, options: readonly T[]) {
  return typeof value === "string" && options.includes(value as T) ? value as T : undefined;
}

function normalizeStyle(value: unknown): LocationStyle {
  const style = objectValue(value);
  const parsed: LocationStyle = {};
  for (const [key, options] of Object.entries(LOCATION_STYLES)) {
    const match = oneOf(style[key], Object.keys(options));
    if (match) Object.assign(parsed, { [key]: match });
  }
  const anchor = textValue(style.anchor, 64);
  if (LOCATION_SLUG.test(anchor) && !anchor.startsWith("ls-section-") && anchor !== "main-content") parsed.anchor = anchor;
  for (const key of ["backgroundColor", "headingColor"] as const) {
    const color = textValue(style[key]);
    if (/^#[\da-f]{6}$/i.test(color)) parsed[key] = color;
  }
  const responsive = Object.fromEntries(LOCATION_BREAKPOINTS.flatMap((breakpoint) => {
    const raw = objectValue(objectValue(style.responsive)[breakpoint]);
    const overrides = Object.entries(LOCATION_RESPONSIVE_STYLES).flatMap(([key, options]) => {
      const match = oneOf(raw[key], Object.keys(options));
      return match ? [[key, match]] : [];
    });
    return overrides.length ? [[breakpoint, Object.fromEntries(overrides)]] : [];
  }));
  if (Object.keys(responsive).length) parsed.responsive = responsive;
  return parsed;
}

function normalizeDesign(raw: unknown): LocationDesign {
  const value = objectValue(raw);
  const rawCopy = objectValue(value.copy);
  const rawStyle = objectValue(value.style);
  const copy: LocationDesign["copy"] = {};
  const style: LocationDesign["style"] = {};
  const featureDevices: NonNullable<LocationDesign["featureDevices"]> = {};
  const rawDevices = objectValue(value.featureDevices);
  for (const key of LOCATION_COPY_FIELDS) {
    const entry = key.endsWith("Href") ? locationHref(rawCopy[key]) : textValue(rawCopy[key], 2400);
    if (entry) copy[key] = entry;
  }
  for (const key of LOCATION_FEATURES) {
    const entry = rawStyle[key];
    if (typeof entry === "boolean") style[key] = entry;
    const devices = oneOf(rawDevices[key], Object.keys(LOCATION_DEVICE_GROUPS) as LocationDevice[]);
    if (devices) featureDevices[key] = devices;
  }
  const floating: NonNullable<LocationDesign["floating"]> = {};
  for (const button of LOCATION_FLOATING_BUTTONS) {
    const choice = oneOf(objectValue(value.floating)[button], Object.keys(LOCATION_DEVICE_GROUPS) as LocationDevice[]);
    if (choice) floating[button] = choice;
  }
  return {
    inherit: value.inherit === true,
    heroPanel: oneOf(value.heroPanel, ["image", "booking"]),
    ...(Object.keys(floating).length && { floating }),
    theme: oneOf(value.theme, LOCATION_THEMES),
    heroLayout: oneOf(value.heroLayout, LOCATION_HERO_LAYOUTS),
    heroImage: oneOf(value.heroImage, LOCATION_HERO_IMAGES),
    copy, style,
    ...(Object.keys(featureDevices).length && { featureDevices }),
    trust: Array.isArray(value.trust) ? arrayValue(value.trust).map(objectValue).map((item) => ({
      label: textValue(item.label, 180), icon: oneOf(item.icon, LOCATION_ICONS) ?? "CheckCircle",
    })).filter((item) => item.label) : null,
    crumbs: Array.isArray(value.crumbs) ? normalizeBreadcrumbItems(value.crumbs) : null,
    guide: Array.isArray(value.guide) ? arrayValue(value.guide).map(objectValue).map((item) => ({
      title: textValue(item.title, 220), body: textValue(item.body, 1000),
    })).filter((item) => item.title && item.body) : null,
    guideDetails: Array.isArray(value.guideDetails) ? arrayValue(value.guideDetails).map((item) => textValue(item, 180)).filter(Boolean) : null,
  };
}

export function newLocationSection(id: string, widget?: LocationSection["widget"]): LocationSection {
  return { id, heading: "", visible: true, style: {}, ...(widget && { widget, body: "", items: [] }) };
}

export function readLocationLayout(value: unknown): LocationLayout {
  const raw = arrayValue(value, MAX_LOCATION_ROWS + 1).map(objectValue);
  const design = normalizeDesign(raw.find((row) => row.id === SETTINGS_ROW)?.settings);
  const saved = new Map<string, LocationSection>();
  const seenAnchors = new Set<string>();
  for (const row of raw) {
    const id = textValue(row.id, 80);
    if (saved.has(id) || saved.size >= MAX_LOCATION_ROWS) continue;
    const builtin = Object.hasOwn(LOCATION_SECTIONS, id);
    const widget = !builtin && id.startsWith("custom-") && LOCATION_SLUG.test(id) ? oneOf(row.widget, LOCATION_WIDGETS) : undefined;
    if (!builtin && !widget) continue;
    const style = normalizeStyle(row.style);
    if (style.anchor && seenAnchors.has(style.anchor)) delete style.anchor;
    if (style.anchor) seenAnchors.add(style.anchor);
    if (id === "hero") delete style.device;
    saved.set(id, {
      id, heading: textValue(row.heading, 220), visible: id === "hero" || row.visible !== false, style,
      ...(widget && {
        widget, body: textValue(row.body, widget === "html" ? 12000 : 4000),
        ...(widget === "editorial" && { blocks: readEditorialBlocks(row.blocks) }),
        items: arrayValue(row.items).map(objectValue).map((item) => ({
          title: textValue(item.title, 220), body: textValue(item.body),
          ...(oneOf(item.icon, LOCATION_ICONS) && { icon: oneOf(item.icon, LOCATION_ICONS) }),
          href: widget === "video" ? locationVideoId(item.href) : locationHref(item.href),
        })).filter((item) => item.title || item.body || item.href).slice(0, widget === "image" || widget === "video" ? 1 : MAX_LOCATION_ITEMS),
      }),
    });
  }

  const complete = Object.keys(LOCATION_SECTIONS).every((id) => saved.has(id));
  const rows = complete
    ? [...saved.values()]
    : [
      ...["hero", "trust", "towing_guide", "about"].map((id) => saved.get(id) ?? newLocationSection(id)),
      ...[...saved.values()].filter((row) => !["hero", "trust", "towing_guide", "about", "booking"].includes(row.id)),
      ...Object.keys(LOCATION_SECTIONS).slice(4, -1).filter((id) => !saved.has(id)).map((id) => newLocationSection(id)),
      saved.get("booking") ?? newLocationSection("booking"),
    ];
  return { design, rows: [saved.get("hero") ?? newLocationSection("hero"), ...rows.filter((row) => row.id !== "hero")] };
}

export function writeLocationLayout(layout: LocationLayout) {
  const { rows, design } = readLocationLayout(rawLocationLayout(layout));
  return [{ id: SETTINGS_ROW, settings: design }, ...rows];
}

export function rawLocationLayout(layout: LocationLayout) {
  return [{ id: SETTINGS_ROW, settings: layout.design }, ...layout.rows];
}

export function readSharedLocationLayout(value: unknown) {
  if (typeof value === "string") {
    try { return readLocationLayout(JSON.parse(value)); } catch { /* Use the standard layout. */ }
  }
  return readLocationLayout(null);
}

export function applyLocationSharedDesign(layout: LocationLayout, shared?: LocationLayout) {
  if (!shared || !layout.design.inherit) return layout;
  const fallback = shared.design;
  const local = layout.design;
  const sharedRows = new Map(shared.rows.filter((row) => !row.widget).map((row) => [row.id, row]));
  return {
    design: {
      ...fallback, ...local, theme: local.theme ?? fallback.theme,
      heroPanel: local.heroPanel,
      heroLayout: local.heroLayout ?? fallback.heroLayout, heroImage: local.heroImage ?? fallback.heroImage,
      copy: { ...fallback.copy, ...local.copy }, style: { ...fallback.style, ...local.style },
      featureDevices: { ...fallback.featureDevices, ...local.featureDevices },
      floating: { ...fallback.floating, ...local.floating },
      trust: local.trust ?? fallback.trust, crumbs: local.crumbs ?? fallback.crumbs,
      guide: local.guide ?? fallback.guide, guideDetails: local.guideDetails ?? fallback.guideDetails,
    },
    rows: layout.rows.map((row) => {
      const template = sharedRows.get(row.id);
      if (!template) return row;
      const responsive = Object.fromEntries(LOCATION_BREAKPOINTS.map((breakpoint) => [
        breakpoint, { ...template.style.responsive?.[breakpoint], ...row.style.responsive?.[breakpoint] },
      ]));
      return { ...row, heading: row.heading || template.heading, style: { ...template.style, ...row.style, responsive } };
    }),
  };
}

export function locationVideoId(value: unknown) {
  return editorialYoutubeId(value);
}

export function locationTokens(value: string, tokens: { service: string; location: string; city: string }) {
  return value.replace(/\{\{(service|location|city)\}\}/g, (_, key: keyof typeof tokens) => tokens[key]);
}

export const LOCATION_DRAFT_TEXT_FIELDS = {
  hero_heading: "heroHeading", hero_subheading: "heroSubheading", hero_badge_text: "heroBadgeText",
  hero_image_url: "heroImageUrl", hero_image_alt: "heroImageAlt", service_name: "serviceName",
  about_heading: "aboutHeading", about_para1: "aboutPara1", about_para2: "aboutPara2",
  availability: "availability", arrival_time: "arrival_time", warranty: "warranty",
  pricing_disclaimer: "pricingDisclaimer", seo_intro_heading: "seoIntroHeading",
  seo_intro_body: "seoIntroBody", seo_conclusion: "seoConclusion",
  meta_title: "metaTitle", meta_description: "metaDescription", meta_keywords: "metaKeywords", og_image_url: "ogImageUrl",
} as const;

export const LOCATION_DRAFT_LIST_FIELDS = {
  about_bullets: "aboutBullets", service_highlights: "serviceHighlights", why_choose_points: "whyChoosePoints",
  process_steps: "processSteps", faqs: "faqs", seo_sections: "seoSections",
} as const;

export const LOCATION_LIST_KEYS: Record<keyof typeof LOCATION_DRAFT_LIST_FIELDS, string[]> = {
  about_bullets: ["heading", "text"], service_highlights: ["title", "description"],
  why_choose_points: ["title", "desc", "icon"], process_steps: ["title", "desc", "step"],
  faqs: ["q", "a"], seo_sections: ["heading", "body"],
};

const locationListAliases: Record<string, string[]> = {
  q: ["question"], a: ["answer"], text: ["desc", "description"], description: ["text", "desc"],
  desc: ["description", "text"], body: ["text", "description"],
};

export function normalizeLocationPatch(value: unknown) {
  const raw = objectValue(value);
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(LOCATION_DRAFT_TEXT_FIELDS)) {
    if (typeof raw[key] === "string") patch[key] = textValue(raw[key], 7000);
  }
  for (const [key, fields] of Object.entries(LOCATION_LIST_KEYS)) {
    if (!Array.isArray(raw[key])) continue;
    patch[key] = arrayValue(raw[key], 80).map(objectValue).map((item) => Object.fromEntries(fields.map((field) => {
      const value = item[field] ?? locationListAliases[field]?.map((alias) => item[alias]).find((entry) => entry != null);
      return [field, textValue(typeof value === "number" && field === "step" ? String(value) : value)];
    }))).filter((item) => key === "faqs" ? item.q && item.a : !!item[fields[0]]);
  }
  if (raw.hero_image_meta && typeof raw.hero_image_meta === "object") {
    const meta = objectValue(raw.hero_image_meta);
    const percent = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(value, 100)) : 50;
    patch.hero_image_meta = {
      media_id: textValue(meta.media_id, 80) || null, title: textValue(meta.title, 220) || null,
      caption: textValue(meta.caption) || null, crop_mode: textValue(meta.crop_mode, 30) || "contain",
      crop_ratio: textValue(meta.crop_ratio, 30) || "auto",
      focal_x: percent(meta.focal_x), focal_y: percent(meta.focal_y),
      width: typeof meta.width === "number" ? meta.width : null, height: typeof meta.height === "number" ? meta.height : null,
    };
  }
  return patch;
}
