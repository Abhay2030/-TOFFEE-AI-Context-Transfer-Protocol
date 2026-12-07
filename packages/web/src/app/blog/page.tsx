import { Metadata } from 'next';
import { BookOpen, Sparkles, TrendingUp, Layers } from 'lucide-react';
import { getAllArticleMeta, getFeaturedArticles, getAllCategories } from '@/lib/blog';
import { JsonLd, breadcrumbJsonLd } from '@/components/seo/JsonLd';
import { BlogClientContent } from '@/components/blog/BlogClientContent';

const SITE_URL = 'https://toffee-ai-context-transfer-protocol-red.vercel.app';

export const metadata: Metadata = {
  title: 'Blog — AI Research, Engineering Guides & Technical Deep Dives | Toffee AI',
  description: 'In-depth technical articles about AI context transfer, semantic compression, browser extension architecture, token optimization, and building cross-platform AI memory systems.',
  keywords: ['AI blog', 'context transfer', 'semantic compression', 'browser extensions', 'LLM', 'token optimization'],
  openGraph: {
    title: 'Toffee AI Blog — AI Research & Engineering',
    description: 'In-depth technical articles about AI context transfer, semantic compression, and browser extension architecture.',
    url: `${SITE_URL}/blog`,
    siteName: 'Toffee AI',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Toffee AI Blog',
    description: 'Technical deep dives into AI context transfer and infrastructure.',
  },
  alternates: {
    canonical: `${SITE_URL}/blog`,
  },
};

export default function BlogPage() {
  const allArticles = getAllArticleMeta();
  const featured = getFeaturedArticles(1);
  const categories = getAllCategories();
  const featuredArticle = featured[0];

  return (
    <>
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Home', url: SITE_URL },
        { name: 'Blog', url: `${SITE_URL}/blog` },
      ])} />

      <div className="min-h-screen bg-navy-950">

        {/* ═══════════════════════════════════════════════
            HERO SECTION — Magazine-style header
        ═══════════════════════════════════════════════ */}
        <section className="relative overflow-hidden pt-32 pb-20 sm:pt-36 sm:pb-24">
          {/* Background effects */}
          <div className="absolute inset-0 bg-gradient-to-b from-toffee-500/[0.04] via-transparent to-transparent" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-toffee-500/[0.06] rounded-full blur-[120px]" />
          <div className="absolute top-20 right-[20%] w-[300px] h-[300px] bg-accent-violet/[0.04] rounded-full blur-[80px]" />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Eyebrow badge */}
            <div className="flex items-center gap-3 mb-8">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-toffee-500/10 border border-toffee-500/20 text-toffee-400 text-xs font-semibold tracking-wide uppercase">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Engineering Blog</span>
              </div>
              <div className="h-px flex-1 max-w-[100px] bg-gradient-to-r from-navy-700 to-transparent" />
            </div>

            {/* Title */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white mb-6 leading-[1.1] tracking-tight max-w-3xl">
              Research &{' '}
              <span className="bg-gradient-to-r from-toffee-400 via-toffee-300 to-accent-violet bg-clip-text text-transparent">
                Deep Dives
              </span>
            </h1>

            {/* Description */}
            <p className="text-lg sm:text-xl text-navy-400 leading-relaxed max-w-2xl mb-10">
              Original technical articles exploring AI context transfer, semantic compression,
              browser extension architecture, and the infrastructure powering cross-platform AI memory.
            </p>

            {/* Stats bar */}
            <div className="flex flex-wrap items-center gap-6 sm:gap-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-toffee-500/10 flex items-center justify-center">
                  <Layers className="w-4 h-4 text-toffee-400" />
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{allArticles.length}</p>
                  <p className="text-[11px] text-navy-500 uppercase tracking-wider font-medium">Articles</p>
                </div>
              </div>
              <div className="w-px h-10 bg-navy-800 hidden sm:block" />
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-accent-violet/10 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-accent-violet" />
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{categories.length}</p>
                  <p className="text-[11px] text-navy-500 uppercase tracking-wider font-medium">Categories</p>
                </div>
              </div>
              <div className="w-px h-10 bg-navy-800 hidden sm:block" />
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-accent-emerald/10 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-accent-emerald" />
                </div>
                <div>
                  <p className="text-lg font-bold text-white">In-Depth</p>
                  <p className="text-[11px] text-navy-500 uppercase tracking-wider font-medium">2,500+ words each</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <BlogClientContent
          allArticles={allArticles}
          featuredArticle={featuredArticle}
          categories={categories}
        />

      </div>
    </>
  );
}
