import {
  BadgePercent,
  CalendarCheck,
  CircleHelp,
  History,
  Image,
  Inbox,
  LayoutDashboard,
  MapPin,
  Map as MapIcon,
  MessageSquareQuote,
  Newspaper,
  Package,
  ReceiptText,
  ScrollText,
  Settings,
  Tags,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const adminNav: NavGroup[] = [
  { label: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "Sales",
    items: [
      { href: "/admin/enquiries", label: "Enquiries", icon: Inbox },
      { href: "/admin/custom-trips", label: "Custom trips", icon: MapIcon },
      { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
      { href: "/admin/booking-slips", label: "Booking slips", icon: ReceiptText },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/packages", label: "Packages", icon: Package },
      { href: "/admin/destinations", label: "Destinations", icon: MapPin },
      { href: "/admin/themes", label: "Themes", icon: Tags },
      { href: "/admin/cancellation-policies", label: "Cancellation policies", icon: ScrollText },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/admin/testimonials", label: "Testimonials", icon: MessageSquareQuote },
      { href: "/admin/faqs", label: "FAQs", icon: CircleHelp },
      { href: "/admin/blog", label: "Blog", icon: Newspaper },
      { href: "/admin/banners", label: "Banners", icon: Image },
      { href: "/admin/coupons", label: "Coupons", icon: BadgePercent },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/settings", label: "Site settings", icon: Settings, adminOnly: true },
      { href: "/admin/users", label: "Team", icon: UsersRound, adminOnly: true },
      { href: "/admin/activity", label: "Activity log", icon: History, adminOnly: true },
    ],
  },
];
