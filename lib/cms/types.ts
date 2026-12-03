export type CmsSite = {
  id: number;
  site_url: string;
  auth_url: string;
  assets_url: string;
  username: string;
};

export type CmsImage = {
  id: string;
  imageUrl: string;
  altText: string;
  titleText: string;
  type: string | null;
};

// Opaque, adapter-specific credentials returned by auth (e.g. a cookie header).
export type CmsSession = string;

export interface CmsAdapter {
  auth(site: CmsSite, password: string): Promise<CmsSession>;
  getImages(session: CmsSession, site: CmsSite): Promise<CmsImage[]>;
  // Must keep an existing non-empty title and verify the update.
  updateAltText(session: CmsSession, site: CmsSite, image: Pick<CmsImage, "id" | "altText" | "titleText">): Promise<void>;
}
