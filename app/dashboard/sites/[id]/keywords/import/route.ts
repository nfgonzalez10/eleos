import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";

const MAX_BYTES = 5 * 1024 * 1024;
const CHUNK = 500;

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v).trim();
}

function parseInteger(raw: string, max?: number): number | null {
  if (raw === "") return 0;
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0 || (max !== undefined && n > max)) return null;
  return Math.round(n);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const siteId = Number((await params).id);
  if (!Number.isInteger(siteId) || siteId <= 0) return Response.json({ error: "Invalid site." }, { status: 404 });

  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "You must be signed in." }, { status: 401 });

  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "Select an .xlsx file." }, { status: 400 });
  if (!file.name.toLowerCase().endsWith(".xlsx")) return Response.json({ error: "Only .xlsx files are supported." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "File is larger than 5 MB." }, { status: 400 });

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch {
    return Response.json({ error: "Could not read the Excel file." }, { status: 400 });
  }
  const ws = wb.worksheets[0];
  if (!ws) return Response.json({ error: "The file has no sheets." }, { status: 400 });

  const cols: Record<string, number> = {};
  ws.getRow(1).eachCell((cell, col) => {
    cols[cellText(cell.value).toLowerCase()] = col;
  });
  const missing = ["keyword", "volume", "kd"].filter((h) => !cols[h]);
  if (missing.length) {
    return Response.json({ error: `Missing column(s): ${missing.join(", ")}. Expected Keyword, Volume, KD.` }, { status: 400 });
  }

  const byKeyword = new Map<string, { site_id: number; keyword: string; volume: number; difficulty: number }>();
  const errors: string[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const keyword = cellText(row.getCell(cols.keyword).value);
    const volumeRaw = cellText(row.getCell(cols.volume).value);
    const kdRaw = cellText(row.getCell(cols.kd).value);
    if (!keyword && !volumeRaw && !kdRaw) return;
    const volume = parseInteger(volumeRaw);
    const difficulty = parseInteger(kdRaw, 100);
    if (!keyword) errors.push(`Row ${n}: keyword is empty.`);
    else if (volume === null) errors.push(`Row ${n}: invalid volume "${volumeRaw}".`);
    else if (difficulty === null) errors.push(`Row ${n}: KD must be between 0 and 100.`);
    else byKeyword.set(keyword, { site_id: siteId, keyword, volume, difficulty });
  });

  const rows = [...byKeyword.values()];
  if (rows.length === 0) return Response.json({ error: "No valid rows found.", errors: errors.slice(0, 10) }, { status: 400 });

  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from("keywords").upsert(rows.slice(i, i + CHUNK), { onConflict: "site_id,keyword" });
    if (error) return Response.json({ error: error.code === "23503" ? "That site no longer exists." : error.message }, { status: 400 });
  }

  revalidatePath("/dashboard/sites", "layout");
  return Response.json({ imported: rows.length, skipped: errors.length, errors: errors.slice(0, 10) });
}
