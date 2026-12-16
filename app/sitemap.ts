import type { MetadataRoute } from "next";
import { pages } from "@/lib/discovery";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map(([, path]) => ({ url: SITE + path }));
}
