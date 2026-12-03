import Link from "next/link";
import { Database, Globe } from "lucide-react";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { Suspense } from "react";

export default function DashboardHome() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<div className="grid gap-4 sm:grid-cols-2"><div className="h-40 animate-pulse rounded-xl bg-muted" /><div className="h-40 animate-pulse rounded-xl bg-muted" /></div>}>
        <Tiles />
      </Suspense>
    </div>
  );
}

async function Tiles() {
  const supabase = await createClient();
  const [cms, sites] = await Promise.all([
    supabase.from("cms").select("id", { count: "exact", head: true }),
    supabase.from("sites").select("id", { count: "exact", head: true }),
  ]);

  const tiles = [
    {
      href: "/dashboard/cms",
      title: "CMS",
      count: cms.count ?? 0,
      icon: Database,
      desc: "Manage content management systems",
    },
    {
      href: "/dashboard/sites",
      title: "Sites",
      count: sites.count ?? 0,
      icon: Globe,
      desc: "Manage sites and their credentials",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {tiles.map(({ href, title, count, icon: Icon, desc }) => (
        <Link key={href} href={href}>
          <Card className="transition-colors hover:bg-muted/50">
            <CardHeader>
              <Icon className="mb-2 size-6 text-muted-foreground" />
              <CardTitle className="text-xl">{title}</CardTitle>
              <CardDescription>{desc}</CardDescription>
              <p className="pt-2 text-3xl font-bold">{count}</p>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
