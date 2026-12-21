import { Play, Star } from "lucide-react";
import { Link } from "wouter";
import { type MediaItem, detailPath, imageUrl } from "@/lib/stremio";
import { useLocale } from "@/contexts/LocaleContext";

export default function MediaCard({ item, kind = "movie", priority = false }: { item: MediaItem; kind?: "movie" | "series"; priority?: boolean; sequence?: number }) {
  const { t } = useLocale();
  const actualKind = item.type || kind;
  const poster = imageUrl(item.poster);
  const year = String(item.year || item.releaseInfo || "").slice(0, 4);
  return <Link href={detailPath(item, actualKind)} className="mw-card" aria-label={`${t("card.open")} ${item.name}`}>
    <div className="mw-card__poster">
      {poster ? <img src={poster} alt="" loading={priority ? "eager" : "lazy"} decoding="async" /> : <span className="mw-card__fallback">MW</span>}
      {item.imdbRating && <span className="mw-card__rating"><Star size={12} fill="currentColor" /> <b>{item.imdbRating}</b></span>}
      <span className="mw-card__overlay"><span className="mw-card__play"><Play size={19} fill="currentColor" /></span><span>{t("card.open")}</span></span>
    </div>
    <div className="mw-card__info"><h3>{item.name}</h3><p>{year || "—"}<i />{actualKind === "series" ? t("hero.series") : t("hero.movie")}</p></div>
  </Link>;
}
