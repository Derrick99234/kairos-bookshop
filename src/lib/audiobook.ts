/**
 * Channels an audiobook can be listened on. `mark` is the short glyph shown in the coloured tile.
 * Ids are stored on each link, so never change an existing id; add new ones instead.
 */
export const AUDIO_PLATFORMS = [
  { id: "youtube", label: "YouTube", color: "#FF0000", mark: "▶" },
  { id: "spotify", label: "Spotify", color: "#1DB954", mark: "S" },
  { id: "apple-podcasts", label: "Apple Podcasts", color: "#872EC4", mark: "AP" },
  { id: "audible", label: "Amazon Music and Audible", color: "#E8850C", mark: "A" },
  { id: "pocket-casts", label: "Pocket Casts", color: "#F43E37", mark: "PC" },
  { id: "podcast-addict", label: "Podcast Addict", color: "#E06A12", mark: "PA" },
  { id: "deezer", label: "Deezer", color: "#A238FF", mark: "D" },
  { id: "player-fm", label: "Player FM", color: "#D6332E", mark: "FM" },
  { id: "iheartradio", label: "iHeartRadio", color: "#C6002B", mark: "iH" },
  { id: "pandora", label: "Pandora", color: "#224099", mark: "P" },
  { id: "anghami", label: "Anghami", color: "#7B2FBF", mark: "An" },
  { id: "overcast", label: "Overcast", color: "#E8700A", mark: "O" },
  { id: "castro", label: "Castro", color: "#00995A", mark: "C" },
  { id: "castbox", label: "Castbox", color: "#F55B23", mark: "CB" },
  { id: "goodpods", label: "Goodpods", color: "#232323", mark: "G" },
  { id: "metacast", label: "Metacast", color: "#4F46E5", mark: "M" },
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
