import { z } from "zod";

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(80),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
  destination: z.string().trim().max(120).optional(),
  travel_month: z.string().optional(),
  travellers: z.coerce.number().int().min(1).max(60).optional(),
  message: z.string().trim().max(1000).optional(),
  // honeypot: real users never fill this
  website: z.string().max(0).optional(),
});

export type EnquiryInput = z.input<typeof enquirySchema>;
export type EnquiryPayload = z.output<typeof enquirySchema> & {
  type: "quick" | "package" | "custom" | "contact" | "booking";
  package_slug?: string;
  extra?: Record<string, unknown>;
  // Used by the Customized Tour form; the API maps them onto their own columns.
  destinations?: string[];
  travel_date_from?: string;
  adults?: number;
  children?: number;
  hotel_category?: string;
};

export interface EnquiryResult {
  reference_id: string;
  status: "new";
}

/**
 * POST /api/v1/enquiries, straight from the browser so the backend's per-visitor rate limit sees the real IP.
 * NEXT_PUBLIC_API_URL may be the API origin or end in /api/v1. Unset, a local mock returns a made-up reference.
 */
export async function submitEnquiry(payload: EnquiryPayload): Promise<EnquiryResult> {
  const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
  const { website: _honeypot, ...body } = payload;
  void _honeypot;
  if (api) {
    const res = await fetch(`${api}/api/v1/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, source_page: window.location.pathname }),
    });
    if (!res.ok) {
      const err: { detail?: string; fields?: Record<string, string> } = await res.json().catch(() => ({}));
      const fieldMsg = err.fields ? Object.values(err.fields)[0] : undefined;
      throw new Error(fieldMsg ?? err.detail ?? "Could not send your enquiry. Please try again or WhatsApp us.");
    }
    return res.json();
  }
  await new Promise((r) => setTimeout(r, 900));
  const n = Math.floor(100000 + Math.random() * 899999);
  return { reference_id: `HH-ENQ-${new Date().getFullYear()}-${n}`, status: "new" };
}
