/** Channels an audiobook can be listened on. `mark` is the letter/glyph shown in the coloured tile. */
export const AUDIO_PLATFORMS = [
  { id: "spotify", label: "Spotify", color: "#1DB954", mark: "S" },
  { id: "audible", label: "Audible", color: "#F8991C", mark: "A" },
  { id: "apple", label: "Apple Books", color: "#1a1830", mark: "A" },
  { id: "youtube", label: "YouTube", color: "#FF0000", mark: "▶" },
  { id: "google", label: "Google Play Books", color: "#01875f", mark: "G" },
  { id: "boomplay", label: "Boomplay", color: "#0b5cff", mark: "B" },
  { id: "other", label: "Other", color: "#5f5b78", mark: "♪" },
] as const;

export type AudioPlatformId = (typeof AUDIO_PLATFORMS)[number]["id"];

export interface AudioLink {
  id?: string;
  platform: string;
  label?: string;
  url: string;
  sortOrder?: number;
}

export function platformInfo(id: string) {
  return AUDIO_PLATFORMS.find((p) => p.id === id) ?? AUDIO_PLATFORMS[AUDIO_PLATFORMS.length - 1];
}

/** Name shown to customers: the custom label for "Other", otherwise the platform name. */
export function audioLinkName(link: Pick<AudioLink, "platform" | "label">) {
  return link.platform === "other" ? link.label?.trim() || "Listen online" : platformInfo(link.platform).label;
}

export function isValidAudioUrl(url: string) {
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Validates and normalises links sent by the admin form.
 * Returns an error message, or the cleaned list ready for `createMany`.
 */
export function parseAudioLinks(input: unknown): { error: string } | { links: { platform: string; label: string; url: string; sortOrder: number }[] } {
  if (input === undefined || input === null) return { links: [] };
  if (!Array.isArray(input)) return { error: "Audiobook links must be a list" };
  const ids = new Set<string>(AUDIO_PLATFORMS.map((p) => p.id));
  const links = [];
  for (const [i, raw] of input.entries()) {
    const l = raw as AudioLink;
    const url = String(l?.url ?? "").trim();
    const platform = String(l?.platform ?? "");
    if (!url) continue; // ignore empty rows the admin left behind
    if (!ids.has(platform)) return { error: `Audiobook link ${i + 1}: choose a channel` };
    if (!isValidAudioUrl(url)) return { error: `Audiobook link ${i + 1}: enter a full web address starting with https://` };
    const label = String(l?.label ?? "").trim().slice(0, 60);
    if (platform === "other" && !label) return { error: `Audiobook link ${i + 1}: give the channel a name` };
    links.push({ platform, label: platform === "other" ? label : "", url, sortOrder: links.length });
  }
  return { links };
}
