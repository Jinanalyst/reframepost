import type { MetadataRoute } from "next";
import { pages } from "@/lib/discovery";
import { SITE, UPDATED } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(UPDATED + " UTC");
  return pages.map(([, path]) => ({ url: SITE + path, lastModified }));
}
