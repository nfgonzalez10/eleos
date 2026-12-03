import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function Redirector() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  redirect(data?.claims ? "/dashboard" : "/auth/login");
  return null;
}

export default function Home() {
  return (
    <Suspense>
      <Redirector />
    </Suspense>
  );
}
