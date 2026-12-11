import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { ArrowLeft } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { KbBody } from "@/components/KbBody";

type Article = { id: number; title: string; category: string | null; content: string; status: string; updated_at: string };

/** Read one knowledge article inside OrbitDesk (the list page only manages them). */
export default function KnowledgeArticle() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["knowledge", "article", id],
    queryFn: async () => {
      const res = await fetch(`/api/knowledge/articles/${id}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Could not load the article");
      return ((await res.json()) as { article: Article }).article;
    },
  });
  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl px-6 py-8">
        <Link href="/knowledge" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} /> Knowledge
        </Link>
        {q.isLoading ? (
          <div className="mt-8 h-40 animate-pulse rounded-2xl bg-muted" />
        ) : !q.data ? (
          <p className="mt-8 text-destructive">This article couldn&apos;t be loaded.</p>
        ) : (
          <article className="mt-6">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{q.data.category ?? "General"}</p>
            <h1 className="kb-title mt-2">{q.data.title}</h1>
            <KbBody content={q.data.content} className="mt-6" />
          </article>
        )}
      </div>
    </AppLayout>
  );
}
