import { Suspense } from "react";
import { notFound } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { KeywordsTable } from "./keywords-table";

const PAGE_SIZE = 50;

export default function KeywordsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <KeywordsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function KeywordsContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const siteId = Number((await params).id);
  if (!Number.isInteger(siteId) || siteId <= 0) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = (sp.q ?? "").trim();

  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("id, site_url").eq("id", siteId).maybeSingle();
  if (!site) notFound();

  let query = supabase
    .from("keywords")
    .select("id, keyword, volume, difficulty", { count: "exact" })
    .eq("site_id", siteId)
    .order("keyword")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("keyword", `%${q.replace(/[%_\\]/g, "\\$&")}%`);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <KeywordsTable
      site={site}
      rows={data ?? []}
      total={count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      q={q}
    />
  );
}
