/** Admin API types. These mirror backend/app/schemas/admin.py and auth.py. */

export type Region = "india" | "international";
export type TourType = "group" | "private" | "customisable";
export type MealPlan = "veg" | "jain" | "veg_jain" | "mixed";
export type PriceUnit = "per_person_twin" | "per_couple";
export type DepartureStatus = "open" | "filling_fast" | "sold_out" | "closed";
export type EnquiryType = "quick" | "package" | "custom" | "contact" | "group" | "booking";
export type EnquiryStatus = "new" | "contacted" | "quoted" | "won" | "lost" | "spam";
export type BookingStatus = "pending_payment" | "partially_paid" | "confirmed" | "cancelled" | "refunded" | "completed";
export type PaymentStatus = "created" | "captured" | "failed" | "refunded";
export type UserRole = "admin" | "staff";

export type Page<T> = { items: T[]; total: number; page: number; page_size: number; pages: number };

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
};

export type Timestamps = { created_at: string; updated_at: string };

export type Seo = { seo_title?: string | null; seo_description?: string | null; og_image_url?: string | null };

// ---------- packages ----------

export type ImageIn = { url: string; alt: string; width?: number | null; height?: number | null; blur_data_url?: string | null };
export type ItineraryDayIn = {
  title: string;
  description: string;
  meals: ("B" | "L" | "D")[];
  overnight_city?: string | null;
  hotel_name?: string | null;
  activities: string[];
  optional_activities: string[];
};
export type HotelIn = { city: string; hotel_name: string; star_category: number; nights: number; note?: string | null };
export type FaqIn = { question: string; answer: string };

export type PackageIn = Seo & {
  slug?: string | null;
  code: string;
  title: string;
  summary: string;
  description: string;
  region: Region;
  tour_type: TourType;
  duration_days: number;
  duration_nights: number;
  route: string[];
  start_city: string;
  end_city: string;
  highlights: string[];
  includes_flights: boolean;
  includes_hotel: boolean;
  includes_meals: boolean;
  includes_transfers: boolean;
  includes_sightseeing: boolean;
  meal_plan: MealPlan;
  base_price: number;
  original_price?: number | null;
  price_unit: PriceUnit;
  rating_avg: number;
  rating_count: number;
  is_featured: boolean;
  is_bestseller: boolean;
  is_featured_of_month: boolean;
  is_published: boolean;
  sort_order: number;
  cancellation_policy_id?: string | null;
  destination_ids: string[];
  theme_ids: string[];
  images: ImageIn[];
  itinerary: ItineraryDayIn[];
  inclusions: string[];
  exclusions: string[];
  hotels: HotelIn[];
  faqs: FaqIn[];
};

export type PackageAdminOut = PackageIn &
  Timestamps & {
    id: string;
    slug: string;
    cover_image: string;
    images: (ImageIn & { id: string; sort_order: number })[];
    itinerary: (ItineraryDayIn & { id: string; day_number: number })[];
  };

export type PackageRow = {
  id: string;
  slug: string;
  code: string;
  title: string;
  region: Region;
  tour_type: TourType;
  duration_days: number;
  base_price: number;
  cover_image: string;
  is_published: boolean;
  is_bestseller: boolean;
  upcoming_departures: number;
  next_departure: string | null;
  updated_at: string;
};

export type DepartureIn = {
  start_date: string;
  end_date?: string | null;
  total_seats: number;
  price_twin: number;
  price_triple: number;
  price_single: number;
  price_child_with_bed: number;
  price_child_no_bed: number;
  price_infant: number;
  tags: string[];
  closed: boolean;
};

export type Departure = Omit<DepartureIn, "closed" | "end_date"> & {
  id: string;
  package_id: string;
  end_date: string;
  booked_seats: number;
  seats_left: number;
  status: DepartureStatus;
};

// ---------- CRM ----------

export type EnquiryRow = {
  id: string;
  reference_id: string;
  type: EnquiryType;
  status: EnquiryStatus;
  name: string;
  phone: string;
  email: string | null;
  package_title: string | null;
  destination: string | null;
  travel_month: string | null;
  travellers: number;
  assigned_to_name: string | null;
  follow_up_at: string | null;
  source_page: string | null;
  utm_source: string | null;
  created_at: string;
};

export type EnquiryNote = { id: string; body: string; author_name: string | null; created_at: string };

export type EnquiryDetail = EnquiryRow & {
  city: string | null;
  package_id: string | null;
  package_slug: string | null;
  destinations: string[];
  travel_date_from: string | null;
  travel_date_to: string | null;
  adults: number | null;
  children: number;
  child_ages: number[];
  infants: number;
  budget_per_person: number | null;
  hotel_category: string | null;
  meal_preference: string | null;
  interests: string[];
  occasion: string | null;
  message: string | null;
  preferred_contact_time: string | null;
  extra: Record<string, unknown>;
  utm_medium: string | null;
  utm_campaign: string | null;
  assigned_to_id: string | null;
  lost_reason: string | null;
  notes: EnquiryNote[];
  updated_at: string;
};

export type BookingRow = {
  id: string;
  booking_ref: string;
  status: BookingStatus;
  package_title: string;
  start_date: string;
  contact_name: string;
  contact_phone: string;
  travellers_count: number;
  amount_total: number;
  amount_paid: number;
  amount_due: number;
  needs_attention: boolean;
  created_at: string;
};

export type Traveller = {
  id: string;
  full_name: string;
  gender: string | null;
  age: number | null;
  dob: string | null;
  id_type: string | null;
  id_number_masked: string | null;
  meal_preference: string | null;
};

export type Payment = {
  id: string;
  kind: "charge" | "refund";
  provider: string;
  order_id: string | null;
  payment_id: string | null;
  refund_id: string | null;
  amount: number;
  status: PaymentStatus;
  method: string | null;
  paid_at: string | null;
  created_at: string;
};

export type BookingDetail = BookingRow & {
  package_id: string;
  package_slug: string;
  departure_id: string;
  end_date: string;
  contact_email: string;
  room_sharing: "twin" | "triple" | "single";
  adults: number;
  children_with_bed: number;
  children_no_bed: number;
  infants: number;
  price_breakup: Record<string, unknown>;
  amount_refunded: number;
  payment_mode: string;
  hold_expires_at: string | null;
  coupon_code: string | null;
  notes: string | null;
  travellers: Traveller[];
  payments: Payment[];
  suggested_refund: number | null;
  updated_at: string;
};

// ---------- dashboard / system ----------

export type CountByKey = { key: string; count: number };

export type Dashboard = {
  date_from: string;
  date_to: string;
  enquiries_today: number;
  enquiries_7d: number;
  enquiries_30d: number;
  enquiries_in_range: number;
  enquiries_won: number;
  conversion_rate: number;
  follow_ups_due: number;
  bookings_in_range: number;
  revenue_in_range: number;
  pending_payment_holds: number;
  bookings_needing_attention: number;
  enquiries_by_status: CountByKey[];
  enquiries_by_source: CountByKey[];
  enquiries_by_day: CountByKey[];
  top_packages: { package_id: string; title: string; slug: string; enquiries: number; bookings: number; revenue: number }[];
  upcoming_departures: {
    departure_id: string;
    package_title: string;
    start_date: string;
    total_seats: number;
    booked_seats: number;
    status: DepartureStatus;
  }[];
};

export type SiteSettings = {
  name: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  socials: Record<string, string>;
  stats: { label: string; value: number; suffix: string }[];
  google_rating: number;
  google_reviews: number;
  branches: { city: string; address: string; phone: string }[];
  accreditations: string[];
  gst_number: string;
  cancellation_policy: string[];
};

export type AuditLog = {
  id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  summary: string | null;
  diff: Record<string, unknown>;
  created_at: string;
};

export type Upload = { url: string; width: number; height: number; blur_data_url: string };

/** Light rows used to fill pickers (destinations, themes, policies) in the package editor. */
export type Option = { id: string; name: string };

export type CancellationPolicy = Timestamps & {
  id: string;
  name: string;
  slabs: { days_before: number; refund_percent: number }[];
  terms: string;
};

// ---------- booking slips (office bookings with a bill) ----------

export type SlipPaymentMode = "cash" | "upi" | "online" | "bank_transfer" | "card" | "cheque";

export interface SlipPayment {
  amount: number;
  mode: SlipPaymentMode;
  paid_on: string | null;
  note: string | null;
}

export type TravelClass = "ac" | "non_ac";

export interface SlipPassenger {
  name: string;
  gender: "M" | "F" | null;
  age: number | null;
  /** 12 digits, no spaces */
  aadhaar: string | null;
}

/** Train and hotel details and the passenger list, as on the printed booking form. */
export interface BookingSlipForm {
  alt_mobile: string | null;
  train_class: TravelClass | null;
  room_type: TravelClass | null;
  room_share_min: number | null;
  room_share_max: number | null;
  passengers: SlipPassenger[];
}

export interface BookingSlipRow {
  id: string;
  slip_no: number;
  customer_name: string;
  mobile: string;
  tour_name: string;
  booking_date: string;
  tour_date: string | null;
  adults: number;
  children: number;
  amount_total: number;
  amount_paid: number;
  amount_due: number;
  created_at: string;
}

export interface BookingSlip extends BookingSlipRow, BookingSlipForm {
  package_id: string | null;
  package_title: string | null;
  adult_price: number;
  child_price: number;
  payments: SlipPayment[];
  notes: string | null;
  bill_url: string;
  booking_form_url: string;
  created_by_name: string | null;
  updated_at: string;
}

export interface BookingSlipIn extends BookingSlipForm {
  package_id: string | null;
  tour_name: string;
  customer_name: string;
  mobile: string;
  booking_date: string;
  tour_date: string | null;
  adults: number;
  children: number;
  adult_price: number;
  child_price: number;
  payments: SlipPayment[];
  notes: string | null;
}
