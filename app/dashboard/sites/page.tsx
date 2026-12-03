import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { SitesTable } from "./sites-table";

export default function SitesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <SitesContent />
    </Suspense>
  );
}

async function SitesContent() {
  const supabase = await createClient();
  const [{ data: sites, error }, { data: cms }] = await Promise.all([
    // Explicit columns: password_secret_id is not selectable.
    supabase.from("sites").select("id, cms_id, name, site_url, auth_url, assets_url, username").order("id"),
    supabase.from("cms").select("id, name").order("name"),
  ]);
  if (error) throw new Error(error.message);

  return <SitesTable rows={sites ?? []} cms={cms ?? []} />;
}
