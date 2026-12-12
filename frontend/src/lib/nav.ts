export const mainNav = [
  { label: "Domestic", href: "/destinations?region=india", mega: "india" as const },
  { label: "International", href: "/destinations?region=international", mega: "international" as const },
  { label: "Group Tours", href: "/group-tours" },
  { label: "Yatra", href: "/yatra" },
  { label: "Honeymoon", href: "/honeymoon" },
  { label: "Customized Tour", href: "/customised-tour" },
];

export const footerNav = {
  Company: [
    { label: "About us", href: "/about" },
    { label: "Contact & branches", href: "/contact" },
    { label: "Wishlist", href: "/wishlist" },
    { label: "Customized Tour", href: "/customised-tour" },
  ],
  Tours: [
    { label: "All tours", href: "/tours" },
    { label: "Group tours", href: "/group-tours" },
    { label: "Honeymoon", href: "/honeymoon" },
    { label: "Family holidays", href: "/tours?theme=family" },
    { label: "Domestic", href: "/tours?region=india" },
    { label: "International", href: "/tours?region=international" },
  ],
  Yatra: [
    { label: "Char Dham Yatra", href: "/tours/char-dham-yatra-11-days" },
    { label: "Do Dham Yatra", href: "/tours/do-dham-kedarnath-badrinath-6-days" },
    { label: "Tirupati Balaji Darshan", href: "/tours/tirupati-balaji-darshan-4-days" },
    { label: "Nepal – Pashupatinath", href: "/tours/nepal-kathmandu-pokhara-chitwan-7-days" },
    { label: "All yatras", href: "/yatra" },
  ],
  Support: [
    { label: "FAQs", href: "/#faq" },
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms & conditions", href: "/terms" },
    { label: "Cancellation policy", href: "/cancellation-policy" },
  ],
};
