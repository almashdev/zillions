import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/decorator/dashboard", "/account/", "/api/", "/cart", "/checkout"],
    },
    sitemap: "https://zillions.ca/sitemap.xml",
  };
}
