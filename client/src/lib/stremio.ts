export type MediaKind = "movie" | "series";

import { isImdbId } from "@shared/validation";

export type CastMember = {
  name: string;
  character?: string;
  photo?: string;
};

export type MediaLink = {
  name?: string;
  category?: string;
  url?: string;
};

export type MediaItem = {
  id: string;
  imdb_id?: string;
  tmdb_id?: string;
  tmdbId?: string;
  name: string;
  type?: MediaKind;
  poster?: string;
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  year?: number | string;
  runtime?: string;
  genres?: string[];
  genre?: string[];
  country?: string;
  originalLanguage?: string;
  originalTitle?: string;
  releaseDate?: string;
  director?: string[];
  trailerKey?: string;
  originCountry?: string[];
  inProduction?: boolean;
  status?: string;
  imdbRating?: string;
  boxOfficeRank?: number;
  boxOfficeGross?: number;
  boxOfficeDates?: string;
  boxOfficeCountry?: string;
  boxOfficeNew?: boolean;
  cast?: Array<CastMember | string>;
  links?: MediaLink[];
  videos?: Episode[];
};

export type Episode = {
  id: string;
  season: number;
  episode: number;
  title?: string;
  description?: string;
  thumbnail?: string;
  released?: string;
};

export type WatchHistoryEntry = {
  id: string;
  kind: MediaKind;
  name: string;
  poster?: string;
  background?: string;
  releaseInfo?: string;
  year?: number | string;
  imdbRating?: string;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  positionSeconds?: number;
  durationSeconds?: number;
  completed?: boolean;
  updatedAt: number;
};

const WATCH_HISTORY_KEY = "mw-watch-history";

const CINEMETA_URL = "https://v3-cinemeta.strem.io";
const BOX_OFFICE_URL = "https://filmgrail.com/embed/box-office/united-states.json";
const TRANSLATION_CACHE_KEY = "mw-arabic-translation-cache";
const translationCache = new Map<string, string>();
try {
  const stored = JSON.parse(localStorage.getItem(TRANSLATION_CACHE_KEY) || "{}") as Record<string, string>;
  Object.entries(stored).forEach(([source, translated]) => translationCache.set(source, translated));
} catch { /* start with an empty translation cache */ }
const castPhotoCache = new Map<string, string | undefined>();
const catalogCache = new Map<string, { expiresAt: number; value: MediaItem[] }>();
const metaCache = new Map<string, { expiresAt: number; value: Promise<MediaItem> }>();
let boxOfficeCache: { expiresAt: number; value: MediaItem[] } | undefined;
const CATALOG_CACHE_TTL = 90_000;

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${CINEMETA_URL}${path}`, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error("تعذر الوصول إلى كتالوج المحتوى الآن.");
  return response.json() as Promise<T>;
}

function normalizeCatalogItem(item: MediaItem): MediaItem {
  const normalizedId = String(item.imdb_id || item.id || "");
  const genres = item.genres?.length ? item.genres : item.genre;
  return {
    ...item,
    id: normalizedId,
    imdb_id: item.imdb_id || (normalizedId.startsWith("tt") ? normalizedId : undefined),
    genres,
  };
}

export function isUsableMediaItem(item?: Partial<MediaItem>): item is MediaItem {
  return Boolean(item?.name?.trim() && (item.imdb_id || item.id) && imageUrl(item.poster));
}

export async function getCatalog(kind: MediaKind, options: { skip?: number; genre?: string; catalog?: "top" | "year" | "imdbRating" } = {}): Promise<MediaItem[]> {
  const catalog = options.catalog || "top";
  const extras = [
    options.genre ? `genre=${encodeURIComponent(options.genre)}` : "",
    options.skip ? `skip=${options.skip}` : "",
  ].filter(Boolean);
  const cacheKey = `catalog:${kind}:${catalog}:${extras.join("&")}`;
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const data = await request<{ metas?: MediaItem[] }>(`/catalog/${kind}/${catalog}${extras.length ? `/${extras.join("&")}` : ""}.json`);
  const value = (data.metas ?? []).map(normalizeCatalogItem).filter(isUsableMediaItem);
  catalogCache.set(cacheKey, { expiresAt: Date.now() + CATALOG_CACHE_TTL, value });
  return value;
}

type BoxOfficeChart = {
  dates?: string;
  name?: string;
  rows?: Array<{ rank: number; title: string; gross: number; new?: boolean }>;
};

function comparableTitle(value: string) {
  return value.toLowerCase().replace(/\s*\([^)]*anniversary[^)]*\)/gi, " ").replace(/[^a-z0-9]+/g, " ").trim();
}

export async function getBoxOfficeCatalog(): Promise<MediaItem[]> {
  if (boxOfficeCache && boxOfficeCache.expiresAt > Date.now()) return boxOfficeCache.value;
  const response = await fetch(BOX_OFFICE_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error("تعذر الوصول إلى قائمة شباك التذاكر الآن.");
  const chart = await response.json() as BoxOfficeChart;
  const rows = (chart.rows || []).slice(0, 10);
  const items = await Promise.all(rows.map(async (row) => {
    const candidates = await searchCatalog("movie", row.title).catch(() => []);
    const wanted = comparableTitle(row.title);
    const match = candidates.find((candidate) => comparableTitle(candidate.name) === wanted)
      || candidates.find((candidate) => comparableTitle(candidate.name).startsWith(wanted));
    if (!match) return null;

    const id = match.imdb_id || match.id;
    const details = await request<{ meta?: MediaItem }>(`/meta/movie/${encodeURIComponent(id)}.json`).catch(() => ({ meta: undefined }));
    return normalizeCatalogItem({
      ...match,
      ...details.meta,
      type: "movie",
      boxOfficeRank: Number(row.rank),
      boxOfficeGross: Number(row.gross),
      boxOfficeDates: chart.dates || "",
      boxOfficeCountry: chart.name || "United States and Canada",
      boxOfficeNew: Boolean(row.new),
    });
  }));
  const value = items.filter((item): item is MediaItem => item !== null);
  if (value.length === 10) boxOfficeCache = { expiresAt: Date.now() + 60 * 60_000, value };
  return value;
}

export async function searchCatalog(kind: MediaKind, query: string): Promise<MediaItem[]> {
  const encoded = encodeURIComponent(query.trim());
  if (!encoded) return [];
  const cacheKey = `search:${kind}:${query.trim().toLowerCase()}`;
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const data = await request<{ metas?: MediaItem[] }>(`/catalog/${kind}/top/search=${encoded}.json`);
  const value = (data.metas ?? []).map(normalizeCatalogItem).filter(isUsableMediaItem);
  catalogCache.set(cacheKey, { expiresAt: Date.now() + CATALOG_CACHE_TTL, value });
  return value;
}

export async function getKDramaCatalog(): Promise<MediaItem[]> {
  const queries = ["Korean drama", "K-drama", "Korean series", "Korean", "Squid Game", "The Glory", "Moving"];
  const batches = await Promise.all(queries.map((query) => searchCatalog("series", query).catch(() => [])));
  const seen = new Set<string>();
  const candidates: MediaItem[] = [];
  for (const batch of batches) {
    for (const item of batch) {
      const key = item.imdb_id || item.id;
      if (!seen.has(key) && item.type === "series" && isUsableMediaItem(item)) {
        seen.add(key);
        candidates.push(item);
      }
    }
  }

  const enriched = await Promise.all(candidates.slice(0, 28).map(async (item) => {
    try {
      return { ...item, ...await getMeta("series", item.imdb_id || item.id) };
    } catch {
      return item;
    }
  }));
  return enriched.filter((item) => {
    const country = `${item.country || ""} ${(item.originCountry || []).join(" ")}`;
    return isUsableMediaItem(item) && (item.originalLanguage === "ko" || /south korea|korea|\bkr\b/i.test(country));
  }).slice(0, 14);
}

export async function getAnimeCatalog(): Promise<MediaItem[]> {
  const animationCatalog = await getCatalog("series", { genre: "Animation" }).catch(() => []);
  const candidates = animationCatalog.filter((item) => item.type === "series" && item.genres?.some((genre) => genre.toLowerCase() === "animation")).slice(0, 24);
  const enriched = await Promise.all(candidates.map(async (item) => {
    if (item.country || item.originalLanguage || item.originCountry?.length) return item;
    return getMeta("series", item.imdb_id || item.id).catch(() => item);
  }));
  return enriched.filter((item) => isUsableMediaItem(item) && (item.originalLanguage === "ja" || /japan|\bjp\b/i.test(`${item.country || ""} ${(item.originCountry || []).join(" ")}`))).slice(0, 20);
}

async function getTmdbMeta(kind: MediaKind, imdbId: string): Promise<Partial<MediaItem> | null> {
  try {
    const response = await fetch(`/api/tmdb/${kind}/${encodeURIComponent(imdbId)}`, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) return null;
    const payload = await response.json() as { title?: Partial<MediaItem> };
    return payload.title || null;
  } catch {
    return null;
  }
}

export async function getMeta(kind: MediaKind, id: string): Promise<MediaItem> {
  const [metaId] = decodeURIComponent(id).split(":");
  const key = `${kind}:${metaId}`;
  const cached = metaCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = fetchMeta(kind, metaId).catch((error) => {
    metaCache.delete(key);
    throw error;
  });
  metaCache.set(key, { expiresAt: Date.now() + 300_000, value });
  return value;
}

async function fetchMeta(kind: MediaKind, metaId: string): Promise<MediaItem> {
  const [data, tmdb] = await Promise.all([
    request<{ meta?: MediaItem }>(`/meta/${kind}/${metaId}.json`).catch(() => ({ meta: undefined })),
    getTmdbMeta(kind, metaId),
  ]);
  const cinemeta = data?.meta;
  if (!cinemeta && !tmdb) throw new Error("لم يتم العثور على بيانات هذا العنوان.");
  if (!tmdb) return cinemeta as MediaItem;
  return {
    ...cinemeta,
    ...tmdb,
    id: cinemeta?.id || tmdb.id || metaId,
    name: cinemeta?.name || tmdb.name || metaId,
    imdb_id: cinemeta?.imdb_id || tmdb.imdb_id || (metaId.startsWith("tt") ? metaId : undefined),
    type: cinemeta?.type || kind,
    videos: cinemeta?.videos,
    cast: tmdb.cast?.length ? tmdb.cast : cinemeta?.cast,
    genres: tmdb.genres?.length ? tmdb.genres : cinemeta?.genres,
  };
}

function translationChunks(text: string) {
  const chunks: string[] = [];
  let chunk = "";
  for (const word of text.trim().split(/\s+/)) {
    const candidate = chunk ? `${chunk} ${word}` : word;
    if (chunk && new TextEncoder().encode(candidate).length > 420) {
      chunks.push(chunk);
      chunk = word;
    } else {
      chunk = candidate;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function persistTranslation(cacheKey: string, translated: string) {
  translationCache.set(cacheKey, translated);
  while (translationCache.size > 150) translationCache.delete(translationCache.keys().next().value as string);
  try {
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(Object.fromEntries(translationCache)));
  } catch { /* keep the in-memory translation when storage is unavailable */ }
}

export async function translateText(text: string, target: "ar" | "en"): Promise<string> {
  const source = text.trim();
  if (!source || target !== "ar" || /[\u0600-\u06ff]/.test(source)) return text;
  const cacheKey = `${target}:${source}`;
  const cached = translationCache.get(cacheKey);
  if (cached) return cached;
  try {
    const chunks = await Promise.all(translationChunks(source).map(async (chunk) => {
      const params = new URLSearchParams({ q: chunk, langpair: `en|${target}` });
      const response = await fetch(`https://api.mymemory.translated.net/get?${params}`, { signal: AbortSignal.timeout(8_000) });
      if (!response.ok) throw new Error("Translation unavailable");
      const payload = await response.json() as { responseStatus?: number; quotaFinished?: boolean; responseData?: { translatedText?: string } };
      const translated = payload.responseData?.translatedText?.trim();
      if (payload.responseStatus !== 200 || payload.quotaFinished || !translated || /MYMEMORY WARNING/i.test(translated)) throw new Error("Translation unavailable");
      return translated;
    }));
    const translated = chunks.join(" ").trim();
    if (translated) {
      persistTranslation(cacheKey, translated);
      return translated;
    }
  } catch { /* leave the source text visible if translation is unavailable */ }
  return text;
}

async function wikipediaPhoto(name: string): Promise<string | undefined> {
  const cached = castPhotoCache.get(name);
  if (cached !== undefined || castPhotoCache.has(name)) return cached;
  try {
    const endpoint = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=pageimages&piprop=thumbnail&pithumbsize=320&titles=${encodeURIComponent(name)}`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) return undefined;
    const payload = await response.json() as { query?: { pages?: Record<string, { thumbnail?: { source?: string } }> } };
    const page = Object.values(payload.query?.pages || {})[0];
    const photo = page?.thumbnail?.source;
    castPhotoCache.set(name, photo);
    return photo;
  } catch {
    castPhotoCache.set(name, undefined);
    return undefined;
  }
}

export async function getFullCast(imdbId: string): Promise<CastMember[]> {
  const normalizedId = imdbId.trim();
  if (!isImdbId(normalizedId)) return [];
  try {
    const response = await fetch(`/api/cast/${encodeURIComponent(normalizedId)}`);
    if (!response.ok) return [];
    const payload = await response.json() as { cast?: CastMember[] };
    return Array.isArray(payload.cast) ? payload.cast : [];
  } catch {
    return [];
  }
}

export async function enrichCastWithPhotos(cast: Array<CastMember | string>): Promise<CastMember[]> {
  return Promise.all(cast.slice(0, 24).map(async (entry) => {
    const member = typeof entry === "string" ? { name: entry } : entry;
    if (member.photo) return member;
    const photo = await wikipediaPhoto(member.name);
    return photo ? { ...member, photo } : member;
  }));
}

export function detailPath(item: MediaItem, fallbackKind: MediaKind = "movie"): string {
  const kind = item.type === "series" ? "series" : fallbackKind;
  const id = item.imdb_id || item.id;
  return `/title/${kind}/${encodeURIComponent(id)}`;
}

export function mediaPath(item: MediaItem, fallbackKind: MediaKind = "movie"): string {
  const kind = item.type === "series" ? "series" : fallbackKind;
  const id = item.imdb_id || item.id;
  return `/watch/${kind}/${encodeURIComponent(id)}`;
}

const FAVORITES_KEY = "mw-favorites";

export function readFavorites(): MediaItem[] {
  try {
    const value = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function toggleFavorite(item: MediaItem, kind: MediaKind) {
  const current = readFavorites();
  const id = item.imdb_id || item.id;
  const matches = (value: MediaItem) => (value.imdb_id || value.id) === id && value.type === kind;
  const next = current.some(matches) ? current.filter((value) => !matches(value)) : [{ ...item, type: kind }, ...current];
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("mw-favorites-change"));
}

export function imageUrl(value?: string): string | undefined {
  if (!value) return undefined;
  return value.startsWith("http") ? value : undefined;
}

export function logoCandidates(item: MediaItem): string[] {
  const id = item.imdb_id || item.id;
  const candidates = [
    imageUrl(item.logo),
    id ? `https://images.metahub.space/logo/large/${id}/img` : undefined,
    id ? `https://images.metahub.space/logo/medium/${id}/img` : undefined,
    id ? `https://images.metahub.space/logo/small/${id}/img` : undefined,
  ].filter((value): value is string => Boolean(value));
  return Array.from(new Set(candidates));
}

export function logoUrl(item: MediaItem, size: "small" | "medium" | "large" = "medium"): string | undefined {
  return logoCandidates(item).find((value) => value.includes(`/logo/${size}/`)) || logoCandidates(item)[0];
}

export function readWatchHistory(): WatchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(WATCH_HISTORY_KEY);
    const entries = raw ? JSON.parse(raw) as WatchHistoryEntry[] : [];
    return Array.isArray(entries) ? entries.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

function writeWatchHistory(entries: WatchHistoryEntry[]) {
  localStorage.setItem(WATCH_HISTORY_KEY, JSON.stringify(entries.slice(0, 100)));
  window.dispatchEvent(new CustomEvent("mw-watch-history-change"));
}

export function recordWatchHistory(item: MediaItem, kind: MediaKind, episode?: Episode) {
  const id = item.imdb_id || item.id;
  const current = readWatchHistory();
  const previous = current.find((value) => value.id === id && value.kind === kind && value.season === episode?.season && value.episode === episode?.episode);
  const entry: WatchHistoryEntry = {
    id,
    kind,
    name: item.name,
    poster: item.poster,
    background: item.background,
    releaseInfo: item.releaseInfo,
    year: item.year,
    imdbRating: item.imdbRating,
    season: episode?.season,
    episode: episode?.episode,
    episodeTitle: episode?.title,
    positionSeconds: previous?.positionSeconds,
    durationSeconds: previous?.durationSeconds,
    completed: previous?.completed,
    updatedAt: Date.now(),
  };
  writeWatchHistory([entry, ...current.filter((value) => !(value.id === id && value.kind === kind && value.season === episode?.season && value.episode === episode?.episode))]);
}

export function updateWatchProgress(item: MediaItem, kind: MediaKind, progress: { positionSeconds?: number; durationSeconds?: number; completed?: boolean }, episode?: Episode) {
  const id = item.imdb_id || item.id;
  const current = readWatchHistory();
  const index = current.findIndex((value) => value.id === id && value.kind === kind && value.season === episode?.season && value.episode === episode?.episode);
  if (index < 0) {
    recordWatchHistory(item, kind, episode);
    return updateWatchProgress(item, kind, progress, episode);
  }
  const existing = current[index];
  const positionSeconds = Number.isFinite(progress.positionSeconds) ? Math.max(0, progress.positionSeconds as number) : existing.positionSeconds;
  const durationSeconds = Number.isFinite(progress.durationSeconds) ? Math.max(0, progress.durationSeconds as number) : existing.durationSeconds;
  const completed = progress.completed ?? (durationSeconds && positionSeconds ? positionSeconds / durationSeconds >= 0.95 : existing.completed);
  current[index] = { ...existing, positionSeconds, durationSeconds, completed, updatedAt: Date.now() };
  writeWatchHistory(current);
}

export function removeWatchHistory(id: string, kind?: MediaKind, episode?: { season?: number; episode?: number }) {
  writeWatchHistory(readWatchHistory().filter((entry) => {
    if (entry.id !== id || (kind && entry.kind !== kind)) return true;
    return episode ? entry.season !== episode.season || entry.episode !== episode.episode : false;
  }));
}

export function clearWatchHistory() {
  writeWatchHistory([]);
}

export function backdropUrl(item: MediaItem, size: "medium" | "large" = "medium"): string | undefined {
  const direct = imageUrl(item.background);
  if (direct) return direct;
  const id = item.imdb_id || item.id;
  if (id) return `https://images.metahub.space/background/${size}/${id}/img`;
  return imageUrl(item.poster);
}
