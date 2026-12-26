export const EDITORIAL_ICONS = [
  "Info", "CheckCircle", "AlertTriangle", "BatteryCharging", "Bike", "Car", "Clock", "CloudRain",
  "Gauge", "IndianRupee", "ListChecks", "MapPin", "Phone", "Shield", "Sparkles", "Star",
  "Sun", "Thermometer", "Truck", "Wrench", "Zap",
] as const;

export const TABLE_PRESETS = {
  slate: "#0f172a", blue: "#1d4ed8", green: "#166534", amber: "#fbbf24", red: "#991b1b",
} as const;

export const MAX_TABLE_COLUMNS = 12;
export const MAX_TABLE_ROWS = 80;

export function editorialRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function editorialColor(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

export function editorialContrast(color: string) {
  const channels = [1, 3, 5].map((position) => {
    const channel = Number.parseInt(color.slice(position, position + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

export function readTableDesign(value: unknown) {
  const settings = editorialRecord(value);
  const theme = typeof settings.theme === "string" && Object.hasOwn(TABLE_PRESETS, settings.theme)
    ? settings.theme as keyof typeof TABLE_PRESETS : undefined;
  return {
    theme,
    headerColor: editorialColor(settings.headerColor) ?? (theme ? TABLE_PRESETS[theme] : undefined),
    rowColor: editorialColor(settings.rowColor),
    alternateColor: editorialColor(settings.alternateColor),
    borderColor: editorialColor(settings.borderColor),
    striped: settings.striped !== false,
    compact: settings.compact === true,
    rowHeaders: settings.rowHeaders === true,
  };
}

export function readTableMatrix(block: Record<string, unknown>, minimumColumns = 0) {
  const comparison = block.type === "comparison";
  const headers = Array.isArray(block.headers) ? block.headers.map(String) : [];
  const inputRows = Array.isArray(block.rows) ? block.rows : [];
  const rows = inputRows.map((value) => {
    if (!comparison) return Array.isArray(value) ? value.map(String) : [];
    const row = editorialRecord(value);
    return [String(row.label ?? ""), ...(Array.isArray(row.values) ? row.values.map(String) : [])];
  });
  if (comparison) headers.unshift(String(block.featureHeading || "Feature"));
  const width = rows.reduce((max, row) => Math.max(max, row.length), Math.max(minimumColumns, headers.length));
  return {
    headers: Array.from({ length: width }, (_, index) => headers[index] ?? ""),
    rows: rows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? "")),
  };
}

export function writeTableMatrix(type: unknown, headers: string[], rows: string[][]) {
  if (type === "comparison") {
    return { featureHeading: headers[0], headers: headers.slice(1), rows: rows.map(([label, ...values]) => ({ label, values })) };
  }
  return { headers, rows };
}

export function editorialYoutubeId(value: unknown) {
  if (typeof value !== "string") return "";
  const input = value.trim();
  const validId = /^[A-Za-z0-9_-]{11}$/;
  if (validId.test(input)) return input;
  try {
    const url = new URL(input);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    const host = url.hostname.replace(/^www\./, "");
    const id = host === "youtu.be" ? url.pathname.match(/^\/([\w-]+)\/?$/)?.[1]
      : ["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)
        ? url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)\/?$/)?.[1]
        : null;
    return id && validId.test(id) ? id : "";
  } catch { return ""; }
}

export function normalizeBreadcrumbItems(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap((item) => {
    const entry = editorialRecord(item);
    const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 120) : "";
    const url = typeof entry.url === "string" ? entry.url.trim().slice(0, 500) : "";
    if (!name || (url && (!/^\/(?!\/)[^\s\\?#]*$/.test(url) || /[\u0000-\u001f\u007f]/.test(url)))) return [];
    return [{ name, url }];
  });
}

export function hasEditorialBooking(value: unknown) {
  return Array.isArray(value) && value.some((entry) => editorialRecord(entry).type === "booking_form");
}

export const MAX_EDITORIAL_SECTION_BLOCKS = 80;

export function readEditorialBlocks(value: unknown) {
  return Array.isArray(value) ? value.slice(0, MAX_EDITORIAL_SECTION_BLOCKS).map(editorialRecord).filter((block) => typeof block.type === "string") : [];
}

export const MAX_EDITORIAL_BUTTONS = 6;

export function editorialHeadingLevel(value: unknown, minimum: number) {
  const level = Number(value);
  return Math.min(6, Math.max(minimum, Number.isInteger(level) && level >= 1 ? level : 2));
}

export function editorialOutline(blocks: unknown[], minimum: number, prefix: string) {
  const used = new Set<string>();
  return blocks.flatMap((block, index) => {
    const item = editorialRecord(block);
    const label = typeof item.content === "string" ? item.content.trim() : "";
    if (item.type !== "heading" || !label) return [];
    const slug = label.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .slice(0, 75).replace(/^-+|-+$/g, "") || "section";
    const base = prefix + "-" + slug;
    let id = base;
    for (let suffix = 2; used.has(id); suffix++) id = base + "-" + suffix;
    used.add(id);
    return [{ id, index, label, level: editorialHeadingLevel(item.level, minimum) }];
  });
}

export function readEditorialButtons(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_EDITORIAL_BUTTONS).map((value) => {
    const row = editorialRecord(value);
    return {
      label: typeof row.label === "string" ? row.label.slice(0, 90) : "",
      href: typeof row.href === "string" ? row.href.slice(0, 500) : "",
      variant: row.variant === "secondary" ? "secondary" as const : "primary" as const,
    };
  });
}
