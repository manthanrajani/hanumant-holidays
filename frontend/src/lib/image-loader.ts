/**
 * Custom next/image loader: let the image CDN resize and pick the format
 * (AVIF/WebP) at the edge instead of re-encoding on our server.
 *
 * - Unsplash (imgix)  → ?w=&q=&auto=format
 * - Cloudinary        → /upload/f_auto,q_,w_/
 * - Local /public     → served as-is (pre-sized at build time)
 */
export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  const q = quality ?? 75;
  if (src.startsWith("https://images.unsplash.com/")) {
    const u = new URL(src);
    u.searchParams.set("w", String(width));
    u.searchParams.set("q", String(q));
    u.searchParams.set("auto", "format");
    if (!u.searchParams.has("fit")) u.searchParams.set("fit", "crop");
    return u.toString();
  }
  if (src.includes("res.cloudinary.com") && src.includes("/upload/")) {
    return src.replace("/upload/", `/upload/f_auto,q_${q},w_${width}/`);
  }
  return `${src}?w=${width}`;
}
