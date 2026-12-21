import { describe, expect, it } from "vitest";
import { readVidCoreProgress, vidCoreMediaId, vidCoreUrl } from "./vidcore";

describe("VidCore playback", () => {
  it("prefers a known TMDB ID and accepts IMDb IDs", () => {
    expect(vidCoreMediaId({ id: "tt1234567", tmdb_id: "123" })).toBe("123");
    expect(vidCoreMediaId({ id: "tt1234567" })).toBe("tt1234567");
    expect(vidCoreMediaId({ id: "internal-123" })).toBeNull();
  });

  it("builds movie and episode URLs from validated identifiers", () => {
    expect(vidCoreUrl("movie", "tt1234567")).toContain("https://vidcore.io/movie/tt1234567?");
    expect(vidCoreUrl("series", "1399", { season: 2, episode: 3 }, 45)).toContain("https://vidcore.io/tv/1399/2/3?");
    expect(vidCoreUrl("series", "1399")).toBeNull();
    expect(vidCoreUrl("series", "1399", { season: 0, episode: 1 })).toBeNull();
    expect(vidCoreUrl("movie", "not-an-id")).toBeNull();
  });

  it("reads documented progress events and ignores unrelated data", () => {
    expect(readVidCoreProgress({ type: "timeupdate", data: { currentTime: 42, duration: 100 } })).toEqual({ positionSeconds: 42, durationSeconds: 100 });
    expect(readVidCoreProgress({ type: "PLAYER_EVENT", data: { event: "ended", currentTime: 100, duration: 100 } })).toEqual({ positionSeconds: 100, durationSeconds: 100, completed: true });
    expect(readVidCoreProgress({ type: "play", data: {} })).toBeNull();
    expect(readVidCoreProgress({ type: "timeupdate", data: { currentTime: NaN } })).toBeNull();
  });
});
