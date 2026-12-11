export const mainNav = [
  { label: "India", href: "/destinations?region=india", mega: "india" as const },
  { label: "International", href: "/destinations?region=international", mega: "international" as const },
  { label: "Group Tours", href: "/group-tours" },
  { label: "Yatra", href: "/yatra" },
  { label: "Honeymoon", href: "/honeymoon" },
  { label: "Plan my trip", href: "/customised-tour" },
];

export const footerNav = {
  Company: [
    { label: "About us", href: "/about" },
    { label: "Contact & branches", href: "/contact" },
    { label: "Wishlist", href: "/wishlist" },
    { label: "Plan my trip", href: "/customised-tour" },
  ],
  Tours: [
    { label: "All tours", href: "/tours" },
    { label: "Group tours", href: "/group-tours" },
    { label: "Honeymoon", href: "/honeymoon" },
    { label: "Family holidays", href: "/tours?theme=family" },
    { label: "International", href: "/tours?region=international" },
  ],
  Yatra: [
    { label: "Char Dham Yatra", href: "/tours/char-dham-yatra-11-days" },
    { label: "Do Dham Yatra", href: "/tours/do-dham-kedarnath-badrinath-6-days" },
    { label: "Kashi – Ayodhya", href: "/tours/kashi-ayodhya-prayagraj-5-days" },
    { label: "All yatras", href: "/yatra" },
  ],
  Support: [
    { label: "FAQs", href: "/#faq" },
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms & conditions", href: "/terms" },
    { label: "Cancellation policy", href: "/cancellation-policy" },
  ],
};
