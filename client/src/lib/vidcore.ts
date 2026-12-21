import { isImdbId } from "@shared/validation";
import type { MediaItem, MediaKind } from "./stremio";

export const VIDCORE_ORIGIN = "https://vidcore.io";

export function vidCoreMediaId(item: Pick<MediaItem, "tmdb_id" | "tmdbId" | "imdb_id" | "id">): string | null {
  const tmdb = String(item.tmdb_id || item.tmdbId || "").trim();
  if (/^[1-9]\d*$/.test(tmdb)) return tmdb;
  const imdb = String(item.imdb_id || item.id || "").trim();
  return isImdbId(imdb) ? imdb : null;
}

export function vidCoreUrl(kind: MediaKind, id: string | null, episode?: { season: number; episode: number }, startAt?: number): string | null {
  if (!id || (!/^[1-9]\d*$/.test(id) && !isImdbId(id))) return null;
  if (kind === "series" && (!episode || !Number.isInteger(episode.season) || episode.season < 1 || !Number.isInteger(episode.episode) || episode.episode < 1)) return null;
  const path = kind === "movie" ? `/movie/${id}` : `/tv/${id}/${episode!.season}/${episode!.episode}`;
  const options = new URLSearchParams({ theme: "8B5CF6", hideServer: "true" });
  if (startAt && Number.isFinite(startAt) && startAt > 0) options.set("startAt", String(Math.floor(startAt)));
  return `${VIDCORE_ORIGIN}${path}?${options}`;
}

export type PlayerProgress = { positionSeconds?: number; durationSeconds?: number; completed?: boolean };

// VidCore documents both direct events and the PLAYER_EVENT envelope.
export function readVidCoreProgress(payload: unknown): PlayerProgress | null {
  if (!payload || typeof payload !== "object") return null;
  const message = payload as Record<string, unknown>;
  const data = message.data && typeof message.data === "object" ? message.data as Record<string, unknown> : {};
  const event = message.type === "PLAYER_EVENT" ? data.event : message.type;
  if (event !== "timeupdate" && event !== "seeked" && event !== "ended") return null;
  const positionSeconds = typeof data.currentTime === "number" && Number.isFinite(data.currentTime) && data.currentTime >= 0 ? data.currentTime : undefined;
  const durationSeconds = typeof data.duration === "number" && Number.isFinite(data.duration) && data.duration > 0 ? data.duration : undefined;
  if (positionSeconds === undefined && durationSeconds === undefined && event !== "ended") return null;
  return { positionSeconds, durationSeconds, ...(event === "ended" ? { completed: true } : {}) };
}
