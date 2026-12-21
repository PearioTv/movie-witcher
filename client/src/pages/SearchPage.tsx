import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import MediaCard from "@/components/MediaCard";
import { useLocale } from "@/contexts/LocaleContext";
import { getCatalog, searchCatalog, type MediaItem, type MediaKind } from "@/lib/stremio";

export default function SearchPage() {
  const { dir, t } = useLocale();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | MediaKind>("all");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    let active = true;
    getCatalog("movie").then((data) => { if (active) setSuggestions(data.slice(0, 5).map((item) => item.name)); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!query.trim()) { setItems([]); setLoading(false); setFailed(false); return; }
    setLoading(true); setFailed(false);
    const timer = window.setTimeout(async () => {
      const kinds: MediaKind[] = kind === "all" ? ["movie", "series"] : [kind];
      const results = await Promise.allSettled(kinds.map((value) => searchCatalog(value, query)));
      if (!active) return;
      setItems(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));
      setFailed(results.every((result) => result.status === "rejected"));
      setLoading(false);
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, kind]);

  return <div className="mw-app" dir={dir}>
    <SiteHeader />
    <main className="mw-container mw-search">
      <p className="mw-kicker"><Search size={15} />{t("nav.search")}</p>
      <h1>{t("search.title")}</h1>
      <p className="mw-page-intro">{t("search.desc")}</p>
      <div className="mw-search__input"><Search size={22} /><input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search.placeholder")} aria-label={t("nav.search")} />{query && <button onClick={() => setQuery("")} aria-label={t("search.clear")}><X size={19} /></button>}</div>
      <div className="mw-segments">{(["all", "movie", "series"] as const).map((value) => <button key={value} aria-pressed={kind === value} className={kind === value ? "is-active" : ""} onClick={() => setKind(value)}>{t(value === "all" ? "search.all" : value === "movie" ? "search.movies" : "search.series")}</button>)}</div>
      {!query.trim() && <section className="mw-search__suggestions"><h2>{t("search.suggestions")}</h2><div>{suggestions.map((name) => <button key={name} onClick={() => setQuery(name)}>{name}</button>)}</div></section>}
      {loading && <div className="mw-results-grid" aria-label={t("search.loading")}>{Array.from({ length: 12 }, (_, i) => <div key={i} className="mw-card-skeleton" />)}</div>}
      {!loading && query.trim() && !items.length && <p className="mw-notice">{t(failed ? "search.failed" : "search.noMatch")}</p>}
      {!loading && items.length > 0 && <section><div className="mw-section__head"><h2>{t("search.resultsCount")} · {items.length}</h2></div><div className="mw-results-grid">{items.map((item) => <MediaCard key={`${item.type}-${item.id}`} item={item} kind={item.type || "movie"} />)}</div></section>}
    </main>
  </div>;
}
