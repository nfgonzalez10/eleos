"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionState } from "@/lib/action-state";
import { deleteCms, saveCms } from "./actions";

export type CmsRow = { id: number; name: string; updated_at: string; sites: number };

function CmsForm({ cms, onDone }: { cms: CmsRow | null; onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCms, null);

  useEffect(() => {
    if (state?.ok) {
      toast.success(cms ? "CMS updated" : "CMS created");
      onDone();
    } else if (state?.error && !state.fieldErrors) {
      toast.error(state.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.nonce]);

  return (
    <form action={action} className="space-y-4">
      {cms && <input type="hidden" name="id" value={cms.id} />}
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={cms?.name ?? ""} required autoFocus />
        {state?.fieldErrors?.name && <p className="text-sm text-destructive">{state.fieldErrors.name}</p>}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CmsTable({ rows }: { rows: CmsRow[] }) {
  const [editing, setEditing] = useState<CmsRow | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<CmsRow | null>(null);
  const [, startTransition] = useTransition();

  const openForm = (row: CmsRow | null) => {
    setEditing(row);
    setOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    startTransition(async () => {
      const res = await deleteCms(target.id);
      if (res?.ok) toast.success("CMS deleted");
      else toast.error(res?.error ?? "Could not delete CMS");
      setDeleting(null);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">CMS</h1>
        <Button onClick={() => openForm(null)}>
          <Plus /> New CMS
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Sites</TableHead>
            <TableHead>Updated</TableHead>
            <TableHead className="w-24 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                No CMS yet.
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">{row.name}</TableCell>
              <TableCell>{row.sites}</TableCell>
              <TableCell>{new Date(row.updated_at).toLocaleString()}</TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openForm(row)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(row)}>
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
            <DialogTitle>{editing ? "Edit CMS" : "New CMS"}</DialogTitle>
          </DialogHeader>
          {open && <CmsForm key={editing?.id ?? "new"} cms={editing} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
