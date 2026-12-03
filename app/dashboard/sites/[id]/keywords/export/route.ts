import ExcelJS from "exceljs";

import { requireUser } from "@/lib/auth";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const siteId = Number((await params).id);
  if (!Number.isInteger(siteId) || siteId <= 0) return new Response("Not found", { status: 404 });

  const { supabase, user } = await requireUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Keywords");
  ws.columns = [
    { header: "Keyword", key: "keyword", width: 50 },
    { header: "Volume", key: "volume", width: 12 },
    { header: "KD", key: "difficulty", width: 10 },
  ];

  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("keywords")
      .select("keyword, volume, difficulty")
      .eq("site_id", siteId)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) return new Response(error.message, { status: 500 });
    data.forEach((r) => ws.addRow(r));
    if (data.length < pageSize) break;
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="keywords-site-${siteId}.xlsx"`,
    },
  });
}
