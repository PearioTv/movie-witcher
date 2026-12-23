import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, DollarSign, Info, Play, Sparkles } from "lucide-react";
import { Link } from "wouter";
import SiteHeader from "@/components/SiteHeader";
import MediaCard from "@/components/MediaCard";
import { useLocale } from "@/contexts/LocaleContext";
import { backdropUrl, detailPath, getAnimeCatalog, getBoxOfficeCatalog, getCatalog, readWatchHistory, type MediaItem, type MediaKind, type WatchHistoryEntry } from "@/lib/stremio";
import { useLocalizedDescription } from "@/hooks/useLocalizedDescription";

type Rows = { movies: MediaItem[]; series: MediaItem[]; latest: MediaItem[]; anime: MediaItem[]; boxOffice: MediaItem[] };
const empty: Rows = { movies: [], series: [], latest: [], anime: [], boxOffice: [] };

export default function Home() {
  const { dir, t } = useLocale();
  const [rows, setRows] = useState<Rows>(empty);
  const [history, setHistory] = useState<WatchHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    let active = true;
    const sync = () => setHistory(readWatchHistory().filter((entry) => !entry.completed).slice(0, 8));
    sync();
    window.addEventListener("mw-watch-history-change", sync);
    const jobs: Array<[keyof Rows, Promise<MediaItem[]>]> = [
      ["movies", getCatalog("movie")], ["series", getCatalog("series")],
      ["latest", getCatalog("movie", { catalog: "year" })],
      ["anime", getAnimeCatalog()],
      ["boxOffice", getBoxOfficeCatalog()],
    ];
    Promise.all(jobs.map(async ([key, promise]) => {
      try {
        const items = await promise;
        if (active) setRows((current) => ({ ...current, [key]: items }));
      } catch { if (active && key === "movies") setFailed(true); }
    })).finally(() => { if (active) setLoading(false); });
    return () => { active = false; window.removeEventListener("mw-watch-history-change", sync); };
  }, []);

  const featured = rows.boxOffice.slice(0, 10);
  const item = featured[slide] || featured[0];
  const { value: story, translating } = useLocalizedDescription(item?.description);
  const step = (n: number) => setSlide((current) => (current + n + featured.length) % featured.length);
  const gross = item?.boxOfficeGross ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(item.boxOfficeGross) : "";

  return <div className="mw-app" dir={dir}>
    <SiteHeader />
    <main>
      <section className="mw-hero" aria-label={t("home.featured")}>
        {item && <div key={item.id} className="mw-hero__image" style={{ backgroundImage: `url("${backdropUrl(item, "large")}")` }} />}
        <div className="mw-hero__shade" />
        <div className="mw-hero__inner mw-container">
          <div className="mw-hero__copy" key={item?.id || "empty"}>
            <p className="mw-kicker"><Sparkles size={15} />{item?.boxOfficeRank ? `${t("home.boxOfficeTopTen")} · ${String(item.boxOfficeRank).padStart(2, "0")} / 10 · ${t("home.boxOfficeCountry")}` : t("home.boxOfficeUnavailable")}</p>
            <h1>{item?.name || t("home.libraryTitle")}</h1>
            {item && <div className="mw-meta">
              {gross && <span className="mw-meta__rating"><DollarSign size={15} /> {gross}</span>}
              <span>{String(item.year || item.releaseInfo || "—").slice(0, 4)}</span><i />
              <span>{t("hero.movie")}</span>
              {item.boxOfficeNew && <span className="mw-tag">{t("home.boxOfficeNew")}</span>}
              {item.boxOfficeDates && <span className="mw-tag">{item.boxOfficeDates}</span>}
              {item.genres?.slice(0, 2).map((genre) => <span className="mw-tag" key={genre}>{t(`genre.${genre}`) === `genre.${genre}` ? genre : t(`genre.${genre}`)}</span>)}
            </div>}
            {item?.description && <p className="mw-hero__description" aria-live="polite">{translating ? t("detail.translating") : story}</p>}
            <div className="mw-actions">
              {item ? <>
                <Link href={`/watch/movie/${encodeURIComponent(item.imdb_id || item.id)}`} className="mw-button mw-button--primary"><Play size={17} fill="currentColor" />{t("hero.play")}</Link>
                <Link href={detailPath(item)} className="mw-button mw-button--secondary"><Info size={18} />{t("hero.seeMore")}</Link>
              </> : <Link href="/search" className="mw-button mw-button--primary">{t("hero.startSearch")}</Link>}
            </div>
          </div>
          {featured.length > 1 && <div className="mw-hero__controls">
            <div className="mw-hero__arrows"><button type="button" className="mw-icon-button" aria-label={t("nav.previous")} onClick={() => step(-1)}><ChevronLeft size={19} /></button><button type="button" className="mw-icon-button" aria-label={t("nav.next")} onClick={() => step(1)}><ChevronRight size={19} /></button></div>
            <div className="mw-hero__dots" role="group" aria-label={t("home.boxOfficeTopTen")}>{featured.map((entry, index) => <button key={entry.id} type="button" aria-label={`${t("home.boxOfficeRank")} ${index + 1}: ${entry.name}`} aria-current={slide === index ? "true" : undefined} onClick={() => setSlide(index)} />)}</div>
          </div>}
        </div>
      </section>
      <div className="mw-container mw-home-sections">
        {history.length > 0 && <section className="mw-section">
          <div className="mw-section__head"><h2>{t("home.continueWatching")}</h2><Link href="/history">{t("home.seeAll")} <ArrowRight size={15} /></Link></div>
          <div className="mw-continue-rail">{history.map((entry) => {
            const routeId = entry.kind === "series" && entry.season && entry.episode ? `${entry.id}:${entry.season}:${entry.episode}` : entry.id;
            const percent = entry.durationSeconds && entry.positionSeconds ? Math.min(100, 100 * entry.positionSeconds / entry.durationSeconds) : 0;
            return <Link key={routeId} href={`/watch/${entry.kind}/${encodeURIComponent(routeId)}`} className="mw-continue-card">
              <div style={{ backgroundImage: `url("${entry.background || entry.poster || ""}")` }}><Play size={20} fill="currentColor" />{percent > 0 && <i style={{ width: `${percent}%` }} />}</div>
              <strong>{entry.name}</strong><small>{entry.episodeTitle || (entry.kind === "series" ? t("hero.series") : t("hero.movie"))}</small>
            </Link>;
          })}</div>
        </section>}
        <ContentRail title={t("home.trendingMovies")} items={rows.movies} kind="movie" href="/discover/movies" loading={loading} />
        <ContentRail title={t("home.popularSeries")} items={rows.series} kind="series" href="/discover/series" loading={loading} />
        <ContentRail title={t("home.newReleases")} items={rows.latest} kind="movie" href="/discover/movies?catalog=year" loading={loading} />
        {(loading || rows.anime.length > 0) && <ContentRail title={t("home.trendingAnime")} items={rows.anime} kind="series" href="/discover/anime" loading={loading} />}
        {failed && <p className="mw-notice">{t("home.catalogError")}</p>}
      </div>
    </main>
    <footer className="mw-footer"><div className="mw-container"><strong dir="ltr">Movie Witcher</strong><span>{t("home.footerNote")}</span><Link href="/favorites">{t("nav.favorites")}</Link></div></footer>
  </div>;
}

function ContentRail({ title, items, kind, href, loading }: { title: string; items: MediaItem[]; kind: MediaKind; href: string; loading: boolean }) {
  const { dir, t } = useLocale();
  const rail = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => rail.current?.scrollBy({ left: direction * (dir === "rtl" ? -1 : 1) * (rail.current.clientWidth * .8), behavior: "smooth" });
  if (!loading && !items.length) return null;
  return <section className="mw-section">
    <div className="mw-section__head"><h2>{title}</h2><div className="mw-section__tools">
      <Link href={href}>{t("home.seeAll")} {dir === "rtl" ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}</Link>
      <div className="mw-rail-controls"><button type="button" className="mw-icon-button" aria-label={t("nav.previous")} onClick={() => scroll(-1)}>{dir === "rtl" ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button><button type="button" className="mw-icon-button" aria-label={t("nav.next")} onClick={() => scroll(1)}>{dir === "rtl" ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}</button></div>
    </div></div>
    <div className="mw-rail" ref={rail}>
      {loading && !items.length ? Array.from({ length: 7 }, (_, index) => <div key={index} className="mw-card-skeleton" />) : items.slice(0, 20).map((item, index) => <MediaCard key={item.id} item={item} kind={kind} priority={index < 5 && title === t("home.trendingMovies")} />)}
    </div>
  </section>;
}
