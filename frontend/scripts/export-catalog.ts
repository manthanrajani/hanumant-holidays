/**
 * Writes the site's built-in catalogue (src/lib/data) to backend/seed/catalog.json,
 * which `make seed` loads into the database. Run after editing the sample data:
 *   npm run export:catalog
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { homeFaqs, testimonials, themes } from "../src/lib/data/content";
import { destinations } from "../src/lib/data/destinations";
import { packages } from "../src/lib/data/packages";

const out = resolve(import.meta.dirname, "../../backend/seed/catalog.json");
const catalog = { destinations, packages, themes, testimonials, home_faqs: homeFaqs };
writeFileSync(out, JSON.stringify(catalog, null, 2) + "\n");
console.log(`Wrote ${destinations.length} destinations and ${packages.length} packages to ${out}`);
