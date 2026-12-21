"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ImageIcon, KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ActionState } from "@/lib/action-state";
import { deleteSite, saveSite } from "./actions";

export type SiteRow = {
  id: number;
  cms_id: number;
  name: string;
  site_url: string;
  auth_url: string;
  assets_url: string;
  username: string;
};
export type CmsOption = { id: number; name: string };

function Field({
  name,
  label,
  error,
  ...props
}: {
  name: string;
  label: string;
  error?: string;
} & React.ComponentProps<"input">) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function SiteForm({
  site,
  cms,
  onDone,
}: {
  site: SiteRow | null;
  cms: CmsOption[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    saveSite,
    null,
  );
  const [cmsId, setCmsId] = useState<string>(site ? String(site.cms_id) : "");
  const errors = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) {
      toast.success(site ? "Site updated" : "Site created");
      onDone();
    } else if (state?.error && !state.fieldErrors) {
      toast.error(state.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.nonce]);

  return (
    <form action={action} className="space-y-4">
      {site && <input type="hidden" name="id" value={site.id} />}
      <input type="hidden" name="cms_id" value={cmsId} />
      <div className="space-y-2">
        <Label>CMS</Label>
        <Select value={cmsId} onValueChange={(v) => setCmsId(v ?? "")}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a CMS">
              {(v: string) =>
                cms.find((c) => String(c.id) === v)?.name ?? "Select a CMS"
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {cms.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.cms_id && (
          <p className="text-sm text-destructive">{errors.cms_id}</p>
        )}
      </div>
      <Field
        name="name"
        label="Property name"
        defaultValue={site?.name}
        error={errors.name}
        required
      />
      <Field
        name="site_url"
        label="Site URL"
        type="url"
        defaultValue={site?.site_url}
        error={errors.site_url}
        required
      />
      <Field
        name="username"
        label="Username"
        defaultValue={site?.username}
        error={errors.username}
        autoComplete="off"
        required
      />
      <Field
        name="password"
        label={site ? "Password (leave blank to keep current)" : "Password"}
        type="password"
        autoComplete="new-password"
        error={errors.password}
        required={!site}
      />
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SitesTable({
  rows,
  cms,
}: {
  rows: SiteRow[];
  cms: CmsOption[];
}) {
  const [editing, setEditing] = useState<SiteRow | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<SiteRow | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [, startTransition] = useTransition();

  const names = new Map(cms.map((c) => [c.id, c.name]));
  const visible =
    filter === "all" ? rows : rows.filter((r) => String(r.cms_id) === filter);

  const openForm = (row: SiteRow | null) => {
    setEditing(row);
    setOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    startTransition(async () => {
      const res = await deleteSite(target.id);
      if (res?.ok) toast.success("Site deleted");
      else toast.error(res?.error ?? "Could not delete site");
      setDeleting(null);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Sites</h1>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(v) => setFilter(v ?? "all")}>
            <SelectTrigger className="w-44">
              <SelectValue>
                {(v: string) =>
                  v === "all" ? "All CMS" : (names.get(Number(v)) ?? "All CMS")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All CMS</SelectItem>
              {cms.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => openForm(null)} disabled={cms.length === 0}>
            <Plus /> New site
          </Button>
        </div>
      </div>
      {cms.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Create a CMS first to add sites.
        </p>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>CMS</TableHead>
            <TableHead>Property</TableHead>
            <TableHead>Site URL</TableHead>
            <TableHead>Username</TableHead>
            <TableHead>Password</TableHead>
            <TableHead className="w-40 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={8}
                className="text-center text-muted-foreground"
              >
                No sites.
              </TableCell>
            </TableRow>
          )}
          {visible.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">
                {names.get(row.cms_id)}
              </TableCell>
              <TableCell className="max-w-48 truncate">{row.name}</TableCell>
              <TableCell className="max-w-48 truncate">
                {row.site_url}
              </TableCell>
              <TableCell>{row.username}</TableCell>
              <TableCell>••••••</TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Keywords"
                  nativeButton={false}
                  render={<Link href={`/dashboard/sites/${row.id}/keywords`} />}
                >
                  <KeyRound />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Images"
                  nativeButton={false}
                  render={<Link href={`/dashboard/sites/${row.id}/images`} />}
                >
                  <ImageIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit"
                  onClick={() => openForm(row)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete"
                  onClick={() => setDeleting(row)}
                >
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit site" : "New site"}</DialogTitle>
          </DialogHeader>
          {open && (
            <SiteForm
              key={editing?.id ?? "new"}
              site={editing}
              cms={cms}
              onDone={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete site?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.site_url} and its stored password will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
