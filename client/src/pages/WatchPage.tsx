import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Film, RotateCcw } from "lucide-react";
import { Link, useLocation, useParams } from "wouter";
import SiteHeader from "@/components/SiteHeader";
import { useLocale } from "@/contexts/LocaleContext";
import { useLocalizedDescription } from "@/hooks/useLocalizedDescription";
import { getMeta, imageUrl, readWatchHistory, recordWatchHistory, updateWatchProgress, type Episode, type MediaItem, type MediaKind } from "@/lib/stremio";
import { readVidCoreProgress, VIDCORE_ORIGIN, vidCoreMediaId, vidCoreUrl } from "@/lib/vidcore";

export default function WatchPage() {
  const { kind, id } = useParams<{ kind: MediaKind; id: string }>();
  const [, navigate] = useLocation();
  const { dir, t } = useLocale();
  const [baseId, seasonParam, episodeParam] = decodeURIComponent(id || "").split(":");
  const [meta, setMeta] = useState<MediaItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [season, setSeason] = useState(1);
  const [frameState, setFrameState] = useState<"loading" | "loaded" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const lastSaved = useRef(-1);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setMeta(null);
    if (kind !== "movie" && kind !== "series") { setError(t("watch.failedGeneric")); setLoading(false); return; }
    getMeta(kind, baseId).then((data) => { if (active) setMeta(data); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : t("watch.failedGeneric")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, baseId]);

  const allEpisodes = useMemo(() => (meta?.videos || []).filter((e) => e.season > 0 && e.episode > 0).sort((a, b) => a.season - b.season || a.episode - b.episode), [meta]);
  const seasons = useMemo(() => Array.from(new Set(allEpisodes.map((e) => e.season))), [allEpisodes]);
  const episode = kind === "series"
    ? (seasonParam || episodeParam ? allEpisodes.find((e) => e.season === Number(seasonParam) && e.episode === Number(episodeParam)) : allEpisodes[0]) || null
    : null;
  useEffect(() => { if (episode) setSeason(episode.season); }, [episode?.id]);
  const episodes = allEpisodes.filter((e) => e.season === season);
  const index = episode ? allEpisodes.findIndex((e) => e.id === episode.id) : -1;
  const { value: description, translating } = useLocalizedDescription(episode?.description || meta?.description);
  const { value: episodeTitle } = useLocalizedDescription(episode?.title);
  const url = useMemo(() => {
    if (!meta) return null;
    const previous = readWatchHistory().find((entry) => entry.id === (meta.imdb_id || meta.id) && entry.kind === kind && entry.season === episode?.season && entry.episode === episode?.episode);
    return vidCoreUrl(kind, vidCoreMediaId(meta), episode || undefined, previous?.completed ? undefined : previous?.positionSeconds);
  }, [meta, kind, episode]);

  useEffect(() => {
    setFrameState("loading"); lastSaved.current = -1;
    if (meta && url) recordWatchHistory(meta, kind, episode || undefined);
  }, [url, attempt, meta, kind, episode]);

  useEffect(() => {
    if (!meta || !url) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== VIDCORE_ORIGIN || event.source !== frame.current?.contentWindow) return;
      let payload: unknown = event.data;
      if (typeof payload === "string") { try { payload = JSON.parse(payload); } catch { return; } }
      const progress = readVidCoreProgress(payload);
      if (!progress) return;
      const bucket = Math.floor((progress.positionSeconds || 0) / 10);
      if (!progress.completed && bucket === lastSaved.current) return;
      lastSaved.current = bucket;
      updateWatchProgress(meta, kind, progress, episode || undefined);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [meta, kind, episode, url]);

  function selectEpisode(next: Episode) {
    navigate(`/watch/series/${encodeURIComponent(`${baseId}:${next.season}:${next.episode}`)}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function changeSeason(next: number) {
    setSeason(next);
    const first = allEpisodes.find((e) => e.season === next);
    if (first) selectEpisode(first);
  }

  return <div className="mw-app" dir={dir}>
    <SiteHeader />
    <main className="mw-container mw-watch">
      <Link href={`/title/${kind}/${encodeURIComponent(baseId || "")}`} className="mw-back">{dir === "rtl" ? <ArrowRight size={17} /> : <ArrowLeft size={17} />}{t("watch.back")}</Link>
      {loading && <div className="mw-player-skeleton" aria-label={t("watch.preparing")} />}
      {!loading && (error || !meta) && <div className="mw-notice"><Film size={22} /><p>{error || t("watch.failedGeneric")}</p></div>}
      {!loading && meta && <>
        <div className="mw-watch__heading"><p className="mw-kicker">{t("watch.nowPlaying")}</p><h1>{meta.name}</h1>{episode && <p>{t("watch.season")} {episode.season} · {t("watch.episode")} {episode.episode}{episodeTitle && ` — ${episodeTitle}`}</p>}</div>
        {url ? <>
          <div className="mw-player">
            <iframe ref={frame} key={`${url}-${attempt}`} src={url} title={`${meta.name} — VidCore`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen onLoad={() => setFrameState("loaded")} onError={() => setFrameState("error")} />
            {frameState === "loading" && <div className="mw-player__loading"><span className="loading-orbit" />{t("watch.loadingPlayer")}</div>}
            {frameState === "error" && <div className="mw-player__loading"><p>{t("watch.playerHelp")}</p><button className="mw-button mw-button--primary" onClick={() => setAttempt((n) => n + 1)}>{t("watch.retry")}</button></div>}
          </div>
          <div className="mw-player-actions">
            <span>{t("watch.playerHelp")}</span>
            <button className="mw-text-button" onClick={() => setAttempt((n) => n + 1)}><RotateCcw size={15} />{t("watch.retry")}</button>
            <a className="mw-text-button" href={url} target="_blank" rel="noreferrer"><ExternalLink size={15} />{t("watch.openProvider")}</a>
          </div>
        </> : <div className="mw-notice"><Film size={22} /><p>{t("watch.unsupported")}</p></div>}
        {kind === "series" && seasons.length > 0 && <section className="mw-watch-episodes">
          <div className="mw-section__head"><h2>{t("detail.episodesTitle")}</h2><div className="mw-actions">
            <button className="mw-text-button" disabled={index <= 0} onClick={() => allEpisodes[index - 1] && selectEpisode(allEpisodes[index - 1])}>{t("nav.previous")}</button>
            <button className="mw-text-button" disabled={index < 0 || index >= allEpisodes.length - 1} onClick={() => allEpisodes[index + 1] && selectEpisode(allEpisodes[index + 1])}>{t("nav.next")}</button>
          </div></div>
          <div className="season-nav">{seasons.map((s) => <button key={s} onClick={() => changeSeason(s)} className={season === s ? "season-nav__item season-nav__item--active" : "season-nav__item"}>{t("watch.seasonShort")} {s}</button>)}</div>
          <div className="detail-episode-list">{episodes.map((e) => <button key={e.id} onClick={() => selectEpisode(e)} className={episode?.id === e.id ? "detail-episode-card detail-episode-card--active" : "detail-episode-card"}>
            <span className="detail-episode-card__number">{String(e.episode).padStart(2, "0")}</span>{imageUrl(e.thumbnail) && <img src={imageUrl(e.thumbnail)} alt="" loading="lazy" />}
            <span className="min-w-0 flex-1 text-start"><strong>{e.title || t("watch.episodeFallback", { n: e.episode })}</strong><small>{e.description}</small></span>
          </button>)}</div>
        </section>}
        <p className="mw-watch__description">{translating ? t("detail.translating") : description}</p>
      </>}
    </main>
  </div>;
}
