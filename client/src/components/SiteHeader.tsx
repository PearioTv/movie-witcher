import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, Clock3, Menu, Search, Settings2, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import BrandMark from "./BrandMark";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { useLocale } from "@/contexts/LocaleContext";
import { locales, type Locale } from "@/lib/translations";

export const genres = ["Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Fantasy", "Horror", "Mystery", "Romance", "Thriller"];

export default function SiteHeader() {
  const [location, navigate] = useLocation();
  const { locale, setLocale, dir, t } = useLocale();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem("mw-username") || "");
  const categories = useRef<HTMLDetailsElement>(null);
  const profile = useRef<HTMLDetailsElement>(null);
  const nav = [
    ["/", t("nav.home")],
    ["/discover/movies", t("nav.movies")],
    ["/discover/series", t("nav.series")],
    ["/discover/anime", t("nav.anime")],
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("/search");
      }
      if (event.key === "Escape") { setMenu(false); if (categories.current) categories.current.open = false; }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("keydown", onKey); };
  }, [navigate]);

  useEffect(() => {
    setMenu(false);
    if (categories.current) categories.current.open = false;
    if (profile.current) profile.current.open = false;
  }, [location]);

  return <>
    <header className={`site-header mw-header ${scrolled || location !== "/" ? "mw-header--solid" : ""}`} dir={dir}>
      <div className="mw-header__inner">
        <BrandMark />
        <nav className="mw-nav" aria-label={t("nav.menu")}>
          {nav.map(([href, label]) => <Link key={href} href={href} className={location === href ? "mw-nav__link is-active" : "mw-nav__link"}>{label}</Link>)}
          <details className="mw-dropdown" ref={categories}>
            <summary className="mw-nav__link">{t("nav.categories")} <ChevronDown size={14} /></summary>
            <div className="mw-dropdown__panel">
              {genres.map((genre) => <Link key={genre} href={`/discover/movies?genre=${encodeURIComponent(genre)}`} onClick={() => { if (categories.current) categories.current.open = false; }}>{locale === "ar" ? t(`genre.${genre}`) : genre}</Link>)}
            </div>
          </details>
        </nav>
        <div className="mw-header__actions">
          <Link href="/search" className="mw-icon-button" aria-label={t("nav.search")}><Search size={20} /></Link>
          <details className="mw-dropdown mw-profile" ref={profile}>
            <summary className="mw-icon-button" aria-label={t("nav.profile")}><span className="mw-avatar">{name ? name.trim().slice(0, 1).toUpperCase() : <Settings2 size={17} />}</span></summary>
            <div className="mw-dropdown__panel mw-profile__panel">
              <Link href="/favorites"><Bookmark size={16} />{t("nav.favorites")}</Link>
              <Link href="/history"><Clock3 size={16} />{t("nav.history")}</Link>
              <button type="button" onClick={() => { setSettings(true); if (profile.current) profile.current.open = false; }}><Settings2 size={16} />{t("nav.settings")}</button>
            </div>
          </details>
          <button className="mw-icon-button mw-menu-toggle" type="button" aria-label={t("nav.menu")} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={21} /> : <Menu size={21} />}</button>
        </div>
      </div>
      {menu && <nav className="mw-mobile-nav" aria-label={t("nav.menu")}>
        {[...nav, ["/favorites", t("nav.favorites")], ["/history", t("nav.history")]].map(([href, label]) => <Link key={href} href={href} onClick={() => setMenu(false)} className={location === href ? "is-active" : ""}>{label}</Link>)}
        <details className="mw-mobile-categories"><summary>{t("nav.categories")} <ChevronDown size={15} /></summary>
          <div>{genres.map((genre) => <Link key={genre} href={`/discover/movies?genre=${encodeURIComponent(genre)}`} onClick={() => setMenu(false)}>{locale === "ar" ? t(`genre.${genre}`) : genre}</Link>)}</div>
        </details>
      </nav>}
    </header>
    <Dialog open={settings} onOpenChange={setSettings}>
      <DialogContent className="mw-dialog" dir={dir}>
        <DialogHeader><DialogTitle>{t("settings.title")}</DialogTitle><DialogDescription>{t("settings.desc")}</DialogDescription></DialogHeader>
        <label className="mw-field">{t("settings.language")}<select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>{locales.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label className="mw-field">{t("settings.username")}<input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("settings.usernamePlaceholder")} /></label>
        <button type="button" className="mw-button mw-button--primary" onClick={() => { localStorage.setItem("mw-username", name.trim()); setSettings(false); }}>{t("settings.save")}</button>
        <a className="mw-settings-link" href="https://t.me/MWitcherr" target="_blank" rel="noreferrer">{t("nav.telegram")}</a>
      </DialogContent>
    </Dialog>
  </>;
}
