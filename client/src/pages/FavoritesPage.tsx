import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { Link } from "wouter";
import SiteHeader from "@/components/SiteHeader";
import MediaCard from "@/components/MediaCard";
import { useLocale } from "@/contexts/LocaleContext";
import { readFavorites } from "@/lib/stremio";

export default function FavoritesPage() {
  const { dir, t } = useLocale();
  const [items, setItems] = useState(readFavorites);
  useEffect(() => {
    const sync = () => setItems(readFavorites());
    window.addEventListener("mw-favorites-change", sync);
    return () => window.removeEventListener("mw-favorites-change", sync);
  }, []);
  return <div className="mw-app" dir={dir}><SiteHeader /><main className="mw-container mw-search">
    <p className="mw-kicker"><Bookmark size={15} />{t("nav.profile")}</p><h1>{t("nav.favorites")}</h1>
    {items.length ? <div className="mw-results-grid mt-8">{items.map((item) => <MediaCard key={`${item.type}-${item.id}`} item={item} kind={item.type} />)}</div> :
      <div className="mw-notice mt-8"><p>{t("favorite.empty")}</p><Link href="/discover/movies" className="mw-button mw-button--primary">{t("home.startDiscover")}</Link></div>}
  </main></div>;
}
