"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Clock, ArrowRight, User, BookOpen, Sparkles, Check, Loader2 } from "lucide-react";
import type { ArticleMeta } from "@/lib/blog/types";
import { submitContactForm } from "@/lib/api";

interface BlogClientContentProps {
  allArticles: ArticleMeta[];
  featuredArticle?: ArticleMeta;
  categories: string[];
}

export function BlogClientContent({
  allArticles,
  featuredArticle,
  categories,
}: BlogClientContentProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subscribeStatus, setSubscribeStatus] = useState<"idle" | "success" | "error">("idle");
  const [subscribeError, setSubscribeError] = useState("");

  const showFeatured =
    featuredArticle && (selectedCategory === "All" || featuredArticle.category === selectedCategory);

  const gridArticles = allArticles.filter((a) => {
    if (showFeatured && a.slug === featuredArticle?.slug) return false;
    return selectedCategory === "All" || a.category === selectedCategory;
  });

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setSubscribeStatus("error");
      setSubscribeError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    setSubscribeStatus("idle");
    setSubscribeError("");
    try {
      await submitContactForm({
        name: "Blog Subscriber",
        email: trimmed,
        topic: "Newsletter Subscription",
        message: `Newsletter signup from ${trimmed}`,
      });
      setSubscribeStatus("success");
      setEmail("");
    } catch (err) {
      setSubscribeStatus("error");
      setSubscribeError(err instanceof Error ? err.message : "Failed to subscribe right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Category filter bar */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-12">
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
          <button
            type="button"
            onClick={() => setSelectedCategory("All")}
            className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border ${
              selectedCategory === "All"
                ? "bg-toffee-500/15 border-toffee-500/30 text-toffee-400"
                : "bg-navy-900/60 border-navy-800 text-navy-400 hover:border-navy-700 hover:text-navy-300"
            }`}
          >
            All Articles
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors border ${
                selectedCategory === cat
                  ? "bg-toffee-500/15 border-toffee-500/30 text-toffee-400 font-semibold"
                  : "bg-navy-900/60 border-navy-800 text-navy-400 hover:border-navy-700 hover:text-navy-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Featured article */}
      {showFeatured && featuredArticle && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
          <Link href={`/blog/${featuredArticle.slug}`} className="group block">
            <div className="relative rounded-2xl overflow-hidden border border-navy-800/50 hover:border-toffee-500/20 transition-all duration-500">
              <div className={`absolute inset-0 bg-gradient-to-br ${featuredArticle.coverGradient} opacity-40`} />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/80 to-navy-950/40" />

              <div
                className="absolute inset-0 opacity-[0.03]"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)",
                  backgroundSize: "40px 40px",
                }}
              />

              <div className="relative z-10 p-8 sm:p-12 lg:p-16">
                <div className="max-w-3xl">
                  <div className="flex items-center gap-3 mb-6">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-toffee-500/20 border border-toffee-500/30 text-toffee-300 text-xs font-bold uppercase tracking-widest">
                      <Sparkles className="w-3 h-3" />
                      Featured
                    </span>
                    <span className="px-3 py-1 rounded-full bg-navy-800/60 text-navy-300 text-xs font-medium">
                      {featuredArticle.category}
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white mb-5 leading-tight group-hover:text-toffee-300 transition-colors duration-300">
                    {featuredArticle.title}
                  </h2>

                  <p className="text-base sm:text-lg text-navy-300/90 mb-8 leading-relaxed line-clamp-3 max-w-2xl">
                    {featuredArticle.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-toffee-500/30 to-accent-violet/30 flex items-center justify-center border border-navy-700/50">
                        <User className="w-4.5 h-4.5 text-toffee-300" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{featuredArticle.author.name}</p>
                        <p className="text-xs text-navy-500">{featuredArticle.author.role}</p>
                      </div>
                    </div>

                    <div className="w-px h-8 bg-navy-800 hidden sm:block" />

                    <span className="text-sm text-navy-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(featuredArticle.publishedAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                    </span>

                    <span className="text-sm text-navy-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {featuredArticle.readingTime}
                    </span>

                    <span className="ml-auto hidden sm:inline-flex items-center gap-2 text-sm font-semibold text-toffee-400 group-hover:gap-3 transition-all duration-300">
                      Read Article
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </Link>
        </div>
      )}

      {/* Article grid */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="flex items-center gap-4 mb-10">
          <h2 className="text-xl font-bold text-white">
            {selectedCategory === "All" ? "Latest Articles" : `${selectedCategory} Articles`}
          </h2>
          <div className="h-px flex-1 bg-gradient-to-r from-navy-800 to-transparent" />
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-7">
          {gridArticles.map((article, index) => (
            <Link
              key={article.slug}
              href={`/blog/${article.slug}`}
              className="group flex flex-col rounded-2xl border border-navy-800/50 bg-navy-900/30 overflow-hidden hover:border-toffee-500/20 hover:bg-navy-900/50 transition-all duration-500 hover:shadow-lg hover:shadow-toffee-500/[0.03]"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="relative h-40 overflow-hidden">
                <div className={`absolute inset-0 bg-gradient-to-br ${article.coverGradient} opacity-30`} />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/95 via-navy-900/50 to-transparent" />

                <div
                  className="absolute inset-0 opacity-[0.04]"
                  style={{
                    backgroundImage:
                      "linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)",
                    backgroundSize: "24px 24px",
                  }}
                />

                <div className="absolute top-4 left-4">
                  <span className="px-3 py-1 rounded-full bg-navy-950/70 border border-navy-700/50 text-[11px] font-semibold text-toffee-400 uppercase tracking-wider backdrop-blur-sm">
                    {article.category}
                  </span>
                </div>

                <div className="absolute top-4 right-4">
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-navy-950/70 border border-navy-700/50 text-[11px] font-medium text-navy-300 backdrop-blur-sm">
                    <Clock className="w-3 h-3" />
                    {article.readingTime}
                  </span>
                </div>

                <div className="absolute bottom-3 right-5 text-5xl font-black text-white/[0.03] select-none">
                  {String(index + 2).padStart(2, "0")}
                </div>
              </div>

              <div className="flex-1 p-6 pt-4 flex flex-col">
                <h3 className="text-lg font-bold text-white mb-3 leading-snug group-hover:text-toffee-400 transition-colors duration-300 line-clamp-2">
                  {article.title}
                </h3>

                <p className="text-sm text-navy-400 leading-relaxed mb-5 line-clamp-3 flex-1">
                  {article.description}
                </p>

                <div className="flex flex-wrap gap-1.5 mb-5">
                  {article.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 rounded-md bg-navy-800/40 border border-navy-800/30 text-[10px] text-navy-500 font-medium uppercase tracking-wider"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-navy-800/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-toffee-500/10 flex items-center justify-center">
                    <User className="w-3 h-3 text-toffee-400" />
                  </div>
                  <span className="text-xs text-navy-500 font-medium">{article.author.name}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-navy-500">
                  <Calendar className="w-3 h-3" />
                  {new Date(article.publishedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </div>
              </div>

              <div className="h-[2px] w-0 group-hover:w-full bg-gradient-to-r from-toffee-500/50 to-accent-violet/50 transition-all duration-700" />
            </Link>
          ))}
        </div>
      </div>

      {/* Newsletter CTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
        <div className="relative rounded-2xl overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-toffee-500/[0.08] via-navy-900/80 to-accent-violet/[0.06]" />
          <div className="absolute inset-0 border border-navy-700/30 rounded-2xl" />

          <div
            className="absolute inset-0 opacity-[0.02]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />

          <div className="absolute top-0 left-1/4 w-[200px] h-[200px] bg-toffee-500/10 rounded-full blur-[80px]" />
          <div className="absolute bottom-0 right-1/4 w-[200px] h-[200px] bg-accent-violet/10 rounded-full blur-[80px]" />

          <div className="relative z-10 py-14 px-8 sm:px-12 lg:px-16 text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-toffee-500/10 border border-toffee-500/20 text-toffee-400 text-xs font-semibold tracking-wide uppercase mb-6">
              <BookOpen className="w-3.5 h-3.5" />
              Stay in the Loop
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">
              Never Miss an Article
            </h2>
            <p className="text-navy-400 max-w-xl mx-auto mb-8 leading-relaxed">
              Get notified when we publish new research about AI context transfer,
              browser extension engineering, and infrastructure deep dives. No spam — just quality content.
            </p>

            {subscribeStatus === "success" ? (
              <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-accent-emerald/15 border border-accent-emerald/30 text-accent-emerald text-sm font-semibold">
                <Check className="w-4 h-4" />
                Subscribed! You will receive our next release notes.
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
                <label htmlFor="newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="newsletter-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@company.com"
                  className="flex-1 px-5 py-3.5 rounded-xl bg-navy-800/60 border border-navy-700/50 text-white placeholder-navy-500 focus:outline-none focus:border-toffee-500/50 focus:ring-1 focus:ring-toffee-500/20 transition-all text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary px-7 py-3.5 whitespace-nowrap text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Subscribe
                </button>
              </form>
            )}

            {subscribeStatus === "error" && (
              <p className="text-xs text-accent-rose mt-3">{subscribeError}</p>
            )}

            <p className="text-[11px] text-navy-600 mt-4">
              Join 200+ engineers already subscribed. Unsubscribe anytime.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
