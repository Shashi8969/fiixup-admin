import { readEditorialBlocks } from "./editorial-blocks";

export const PAGE_LAYOUT_GROUP = "page_compositions";
export const PAGE_TEMPLATE_GROUP = "page_composition_templates";
export const MAX_PAGE_BLOCKS = 65;
export const MAX_SECTION_SOURCES = 5;
export const BUILDER_DEVICES = ["phone", "tablet", "desktop"] as const;
export const BUILDER_WIDTHS = { standard: "Standard", narrow: "Narrow" } as const;
export const BUILDER_SPACING = { compact: "Compact", roomy: "Roomy" } as const;

export const PORTABLE_BLOCKS = {
  text: "Text section",
  coverage: "City coverage",
  booking: "Booking form",
  brands: "Vehicle brand logos",
  callout: "Call to action",
  editorial: "Rich content blocks",
} as const;

export type PortableBlock = keyof typeof PORTABLE_BLOCKS;
export type NativeSection = { id: string; label: string; fixed?: boolean; reusable?: boolean };
export type PageBlock = {
  id: string;
  kind: "native" | "reference" | PortableBlock;
  sourcePath?: string;
  sourceId?: string;
  heading?: string;
  text?: string;
  background?: string;
  headingColor?: string;
  href?: string;
  linkText?: string;
  hidden?: boolean;
  hiddenDevices?: (typeof BUILDER_DEVICES)[number][];
  width?: keyof typeof BUILDER_WIDTHS;
  spacing?: keyof typeof BUILDER_SPACING;
  editorialBlocks?: Record<string, unknown>[];
};
export type PageComposition = { title: string; description: string; index: boolean; blocks: PageBlock[] };

export const EMPTY_COMPOSITION: PageComposition = { title: "", description: "", index: false, blocks: [] };

const SEGMENT = "[a-z0-9]+(?:-[a-z0-9]+)*";
const PUBLIC_PATH = new RegExp(`^/(?:${SEGMENT}(?:/${SEGMENT}){0,2})?$`);
const BLOCK_ID = new RegExp(`^${SEGMENT}$`);
const PRIVATE_PREFIX = new Set(["api", "admin-preview", "debug", "_next", "about-new", "contact-new"]);

export function compositionPath(value: unknown) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("//")) return "";
  const path = trimmed.replace(/\/$/, "") || "/";
  return path.length <= 160 && PUBLIC_PATH.test(path) && !PRIVATE_PREFIX.has(path.split("/")[1]) ? path : "";
}

export function isCustomPage(path: string) {
  return /^\/pages\/[^/]+$/.test(path);
}

export function pageCompositionKey(path: string) {
  return `compose:${path}`;
}

export function pageRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function pageText(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function color(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

function actionHref(value: unknown) {
  const href = pageText(value, 500);
  if (/^\/(?!\/)[^\\\s]*$/.test(href) || /^#[\w-]+$/.test(href) || /^tel:\+?[\d-]+$/.test(href)) return href;
  const url = URL.parse(href);
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
}

export function readPageComposition(value: unknown): PageComposition {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return EMPTY_COMPOSITION; }
  }
  const data = pageRecord(value);
  const ids = new Set<string>();
  const sources = new Set<string>();
  const references = new Set<string>();
  const blocks: PageBlock[] = [];
  for (const input of Array.isArray(data.blocks) ? data.blocks.slice(0, MAX_PAGE_BLOCKS) : []) {
    const raw = pageRecord(input);
    const id = pageText(raw.id, 80);
    const kind = pageText(raw.kind, 24) as PageBlock["kind"];
    if (!BLOCK_ID.test(id) || ids.has(id) || (kind !== "native" && kind !== "reference" && !Object.hasOwn(PORTABLE_BLOCKS, kind))) continue;
    const block: PageBlock = {
      id, kind, hidden: raw.hidden === true,
      heading: pageText(raw.heading, 180), text: pageText(raw.text, 3600),
      background: color(raw.background), headingColor: color(raw.headingColor),
    };
    if (Array.isArray(raw.hiddenDevices)) {
      const devices: unknown[] = raw.hiddenDevices;
      const selected = BUILDER_DEVICES.filter((device) => devices.includes(device));
      if (selected.length) block.hiddenDevices = selected;
    }
    if (raw.width === "standard" || raw.width === "narrow") block.width = raw.width;
    if (raw.spacing === "compact" || raw.spacing === "roomy") block.spacing = raw.spacing;
    if (kind === "callout") {
      block.href = actionHref(raw.href);
      block.linkText = pageText(raw.linkText, 75);
    }
    if (kind === "editorial") block.editorialBlocks = readEditorialBlocks(raw.editorialBlocks);
    if (kind === "reference") {
      const sourcePath = compositionPath(raw.sourcePath);
      const sourceId = pageText(raw.sourceId, 80);
      const identity = `${sourcePath}:${sourceId}`;
      if (!sourcePath || isCustomPage(sourcePath) || !BLOCK_ID.test(sourceId) || references.has(identity)) continue;
      if (!sources.has(sourcePath) && sources.size >= MAX_SECTION_SOURCES) continue;
      block.sourcePath = sourcePath;
      block.sourceId = sourceId;
      references.add(identity);
      sources.add(sourcePath);
    }
    blocks.push(block);
    ids.add(id);
  }
  return { title: pageText(data.title, 150), description: pageText(data.description, 360), index: data.index === true, blocks };
}

export function resolvePageBlocks(sections: NativeSection[], composition: PageComposition) {
  const native = new Map(sections.map((section) => [section.id, section]));
  const fixed = sections.filter((section) => section.fixed);
  const fixedIds = new Set(fixed.map((section) => section.id));
  const seen = new Set<string>();
  const ordered: PageBlock[] = [];
  for (const block of composition.blocks) {
    if (block.kind === "native" && (!native.has(block.id) || fixedIds.has(block.id))) continue;
    ordered.push(block);
    seen.add(block.id);
  }
  const fixedSettings = new Map(composition.blocks.filter((block) => block.kind === "native").map((block) => [block.id, block]));
  return [
    ...fixed.map(({ id }): PageBlock => ({ id, kind: "native", ...fixedSettings.get(id), hidden: false, hiddenDevices: undefined })),
    ...ordered,
    ...sections.filter(({ id }) => !fixedIds.has(id) && !seen.has(id)).map(({ id }): PageBlock => ({ id, kind: "native" })),
  ];
}

export function isPageBlockVisible(block: PageBlock) {
  return !block.hidden && !BUILDER_DEVICES.every((device) => block.hiddenDevices?.includes(device));
}

