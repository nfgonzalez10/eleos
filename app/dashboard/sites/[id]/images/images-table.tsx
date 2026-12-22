"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, RefreshCw, Sparkles, Upload } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  generateImages,
  pushImages,
  refetchImages,
  saveImage,
  type ImagesResult,
} from "./actions";

export type ImageRow = {
  id: number;
  image_url: string;
  alt_text: string;
  title_text: string;
  current_alt: string;
  current_title: string;
  status: string;
  error: string | null;
};

const GENERATE_BATCH = 10;
const PUSH_BATCH = 25;

const statusLabel: Record<string, string> = {
  fetched: "Fetched",
  generated: "Ready to update",
  pushed: "Updated",
  error: "Error",
};

async function inBatches(
  ids: number[],
  size: number,
  run: (batch: number[]) => Promise<ImagesResult>,
  onProgress: (done: number) => void,
) {
  let count = 0;
  let failed = 0;
  for (let i = 0; i < ids.length; i += size) {
    const res = await run(ids.slice(i, i + size));
    if (!res.ok) return { error: res.error ?? "Request failed", count, failed };
    count += res.count ?? 0;
    failed += res.failed ?? 0;
    onProgress(Math.min(i + size, ids.length));
  }
  return { error: null, count, failed };
}

export function ImagesTable({
  site,
  supported,
  cmsName,
  rows,
}: {
  site: { id: number; site_url: string };
  supported: boolean;
  cmsName: string;
  rows: ImageRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "refetch" | "generate" | "push">(
    null,
  );
  const [progress, setProgress] = useState("");
  const [saving, setSaving] = useState(0);
  const [confirmPush, setConfirmPush] = useState(false);
  const [chooseScope, setChooseScope] = useState(false);

  const pending = rows.filter(
    (r) => r.status === "generated" || r.status === "error",
  );
  const hasReady = rows.some((r) => r.status === "generated");
  const unprocessed = rows.filter(
    (r) => r.status === "fetched" || r.status === "error",
  );
  const disabled = busy !== null || saving > 0 || !supported;

  const refetch = async () => {
    setBusy("refetch");
    setProgress("Fetching images from the CMS…");
    const res = await refetchImages(site.id);
    if (res.ok) toast.success(`${res.count} images fetched`);
    else toast.error(res.error ?? "Could not fetch images");
    setBusy(null);
    router.refresh();
  };

  const startGenerate = () =>
    hasReady ? setChooseScope(true) : generate(rows.map((r) => r.id));

  const generate = async (ids: number[]) => {
    setChooseScope(false);
    setBusy("generate");
    const out = await inBatches(
      ids,
      GENERATE_BATCH,
      (batch) => generateImages(site.id, batch),
      (done) => setProgress(`Generating ${done}/${ids.length}…`),
    );
    if (out.error) toast.error(out.error);
    else
      toast.success(`Generated text for ${out.count} images`, {
        description: out.failed ? `${out.failed} not generated` : undefined,
      });
    setBusy(null);
    router.refresh();
  };

  const push = async () => {
    setConfirmPush(false);
    setBusy("push");
    const ids = pending.map((r) => r.id);
    const out = await inBatches(
      ids,
      PUSH_BATCH,
      (batch) => pushImages(site.id, batch),
      (done) => setProgress(`Updating ${done}/${ids.length}…`),
    );
    if (out.error) toast.error(out.error);
    else if (out.failed)
      toast.warning(`${out.count} updated, ${out.failed} failed`);
    else toast.success(`${out.count} images updated in the CMS`);
    setBusy(null);
    router.refresh();
  };

  const save = async (row: ImageRow, alt: string, title: string) => {
    if (alt === row.alt_text && title === row.title_text) return;
    setSaving((n) => n + 1);
    const res = await saveImage(site.id, row.id, alt, title);
    setSaving((n) => n - 1);
    if (!res.ok) toast.error(res.error ?? "Could not save");
    else router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Link
          href="/dashboard/sites"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
        >
          <ArrowLeft className="size-4" /> Sites
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Images</h1>
            <p className="text-sm text-muted-foreground">{site.site_url}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={refetch} disabled={disabled}>
              <RefreshCw
                className={busy === "refetch" ? "animate-spin" : undefined}
              />{" "}
              {rows.length ? "Refetch images" : "Fetch images"}
            </Button>
            <Button
              variant="outline"
              onClick={startGenerate}
              disabled={disabled || rows.length === 0}
            >
              <Sparkles /> Generate with AI
            </Button>
          </div>
        </div>
      </div>

      {!supported && (
        <p className="text-sm text-destructive">
          Images are not supported for the “{cmsName}” CMS yet.
        </p>
      )}
      {busy && <p className="text-sm text-muted-foreground">{progress}</p>}

      {pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
          <p className="text-sm">
            {pending.length} image{pending.length === 1 ? "" : "s"} ready.
            Review or edit the alt and title text below, then update the CMS.
            Existing titles in the CMS are kept.
          </p>
          <Button onClick={() => setConfirmPush(true)} disabled={disabled}>
            <Upload /> Update {pending.length} in CMS
          </Button>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">ID</TableHead>
            <TableHead className="w-28">Image</TableHead>
            <TableHead>Alt text</TableHead>
            <TableHead>Title text</TableHead>
            <TableHead className="w-36">CMS Alt Text</TableHead>
            <TableHead className="w-36">CMS Title Text</TableHead>
            <TableHead className="w-36">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="text-center text-muted-foreground"
              >
                No images yet. Fetch them from the CMS.
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => (
            <ImageRowView key={row.id} row={row} onSave={save} />
          ))}
        </TableBody>
      </Table>

      <AlertDialog open={chooseScope} onOpenChange={setChooseScope}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Generate with AI</AlertDialogTitle>
            <AlertDialogDescription>
              Some images are already Ready to update. Generate text for only
              the fetched images, or for all images and overwrite the existing
              text?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="outline"
              disabled={unprocessed.length === 0}
              onClick={() => generate(unprocessed.map((r) => r.id))}
            >
              Only fetched images ({unprocessed.length})
            </Button>
            <Button onClick={() => generate(rows.map((r) => r.id))}>
              All images ({rows.length})
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmPush} onOpenChange={setConfirmPush}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Update {pending.length} images in the CMS?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This writes the alt and title text to {site.site_url}. Titles that
              already exist in the CMS are not overwritten.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={push}>Update</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Truncated text that shows the full value in a tooltip on hover or focus.
function TruncatedCell({ text }: { text: string }) {
  if (!text) return null;
  return (
    <Tooltip>
      <TooltipTrigger className="block max-w-full truncate text-left">
        {text}
      </TooltipTrigger>
      <TooltipContent className="max-w-md break-words whitespace-normal">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

function ImageRowView({
  row,
  onSave,
}: {
  row: ImageRow;
  onSave: (row: ImageRow, alt: string, title: string) => void;
}) {
  const [alt, setAlt] = useState(row.alt_text);
  const [title, setTitle] = useState(row.title_text);
  const [seen, setSeen] = useState({
    alt: row.alt_text,
    title: row.title_text,
  });
  // Sync local edits when the server values change (generation, refetch).
  if (seen.alt !== row.alt_text || seen.title !== row.title_text) {
    setSeen({ alt: row.alt_text, title: row.title_text });
    setAlt(row.alt_text);
    setTitle(row.title_text);
  }

  return (
    <TableRow>
      <TableCell>{row.id}</TableCell>
      <TableCell>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={row.image_url}
          alt=""
          loading="lazy"
          className="h-16 w-24 rounded border object-contain"
        />
      </TableCell>
      <TableCell>
        <Input
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={() => onSave(row, alt, title)}
          aria-label="Alt text"
        />
      </TableCell>
      <TableCell>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => onSave(row, alt, title)}
          aria-label="Title text"
        />
      </TableCell>
      <TableCell className="max-w-xs truncate">
        <TruncatedCell text={row.current_alt} />
      </TableCell>
      <TableCell className="max-w-xs truncate">
        <TruncatedCell text={row.current_title} />
      </TableCell>
      <TableCell>
        <Badge
          variant={
            row.status === "error"
              ? "destructive"
              : row.status === "pushed"
                ? "secondary"
                : "outline"
          }
          title={row.error ?? undefined}
        >
          {statusLabel[row.status] ?? row.status}
        </Badge>
        {row.error && (
          <p className="mt-1 text-xs text-destructive">{row.error}</p>
        )}
      </TableCell>
    </TableRow>
  );
}
