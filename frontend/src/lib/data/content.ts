import type { Faq, Testimonial, Theme } from "../types";
import { IMG } from "./images";

export const themes: Theme[] = [
  { slug: "honeymoon", name: "Honeymoon", icon: "Heart" },
  { slug: "family", name: "Family", icon: "Users" },
  { slug: "pilgrimage", name: "Pilgrimage", icon: "Flame" },
  { slug: "adventure", name: "Adventure", icon: "Mountain" },
  { slug: "beach", name: "Beach", icon: "Palmtree" },
  { slug: "hill-station", name: "Hill station", icon: "TreePine" },
  { slug: "heritage", name: "Heritage", icon: "Landmark" },
  { slug: "group-tour", name: "Group tours", icon: "Flag" },
  { slug: "senior-citizen", name: "Senior citizen", icon: "HeartHandshake" },
  { slug: "wildlife", name: "Wildlife", icon: "PawPrint" },
];

export const testimonials: Testimonial[] = [
  {
    name: "Priya & Rohan Mehta",
    city: "Surat",
    tour: "Kashmir – Paradise on Earth",
    rating: 5,
    quote: "The houseboat night and Gulmarg snow were magical. Every hotel was better than we expected, and the driver felt like family by day two.",
    photo: IMG.p2,
    month: "Oct 2026",
  },
  {
    name: "Rameshbhai Patel",
    city: "Ahmedabad",
    tour: "Char Dham Yatra by Road",
    rating: 5,
    quote: "At 68 I was nervous about Kedarnath. The team arranged the helicopter, a doli for my wife, and Jain food at every stop. Jai Kedar!",
    photo: IMG.p4,
    month: "Sep 2026",
  },
  {
    name: "Ananya Shah",
    city: "Mumbai",
    tour: "Bali Honeymoon – Private Pool Villa",
    rating: 5,
    quote: "Floating breakfast, the villa, the candle-light dinner. It was exactly like the pictures. Quick replies on WhatsApp throughout the trip.",
    photo: IMG.p1,
    month: "Aug 2026",
  },
  {
    name: "Vikram Desai",
    city: "Vadodara",
    tour: "Dubai Delight with Abu Dhabi",
    rating: 5,
    quote: "Travelled with parents and kids. The BAPS Mandir visit was the highlight for my mother. Smooth visa, smooth flights, zero stress.",
    photo: IMG.p5,
    month: "Nov 2026",
  },
  {
    name: "Neha Kulkarni",
    city: "Pune",
    tour: "Leh Ladakh – Lakes & High Passes",
    rating: 5,
    quote: "Perfect acclimatisation plan and oxygen in the car. The Pangong camp night under the stars is something I'll never forget.",
    photo: IMG.p6,
    month: "Jul 2026",
  },
  {
    name: "Arjun Iyer",
    city: "Bengaluru",
    tour: "Kerala – Munnar, Thekkady & Houseboat",
    rating: 5,
    quote: "Booked last minute and they still got us a premium houseboat. Value for money, honest pricing and no hidden charges.",
    photo: IMG.p3,
    month: "Dec 2025",
  },
];

export const homeFaqs: Faq[] = [
  {
    question: "How do I book a tour with Hanumant Holidays?",
    answer:
      "Choose a package and a departure date, then click 'Book now' or 'Send enquiry'. Our travel expert calls you within 30 minutes (10 AM – 8 PM) to confirm details. You can confirm with a 25% advance by UPI, card or net banking.",
  },
  {
    question: "Are the prices per person?",
    answer:
      "Yes. Unless stated otherwise, prices are per person on twin sharing. Every package shows triple-sharing, single-room and child prices separately in Dates & Prices. There are no hidden charges, and GST is shown clearly before you pay.",
  },
  {
    question: "Do you serve pure veg and Jain food on tours?",
    answer:
      "All our group tours serve pure vegetarian food, and Jain meals are available on request. On international tours we arrange Indian restaurants for dinners.",
  },
  {
    question: "Can you customise a package for my family?",
    answer:
      "Yes. Most of our holidays are tailor-made. Use the 'Customized Tour' planner or WhatsApp us with your dates, budget and preferences, and you'll get 2–3 options within a few hours.",
  },
  {
    question: "What is your cancellation policy?",
    answer:
      "Cancellations 45+ days before departure get a refund of all but the booking amount. 30–44 days: 75% refund. 15–29 days: 50%. Within 15 days the tour is non-refundable. Airline and visa fees follow their own rules.",
  },
  {
    question: "Do you offer EMI?",
    answer: "Yes. No-cost and low-cost EMI options are available on major credit cards through our secure payment partner.",
  },
];

export const whyUs = [
  { title: "Pure veg & Jain food", body: "Our own Maharaj travels with group tours. Satvik and Jain meals on request, everywhere.", icon: "Leaf" },
  { title: "Expert tour managers", body: "Trained, caring tour managers from the day you land until you fly home.", icon: "BadgeCheck" },
  { title: "No hidden costs", body: "Transparent price breakups, with GST and every inclusion shown before you pay.", icon: "ReceiptIndianRupee" },
  { title: "24×7 on-tour support", body: "A real person on call, day or night, for anything you need on the road.", icon: "Headset" },
  { title: "Easy EMI & secure pay", body: "Book with 25% advance. UPI, cards, net banking and EMI accepted.", icon: "CreditCard" },
  { title: "Fully customisable", body: "Change hotels, days or cities. Every itinerary is made for you.", icon: "SlidersHorizontal" },
];
