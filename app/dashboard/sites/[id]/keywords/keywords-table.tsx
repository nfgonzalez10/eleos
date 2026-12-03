"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionState } from "@/lib/action-state";
import { deleteKeywords, saveKeyword } from "./actions";

export type KeywordRow = { id: number; keyword: string; volume: number; difficulty: number };

function KeywordForm({ siteId, row, onDone }: { siteId: number; row: KeywordRow | null; onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveKeyword, null);
  const errors = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) {
      toast.success(row ? "Keyword updated" : "Keyword added");
      onDone();
    } else if (state?.error && !state.fieldErrors) {
      toast.error(state.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.nonce]);

  const fields = [
    { name: "keyword", label: "Keyword", value: row?.keyword, type: "text" },
    { name: "volume", label: "Volume", value: row?.volume ?? 0, type: "number" },
    { name: "difficulty", label: "KD (0-100)", value: row?.difficulty ?? 0, type: "number" },
  ] as const;

  return (
    <form action={action} className="space-y-4">
      {row && <input type="hidden" name="id" value={row.id} />}
      <input type="hidden" name="site_id" value={siteId} />
      {fields.map((f) => (
        <div key={f.name} className="space-y-2">
          <Label htmlFor={f.name}>{f.label}</Label>
          <Input
            id={f.name}
            name={f.name}
            type={f.type}
            defaultValue={f.value}
            min={f.type === "number" ? 0 : undefined}
            max={f.name === "difficulty" ? 100 : undefined}
            required={f.name === "keyword"}
          />
          {errors[f.name] && <p className="text-sm text-destructive">{errors[f.name]}</p>}
        </div>
      ))}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function KeywordsTable({
  site,
  rows,
  total,
  page,
  pageSize,
  q,
}: {
  site: { id: number; site_url: string };
  rows: KeywordRow[];
  total: number;
  page: number;
  pageSize: number;
  q: string;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<KeywordRow | null>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<number[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [, startTransition] = useTransition();

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return `/dashboard/sites/${site.id}/keywords${s ? `?${s}` : ""}`;
  };

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const openForm = (row: KeywordRow | null) => {
    setEditing(row);
    setOpen(true);
  };

  const runDelete = () => {
    const ids = confirmDelete;
    if (!ids) return;
    startTransition(async () => {
      const res = await deleteKeywords(site.id, ids);
      if (res?.ok) {
        toast.success(`${ids.length} keyword${ids.length === 1 ? "" : "s"} deleted`);
        setSelected(new Set());
      } else toast.error(res?.error ?? "Could not delete");
      setConfirmDelete(null);
    });
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch(`/dashboard/sites/${site.id}/keywords/import`, { method: "POST", body });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Import failed", { description: json.errors?.join("\n") });
      } else {
        toast.success(`Imported ${json.imported} keywords`, {
          description: json.skipped ? `${json.skipped} row(s) skipped:\n${json.errors.join("\n")}` : undefined,
        });
        router.refresh();
      }
    } catch {
      toast.error("Import failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Link href="/dashboard/sites" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" /> Sites
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Keywords</h1>
            <p className="text-sm text-muted-foreground">{site.site_url}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selected.size > 0 && (
              <Button variant="destructive" onClick={() => setConfirmDelete([...selected])}>
                <Trash2 /> Delete ({selected.size})
              </Button>
            )}
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={onFile} />
            <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Upload /> {uploading ? "Importing…" : "Import"}
            </Button>
            <Button variant="outline" nativeButton={false} render={<a href={`/dashboard/sites/${site.id}/keywords/export`} download />}>
              <Download /> Export
            </Button>
            <Button onClick={() => openForm(null)}>
              <Plus /> Add keyword
            </Button>
          </div>
        </div>
      </div>

      <form method="get" className="flex max-w-sm gap-2">
        <Input name="q" defaultValue={q} placeholder="Search keywords…" />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">Import expects an .xlsx with columns Keyword, Volume, KD. Existing keywords are updated.</p>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                aria-label="Select all"
                checked={allSelected}
                onCheckedChange={(on) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    rows.forEach((r) => (on ? next.add(r.id) : next.delete(r.id)));
                    return next;
                  })
                }
              />
            </TableHead>
            <TableHead>Keyword</TableHead>
            <TableHead className="text-right">Volume</TableHead>
            <TableHead className="text-right">KD</TableHead>
            <TableHead className="w-24 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
                No keywords.
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <Checkbox aria-label="Select row" checked={selected.has(row.id)} onCheckedChange={(on) => toggle(row.id, !!on)} />
              </TableCell>
              <TableCell className="font-medium">{row.keyword}</TableCell>
              <TableCell className="text-right">{row.volume.toLocaleString()}</TableCell>
              <TableCell className="text-right">{row.difficulty}</TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openForm(row)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setConfirmDelete([row.id])}>
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {total.toLocaleString()} keyword{total === 1 ? "" : "s"} · page {page} of {pages}
        </span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} nativeButton={false} render={<Link href={href(page - 1)} />}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= pages} nativeButton={false} render={<Link href={href(page + 1)} />}>
            Next
          </Button>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit keyword" : "Add keyword"}</DialogTitle>
          </DialogHeader>
          {open && <KeywordForm key={editing?.id ?? "new"} siteId={site.id} row={editing} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {confirmDelete?.length} keyword(s)?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={runDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
