import React, { useEffect, useState } from "react";
import {
  ExternalLink,
  Globe,
  Lock,
  Newspaper,
  X,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  ArticleContent,
  fetchArticleContent,
  openExternalUrl,
} from "../services/marketData";
import { formatNewsTime } from "../utils/i18n";

export const ArticleReaderDrawer: React.FC = () => {
  const { language, articleReaderItem, closeArticleReader } = useTerminalStore();
  const isNl = language === "nl";

  const [loading, setLoading] = useState(false);
  const [article, setArticle] = useState<ArticleContent | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!articleReaderItem) {
      setArticle(null);
      return;
    }
    let active = true;
    setLoading(true);
    setArticle(null);
    setImgError(false);

    fetchArticleContent(articleReaderItem.link)
      .then((res) => {
        if (active) {
          setArticle(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [articleReaderItem?.link]);

  useEffect(() => {
    if (!articleReaderItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeArticleReader();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [articleReaderItem, closeArticleReader]);

  if (!articleReaderItem) return null;

  const displayDomain =
    article?.domain ||
    (() => {
      try {
        return new URL(articleReaderItem.link).hostname.replace(/^www\./, "");
      } catch {
        return "yahoo.com";
      }
    })();

  const displayTitle = article?.title || articleReaderItem.title;
  const displaySource = article?.site_name || articleReaderItem.source;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm flex justify-end"
      onClick={closeArticleReader}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[700px] h-full bg-[var(--oc-surface)] border-l border-[var(--oc-border)] shadow-[0_0_80px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
      >
        {/* Side-Browser Top Bar */}
        <header className="h-16 px-6 border-b border-[var(--oc-border)] bg-[var(--oc-bg)] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={closeArticleReader}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
          >
            <X className="w-3.5 h-3.5" />
            <span>{isNl ? "Sluiten" : "Close"}</span>
          </button>

          <div className="flex-1 max-w-sm mx-auto px-3.5 py-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] flex items-center justify-center gap-2 text-xs text-[var(--oc-muted)] min-w-0">
            <Lock className="w-3 h-3 text-[#089981] shrink-0" />
            <span className="truncate font-mono">{displayDomain}</span>
          </div>

          <button
            type="button"
            onClick={() => openExternalUrl(article?.url || articleReaderItem.link)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium text-[var(--oc-text)] transition shrink-0"
            title={isNl ? "Open in externe browser" : "Open in external browser"}
          >
            <span className="hidden sm:inline">
              {isNl ? "Extern" : "External"}
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
          </button>
        </header>

        {/* Scrollable Reader Content */}
        <div className="flex-1 overflow-y-auto px-8 py-7">
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Meta Badges */}
            <div className="flex items-center gap-2.5 flex-wrap text-xs text-[var(--oc-muted)]">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--oc-accent)]/15 border border-[var(--oc-accent)]/30 text-[var(--oc-accent)] font-medium">
                <Newspaper className="w-3 h-3" />
                <span>{displaySource}</span>
              </span>
              {articleReaderItem.pub_date && (
                <span>
                  {formatNewsTime(articleReaderItem.pub_date, language)}
                </span>
              )}
            </div>

            {/* Headline */}
            <h1 className="text-2xl font-bold leading-snug tracking-tight">
              {displayTitle}
            </h1>

            {/* Loading Skeleton */}
            {loading && (
              <div className="space-y-4 pt-2">
                <div className="h-44 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] animate-pulse" />
                <div className="h-4 w-full rounded-full bg-[var(--oc-bg)] animate-pulse" />
                <div className="h-4 w-5/6 rounded-full bg-[var(--oc-bg)] animate-pulse" />
                <div className="h-4 w-4/6 rounded-full bg-[var(--oc-bg)] animate-pulse" />
                <div className="h-4 w-full rounded-full bg-[var(--oc-bg)] animate-pulse" />
              </div>
            )}

            {/* Loaded Content */}
            {!loading && (
              <>
                {article?.image_url && !imgError && (
                  <div className="rounded-2xl overflow-hidden border border-[var(--oc-border)] bg-[var(--oc-bg)]">
                    <img
                      src={article.image_url}
                      alt={displayTitle}
                      onError={() => setImgError(true)}
                      className="w-full max-h-64 object-cover"
                    />
                  </div>
                )}

                {article?.description && (
                  <div className="p-4 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] text-sm text-[var(--oc-muted)] leading-relaxed">
                    {article.description}
                  </div>
                )}

                {article && article.paragraphs.length > 0 ? (
                  <div className="space-y-4 text-[15px] leading-relaxed text-[var(--oc-text)]/90">
                    {article.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] text-center space-y-3">
                    <Globe className="w-6 h-6 text-[var(--oc-muted)] mx-auto" />
                    <p className="text-sm text-[var(--oc-muted)]">
                      {isNl
                        ? "Dit artikel vereist mogelijk cookies of een paywall op de bronwebsite."
                        : "This article may require cookies or a subscription on the source site."}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        openExternalUrl(article?.url || articleReaderItem.link)
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] text-xs font-semibold hover:opacity-90 transition"
                    >
                      <span>
                        {isNl
                          ? "Open volledige pagina in browser"
                          : "Open full page in browser"}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
