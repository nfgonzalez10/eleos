import type { CmsAdapter, CmsImage, CmsSession, CmsSite } from "./types";

// Jonah CMS: classic PHP app. Login via form POST, assets listed as an HTML table,
// alt/title edited through the asset edit form.

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

function collectCookies(res: Response, jar: Map<string, string>) {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
  }
}

const cookieHeader = (jar: Map<string, string>) =>
  [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

async function auth(site: CmsSite, password: string): Promise<CmsSession> {
  if (!site.username || !password) throw new Error("Missing site credentials.");
  const jar = new Map<string, string>();

  const authUrl = `${site.site_url}/cms/index.php?m=users&a=login`;

  const first = await fetch(authUrl, {
    redirect: "manual",
    cache: "no-store",
  });
  collectCookies(first, jar);

  const res = await fetch(authUrl, {
    method: "POST",
    redirect: "manual",
    cache: "no-store",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: cookieHeader(jar),
    },
    body: new URLSearchParams({ username: site.username, password }).toString(),
  });
  collectCookies(res, jar);

  const location = res.headers.get("location") ?? "";
  if (res.status !== 302 || location.includes("a=login"))
    throw new Error("CMS login failed: check the site credentials.");
  return cookieHeader(jar);
}

function listUrl(site: CmsSite, params: Record<string, string>) {
  const assetUrl = `${site.site_url}/cms/index.php?p=publish&m=asset&a=list&l=324`;
  const url = new URL(assetUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

function editUrl(site: CmsSite, id: string, forPost: boolean) {
  const url = new URL(`${site.site_url}/cms/index.php`);
  url.searchParams.set("m", "asset");
  url.searchParams.set("a", "edit");
  url.searchParams.set("id", id);
  url.searchParams.set("l", "324");
  if (!forPost) url.searchParams.delete("p");
  return url;
}

async function fetchList(cookie: string, url: string) {
  const res = await fetch(url, {
    redirect: "manual",
    cache: "no-store",
    headers: { cookie },
  });
  if (res.status >= 300 && res.status < 400)
    throw new Error("CMS session rejected (redirected to login).");
  if (!res.ok) throw new Error(`CMS list request failed: ${res.status}`);
  return res.text();
}

function parseRows(html: string) {
  const rows: { id: string; imageUrl: string }[] = [];
  for (const block of html
    .split(/<tr class="record-table__row[^"]*"[^>]*>/)
    .slice(1)) {
    const id = block.match(/m=asset&(?:amp;)?a=edit&[^"]*?[&;]id=(\d+)/)?.[1];
    const imageUrl = block.match(
      /<a href="(https?:[^"]+)"[^>]*data-fancybox/,
    )?.[1];
    if (id && imageUrl) rows.push({ id, imageUrl: decode(imageUrl) });
  }
  return rows;
}

const totalOf = (html: string) =>
  Number(html.match(/footer-showing">[^<]*?of (\d+)/)?.[1]) || 0;

async function listAssets(cookie: string, site: CmsSite) {
  const html = await fetchList(cookie, listUrl(site, { per_page: "all" }));
  const seen = new Map(parseRows(html).map((r) => [r.id, r]));
  const total = totalOf(html);

  if (seen.size < total || html.includes("pagination__link")) {
    for (let page = 1; ; page++) {
      const rows = parseRows(
        await fetchList(
          cookie,
          listUrl(site, { per_page: "10", page: String(page) }),
        ),
      );
      const before = seen.size;
      for (const r of rows) seen.set(r.id, r);
      // Out-of-range pages wrap back to page 1, so no new ids means we're done.
      if (rows.length === 0 || (page > 1 && seen.size === before)) break;
      if (total && seen.size >= total) break;
    }
  }
  return [...seen.values()];
}

// Edit form fields as [name, value] pairs, in document order. Covers <input> and <textarea>
// (alt/title are textareas). Browsers drop the newline right after <textarea>, so we do too.
function parseForm(html: string) {
  const form = html.match(/<form\b[^>]*\bid="form"[\s\S]*?<\/form>/)?.[0];
  if (!form) throw new Error("Edit form not found (session expired?).");
  const fields: [string, string][] = [];
  for (const el of form.match(
    /<input\b[^>]*>|<textarea\b[\s\S]*?<\/textarea>/g,
  ) ?? []) {
    const isTextarea = el.startsWith("<textarea");
    const open = isTextarea ? el.match(/^<textarea\b[^>]*>/)![0] : el;
    const name = open.match(/\bname="([^"]*)"/)?.[1];
    const type = isTextarea
      ? "textarea"
      : (open.match(/\btype="([^"]*)"/)?.[1] ?? "text");
    if (!name || ["file", "button"].includes(type)) continue;
    if (["checkbox", "radio"].includes(type) && !/\bchecked\b/.test(open))
      continue;
    const raw = isTextarea
      ? el.slice(open.length, -"</textarea>".length).replace(/^\r?\n/, "")
      : (open.match(/\bvalue="([^"]*)"/)?.[1] ?? "");
    fields.push([name, decode(raw)]);
  }
  return fields;
}

async function getEditForm(cookie: string, site: CmsSite, id: string) {
  const res = await fetch(editUrl(site, id, false), {
    redirect: "manual",
    cache: "no-store",
    headers: { cookie },
  });
  if (!res.ok) throw new Error(`Could not load asset ${id}: ${res.status}`);
  return parseForm(await res.text());
}

async function getImages(
  cookie: CmsSession,
  site: CmsSite,
): Promise<CmsImage[]> {
  const assets = await listAssets(cookie, site);
  const out: CmsImage[] = [];
  const concurrency = 8;
  for (let i = 0; i < assets.length; i += concurrency) {
    const chunk = await Promise.all(
      assets.slice(i, i + concurrency).map(async (a) => {
        const form = Object.fromEntries(await getEditForm(cookie, site, a.id));
        return {
          id: a.id,
          imageUrl: a.imageUrl,
          displayName: form.display_name ?? "",
          altText: form.alt ?? "",
          titleText: form.title ?? "",
          type: form.location.split(".").pop() ?? null,
        };
      }),
    );
    out.push(...chunk);
  }
  return out;
}

async function updateAltText(
  cookie: CmsSession,
  site: CmsSite,
  { id, altText, titleText }: Pick<CmsImage, "id" | "altText" | "titleText">,
) {
  const current = await getEditForm(cookie, site, id);
  const existingTitle = current.find(([k]) => k === "title")?.[1] ?? "";
  const expected: Record<string, string> = {
    alt: altText,
    title: existingTitle.trim() !== "" ? existingTitle : titleText,
  };

  const fields = current.map(([k, v]): [string, string] => [
    k,
    k in expected ? expected[k] : v,
  ]);
  for (const [k, v] of Object.entries(expected)) {
    if (!fields.some(([f]) => f === k)) fields.push([k, v]);
  }

  const body = new FormData();
  for (const [k, v] of fields) body.append(k, v);
  const url = editUrl(site, id, true);
  const res = await fetch(url, {
    method: "POST",
    redirect: "manual",
    cache: "no-store",
    headers: {
      cookie,
      origin: new URL(site.site_url).origin,
      referer: url.toString(),
    },
    body,
  });
  if (res.status >= 400)
    throw new Error(`Update failed for asset ${id}: ${res.status}`);

  const after = Object.fromEntries(await getEditForm(cookie, site, id));
  if (after.alt !== expected.alt || after.title !== expected.title) {
    throw new Error(`Verification mismatch after updating asset ${id}.`);
  }
}

export const jonahAdapter: CmsAdapter = { auth, getImages, updateAltText };
