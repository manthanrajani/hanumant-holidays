"""Itinerary and booking voucher PDFs (fpdf2: pure Python, no system libraries)."""

from __future__ import annotations

from datetime import date

from fpdf import FPDF

from app.models import Booking
from app.schemas.public import PackageDetailOut

NAVY = (11, 42, 67)
SAFFRON = (242, 140, 40)
INK = (60, 70, 80)

_REPLACE = {
    "–": "-",
    "—": "-",
    "‘": "'",
    "’": "'",
    "“": '"',
    "”": '"',
    "…": "...",
    "·": "-",
    "•": "-",
    "×": "x",
    "₹": "Rs. ",
    "★": "*",
    "→": "->",
    " ": " ",
}


def _t(value: object) -> str:
    """Core PDF fonts are Latin-1 only: map common typography to safe equivalents."""
    text = str(value)
    for src, dst in _REPLACE.items():
        text = text.replace(src, dst)
    return text.encode("latin-1", "replace").decode("latin-1")


def _inr(n: int) -> str:
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts: list[str] = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return f"Rs. {'-' if n < 0 else ''}{s}"


def _fmt_date(d: date) -> str:
    return d.strftime("%d %b %Y")


class _Doc(FPDF):
    def __init__(self, title: str) -> None:
        super().__init__(format="A4")
        self.doc_title = title
        self.set_auto_page_break(auto=True, margin=18)
        self.set_margins(16, 16, 16)
        self.set_title(_t(title))
        self.set_author("Hanumant Holidays")

    def header(self) -> None:
        self.set_fill_color(*NAVY)
        self.rect(0, 0, 210, 14, "F")
        self.set_xy(16, 4)
        self.set_text_color(255, 255, 255)
        self.set_font("Helvetica", "B", 11)
        self.cell(0, 6, "HANUMANT HOLIDAYS", new_x="LMARGIN")
        self.set_xy(16, 4)
        self.set_font("Helvetica", "", 8)
        self.cell(0, 6, "Explore - Experience - Memories", align="R")
        self.set_y(20)

    def footer(self) -> None:
        self.set_y(-12)
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(*INK)
        self.cell(0, 5, _t(f"{self.doc_title} - page {self.page_no()}/{{nb}}"), align="C")

    def h1(self, text: str) -> None:
        self.set_text_color(*NAVY)
        self.set_font("Helvetica", "B", 17)
        self.multi_cell(0, 8, _t(text), new_x="LMARGIN", new_y="NEXT")

    def h2(self, text: str) -> None:
        self.ln(3)
        self.set_text_color(*NAVY)
        self.set_font("Helvetica", "B", 12)
        self.cell(0, 7, _t(text), new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(*SAFFRON)
        self.set_line_width(0.6)
        self.line(self.l_margin, self.get_y(), self.l_margin + 18, self.get_y())
        self.ln(2.5)

    def para(self, text: str, size: float = 9.5) -> None:
        self.set_text_color(*INK)
        self.set_font("Helvetica", "", size)
        self.multi_cell(0, 5, _t(text), new_x="LMARGIN", new_y="NEXT")

    def bullets(self, items: list[str]) -> None:
        self.set_text_color(*INK)
        self.set_font("Helvetica", "", 9.5)
        for item in items:
            self.multi_cell(0, 5, _t(f"-  {item}"), new_x="LMARGIN", new_y="NEXT")

    def kv(self, rows: list[tuple[str, str]], bold_last: bool = False) -> None:
        for i, (k, v) in enumerate(rows):
            last = bold_last and i == len(rows) - 1
            self.set_font("Helvetica", "B" if last else "", 9.5)
            self.set_text_color(*INK)
            self.cell(110, 6, _t(k))
            self.set_text_color(*NAVY)
            self.cell(0, 6, _t(v), align="R", new_x="LMARGIN", new_y="NEXT")


def itinerary_pdf(p: PackageDetailOut) -> bytes:
    doc = _Doc(f"{p.title} - Itinerary")
    doc.alias_nb_pages()
    doc.add_page()
    doc.h1(p.title)
    doc.para(f"{p.duration_days} Days / {p.duration_nights} Nights  |  {' - '.join(p.route)}  |  Tour code {p.code}", 9)
    doc.ln(1)
    doc.set_font("Helvetica", "B", 11)
    doc.set_text_color(*SAFFRON)
    doc.cell(0, 7, _t(f"From {_inr(p.base_price)} per person (twin sharing)"), new_x="LMARGIN", new_y="NEXT")
    doc.para(p.summary)

    if p.highlights:
        doc.h2("Highlights")
        doc.bullets(p.highlights)

    doc.h2("Day-wise itinerary")
    meal_names = {"B": "Breakfast", "L": "Lunch", "D": "Dinner"}
    for day in p.itinerary:
        doc.set_font("Helvetica", "B", 10)
        doc.set_text_color(*NAVY)
        doc.multi_cell(0, 6, _t(f"Day {day.day}: {day.title}"), new_x="LMARGIN", new_y="NEXT")
        doc.para(day.description, 9)
        meta = []
        if day.meals:
            meta.append("Meals: " + ", ".join(meal_names[m] for m in day.meals))
        if day.overnight:
            meta.append(f"Overnight: {day.overnight}")
        if meta:
            doc.set_font("Helvetica", "I", 8.5)
            doc.set_text_color(*INK)
            doc.cell(0, 5, _t("  |  ".join(meta)), new_x="LMARGIN", new_y="NEXT")
        doc.ln(1.5)

    if p.hotels:
        doc.h2("Hotels (or similar)")
        for h in p.hotels:
            doc.para(f"{h.city}: {h.name} ({h.stars}*), {h.nights} night{'s' if h.nights != 1 else ''}", 9)
    if p.inclusions:
        doc.h2("Inclusions")
        doc.bullets(p.inclusions)
    if p.exclusions:
        doc.h2("Exclusions")
        doc.bullets(p.exclusions)
    if p.departures:
        doc.h2("Upcoming departures")
        for d in p.departures[:8]:
            seats = "Sold out" if d.seats_left == 0 else f"{d.seats_left} seats left"
            doc.para(f"{_fmt_date(d.start_date)} - {_fmt_date(d.end_date)}: {_inr(d.price_twin)} pp twin ({seats})", 9)
    doc.ln(3)
    doc.para("Prices are per person and subject to availability at the time of booking. 5% GST extra.", 8)
    return bytes(doc.output())


def voucher_pdf(b: Booking) -> bytes:
    pkg, dep = b.package, b.departure
    doc = _Doc(f"Booking {b.booking_ref}")
    doc.alias_nb_pages()
    doc.add_page()
    doc.h1("Booking confirmation")
    doc.para(f"Booking reference: {b.booking_ref}   |   Status: {b.status.value.replace('_', ' ').title()}", 10)

    doc.h2("Tour")
    doc.kv(
        [
            ("Package", pkg.title),
            ("Tour code", pkg.code),
            ("Travel dates", f"{_fmt_date(dep.start_date)} to {_fmt_date(dep.end_date)}"),
            ("Room sharing", b.room_sharing.value.title()),
        ]
    )

    doc.h2("Lead traveller")
    doc.kv([("Name", b.contact_name), ("Phone", b.contact_phone), ("Email", b.contact_email)])

    if b.travellers:
        doc.h2("Travellers")
        for i, t in enumerate(b.travellers, 1):
            extra = f", {t.age} yrs" if t.age is not None else ""
            doc.para(f"{i}. {t.full_name}{extra}", 9.5)

    doc.h2("Payment summary")
    br = b.price_breakup
    rows = [(f"{line['label']} x {line['quantity']}", _inr(line["amount"])) for line in br.get("lines", [])]
    if br.get("discount"):
        rows.append((f"Discount ({br.get('coupon_code') or 'offer'})", "-" + _inr(br["discount"])))
    rows.append((f"GST ({br.get('gst_percent', 5)}%)", _inr(br.get("gst", 0))))
    if br.get("tcs"):
        rows.append((f"TCS ({br.get('tcs_percent')}%)", _inr(br["tcs"])))
    rows += [("Total", _inr(b.amount_total)), ("Paid", _inr(b.amount_paid)), ("Balance due", _inr(b.amount_due))]
    doc.kv(rows, bold_last=True)
    if b.amount_due and br.get("balance_due_by"):
        doc.para(f"Please pay the balance by {br['balance_due_by']}.", 9)

    doc.h2("Important")
    doc.bullets(
        [
            "Carry a valid photo ID (passport for international tours) for every traveller.",
            "Your tour manager will contact you 48 hours before departure.",
            "Cancellation charges apply as per the policy shared at booking.",
        ]
    )
    return bytes(doc.output())
