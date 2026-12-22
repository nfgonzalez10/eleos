import { Suspense } from "react";
import { notFound } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { isCmsSupported } from "@/lib/cms";
import { createClient } from "@/lib/supabase/server";
import { ImagesTable } from "./images-table";

export default function ImagesPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <ImagesContent params={params} />
    </Suspense>
  );
}

async function ImagesContent({ params }: { params: Promise<{ id: string }> }) {
  const siteId = Number((await params).id);
  if (!Number.isInteger(siteId) || siteId <= 0) notFound();

  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("id, site_url, cms(name)").eq("id", siteId).maybeSingle();
  if (!site) notFound();
  const cms = Array.isArray(site.cms) ? site.cms[0] : site.cms;

  const { data: rows, error } = await supabase
    .from("images")
    .select("id, image_url, alt_text, title_text, status, error, current_alt, current_title")
    .eq("site_id", siteId)
    .order("id");
  if (error) throw new Error(error.message);

  return (
    <ImagesTable
      site={{ id: site.id, site_url: site.site_url }}
      supported={isCmsSupported(cms?.name ?? "")}
      cmsName={cms?.name ?? ""}
      rows={rows ?? []}
    />
  );
}
