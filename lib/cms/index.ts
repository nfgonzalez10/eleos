import { jonahAdapter } from "./jonah";
import type { CmsAdapter } from "./types";

// One adapter per CMS (keyed by lowercase `cms.name`). Every site of that CMS shares it.
const adapters: Record<string, CmsAdapter> = {
  jonah: jonahAdapter,
};

export function getAdapter(cmsName: string): CmsAdapter {
  const adapter = adapters[cmsName.trim().toLowerCase()];
  if (!adapter) throw new Error(`Images are not supported for CMS "${cmsName}".`);
  return adapter;
}

export function isCmsSupported(cmsName: string) {
  return cmsName.trim().toLowerCase() in adapters;
}

export type { CmsAdapter, CmsImage, CmsSession, CmsSite } from "./types";
