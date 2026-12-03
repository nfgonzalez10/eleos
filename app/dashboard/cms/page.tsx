import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { CmsTable, type CmsRow } from "./cms-table";

export default function CmsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <CmsContent />
    </Suspense>
  );
}

async function CmsContent() {
  const supabase = await createClient();
  const [{ data: cms, error }, { data: sites }] = await Promise.all([
    supabase.from("cms").select("id, name, updated_at").order("name"),
    supabase.from("sites").select("cms_id"),
  ]);
  if (error) throw new Error(error.message);

  const counts = new Map<number, number>();
  for (const s of sites ?? []) counts.set(s.cms_id, (counts.get(s.cms_id) ?? 0) + 1);

  const rows: CmsRow[] = (cms ?? []).map((c) => ({ ...c, sites: counts.get(c.id) ?? 0 }));
  return <CmsTable rows={rows} />;
}
