"""Branded A4 bill for a booking slip (fpdf2, core fonts only, so it renders the same everywhere)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from fpdf import FPDF

from app.models import BookingSlip
from app.schemas.public import DEFAULT_CANCELLATION_POLICY
from app.services.pdf import INK, NAVY, SAFFRON, _inr, _t

LOGO = Path(__file__).resolve().parent.parent / "assets" / "logo.jpg"
LINE = (214, 220, 226)
SOFT = (247, 243, 236)  # sand
MUTED = (110, 120, 130)

MODE_LABELS = {
    "cash": "Cash",
    "upi": "UPI",
    "online": "Online",
    "bank_transfer": "Bank transfer",
    "card": "Card",
    "cheque": "Cheque",
}
PAYMENT_LABELS = ["Advance payment", "2nd amount", "3rd amount", "4th amount"]
GENDERS = {"M": "Male", "F": "Female"}
INSTAGRAM = (214, 41, 118)
YOUTUBE = (255, 0, 0)


@dataclass
class Company:
    """What the bill prints about us. Built from the admin's site settings, with safe defaults."""

    name: str = "Hanumant Holidays"
    tagline: str = "Explore • Experience • Memories"
    phone: str = ""
    whatsapp: str = ""
    email: str = ""
    address: str = ""
    gst_number: str = ""
    website: str = ""
    socials: dict[str, str] = field(default_factory=dict)
    cancellation_policy: list[str] = field(default_factory=lambda: list(DEFAULT_CANCELLATION_POLICY))

    @classmethod
    def from_settings(cls, data: dict[str, Any] | None, website: str = "") -> Company:
        d = data or {}

        def s(key: str) -> str:
            v = d.get(key)
            return v.strip() if isinstance(v, str) else ""

        return cls(
            name=s("name") or cls.name,
            tagline=s("tagline") or cls.tagline,
            phone=s("phone"),
            whatsapp=s("whatsapp"),
            email=s("email"),
            address=s("address"),
            gst_number=s("gst_number"),
            website=website,
            socials={k: v for k, v in (d.get("socials") or {}).items() if isinstance(v, str) and v.strip()},
            cancellation_policy=(
                [r.strip() for r in policy if isinstance(r, str) and r.strip()]
                if isinstance(policy := d.get("cancellation_policy"), list)
                else list(DEFAULT_CANCELLATION_POLICY)
            ),
        )


# ---------------------------------------------------------------- amount in words (Indian system)

_ONES = [
    "Zero",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
]
_TENS = ["_", "_", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]


def _below_100(n: int) -> str:
    if n < 20:
        return _ONES[n]
    tens, ones = divmod(n, 10)
    return _TENS[tens] + (f"-{_ONES[ones]}" if ones else "")


def _below_1000(n: int) -> str:
    hundreds, rest = divmod(n, 100)
    parts = []
    if hundreds:
        parts.append(f"{_ONES[hundreds]} Hundred")
    if rest:
        parts.append(_below_100(rest))
    return " ".join(parts)


def amount_in_words(n: int) -> str:
    """164400 -> 'Rupees One Lakh Sixty-Four Thousand Four Hundred only'."""
    if n == 0:
        return "Rupees Zero only"
    parts = []
    crore, n = divmod(n, 10_000_000)
    lakh, n = divmod(n, 100_000)
    thousand, n = divmod(n, 1000)
    if crore:
        parts.append(f"{_below_1000(crore)} Crore")  # totals stay well below 1,000 crore
    if lakh:
        parts.append(f"{_below_100(lakh)} Lakh")
    if thousand:
        parts.append(f"{_below_100(thousand)} Thousand")
    if n:
        parts.append(_below_1000(n))
    return "Rupees " + " ".join(parts) + " only"


BALANCE_DAYS_BEFORE_DEPARTURE = 10


def balance_due_by(slip: BookingSlip) -> date | None:
    """The balance is due 10 days before departure (never earlier than the booking date)."""
    if slip.tour_date is None:
        return None
    return max(slip.tour_date - timedelta(days=BALANCE_DAYS_BEFORE_DEPARTURE), slip.booking_date)


def balance_reminder(slip: BookingSlip) -> str:
    due = _inr(slip.amount_total - slip.amount_paid)
    by = balance_due_by(slip)
    if by is None:
        return f"Please pay the balance of {due} at least {BALANCE_DAYS_BEFORE_DEPARTURE} days before departure."
    if slip.tour_date and by > slip.tour_date - timedelta(days=BALANCE_DAYS_BEFORE_DEPARTURE):
        return f"Please pay the balance of {due} before departure."  # booked less than 10 days ahead
    return f"Please pay the balance of {due} by {_d(by)}, {BALANCE_DAYS_BEFORE_DEPARTURE} days before departure."


def _d(v: date | str | None) -> str:
    if v is None or v == "":
        return "-"
    if isinstance(v, str):
        v = date.fromisoformat(v)
    return v.strftime("%d %b %Y")


def _bare_url(url: str) -> str:
    return url.split("://", 1)[-1].rstrip("/")


# ---------------------------------------------------------------- document


def _handle(url: str, network: str) -> str:
    """https://instagram.com/hanumantholidays -> @hanumantholidays; a bare domain -> the network's name."""
    path = url.split("://", 1)[-1].split("?", 1)[0].split("/", 1)
    parts = [p for p in (path[1] if len(path) > 1 else "").split("/") if p]
    if parts and parts[0] in {"c", "channel", "user"}:
        parts = parts[1:]
    if not parts:
        return {"instagram": "Instagram", "youtube": "YouTube"}.get(network, network.title())
    seg = parts[0]
    if seg.startswith("@"):
        return seg
    if network == "instagram":
        return f"@{seg}"
    return seg if len(seg) <= 24 else "YouTube"  # long channel ids read badly


def social_items(company: Company) -> list[tuple[str, str, str]]:
    """(icon, label, link) for the website, Instagram and YouTube, in that order, skipping any not set."""
    items = []
    if company.website:
        items.append(("web", _bare_url(company.website), company.website))
    for network in ("instagram", "youtube"):
        url = company.socials.get(network)
        if url:
            items.append((network, _handle(url, network), url))
    return items


def _icon(doc: FPDF, kind: str, x: float, y: float, s: float) -> float:
    """Draw a small brand icon with its top-left at (x, y), `s` mm tall. Returns its width."""
    doc.set_line_width(0.25)
    if kind == "instagram":
        doc.set_fill_color(*INSTAGRAM)
        doc.rect(x, y, s, s, "F", round_corners=True, corner_radius=s * 0.28)
        doc.set_draw_color(255, 255, 255)
        doc.rect(x + s * 0.18, y + s * 0.18, s * 0.64, s * 0.64, "D", round_corners=True, corner_radius=s * 0.18)
        doc.ellipse(x + s * 0.33, y + s * 0.33, s * 0.34, s * 0.34, "D")
        doc.set_fill_color(255, 255, 255)
        doc.ellipse(x + s * 0.63, y + s * 0.26, s * 0.1, s * 0.1, "F")
        return s
    if kind == "youtube":
        w = s * 1.4
        doc.set_fill_color(*YOUTUBE)
        doc.rect(x, y + s * 0.1, w, s * 0.8, "F", round_corners=True, corner_radius=s * 0.22)
        doc.set_fill_color(255, 255, 255)
        doc.polygon([(x + w * 0.4, y + s * 0.3), (x + w * 0.4, y + s * 0.7), (x + w * 0.66, y + s * 0.5)], style="F")
        return w
    # website: a globe in saffron
    doc.set_fill_color(*SAFFRON)
    doc.ellipse(x, y, s, s, "F")
    doc.set_draw_color(255, 255, 255)
    doc.set_line_width(0.2)
    doc.ellipse(x + s * 0.3, y + s * 0.06, s * 0.4, s * 0.88, "D")
    doc.line(x + s * 0.08, y + s * 0.5, x + s * 0.92, y + s * 0.5)
    doc.line(x + s * 0.5, y + s * 0.06, x + s * 0.5, y + s * 0.94)
    return s


class _Bill(FPDF):
    def __init__(self, company: Company, title: str) -> None:
        super().__init__(format="A4")
        self.company = company
        self.set_margins(14, 12, 14)
        self.set_auto_page_break(auto=True, margin=24)
        self.set_title(_t(title))
        self.set_author(_t(company.name))
        self.set_creator(_t(company.name))

    def footer(self) -> None:
        top = 285.5
        self.set_fill_color(*NAVY)
        self.rect(0, top, 210, 297 - top, "F")
        self.set_fill_color(*SAFFRON)
        self.rect(0, top, 210, 0.8, "F")
        self.set_xy(14, top + 2.6)
        self.set_text_color(255, 255, 255)
        self.set_font("Helvetica", "B", 7.5)
        self.set_char_spacing(0.8)
        self.cell(60, 6, _t(self.company.tagline.upper()))
        self.set_char_spacing(0)

        # social links, right-aligned: icon + label, each one clickable
        self.set_font("Helvetica", "", 8)
        size, gap = 3.8, 6.0
        items = social_items(self.company)
        widths = [
            (size * 1.4 if k == "youtube" else size) + 1.6 + self.get_string_width(_t(label)) for k, label, _ in items
        ]
        x = 210 - self.r_margin - sum(widths) - gap * max(len(items) - 1, 0)
        for (kind, label, url), w in zip(items, widths, strict=True):
            iw = _icon(self, kind, x, top + 3.7, size)
            self.set_xy(x + iw + 1.6, top + 2.6)
            self.set_text_color(255, 255, 255)
            self.cell(w - iw - 1.6, 6, _t(label))
            self.link(x, top + 2.6, w, 6, url)
            x += w + gap

    # -- small helpers
    def label(self, text: str, size: float = 7.5, color: tuple[int, int, int] = MUTED) -> None:
        self.set_font("Helvetica", "B", size)
        self.set_text_color(*color)
        self.cell(0, 4, _t(text.upper()), new_x="LMARGIN", new_y="NEXT")

    def field_box(self, x: float, y: float, w: float, label: str, value: str, bold: bool = True) -> None:
        """Label above a value, with a rule underneath, like the lines on a printed slip.

        A long value is set smaller so it stays inside its own box, and cut short with "..." only as a last resort.
        """
        self.set_xy(x, y)
        self.set_font("Helvetica", "B", 7.5)
        self.set_text_color(*MUTED)
        self.cell(w, 4, _t(label.upper()))
        style, text, room = "B" if bold else "", _t(value), w - 1
        size = 11.0
        self.set_font("Helvetica", style, size)
        while self.get_string_width(text) > room and size > 8:
            size -= 0.5
            self.set_font("Helvetica", style, size)
        if self.get_string_width(text) > room:
            while text and self.get_string_width(text + "...") > room:
                text = text[:-1]
            text = text.rstrip() + "..."
        self.set_xy(x, y + 4.5)
        self.set_text_color(*NAVY)
        self.cell(w, 6.5, text, new_x="LMARGIN")
        self.rule(x, y + 12, w)

    def rule(self, x: float, y: float, w: float) -> None:
        self.set_draw_color(*LINE)
        self.set_line_width(0.3)
        self.line(x, y, x + w, y)

    def choice_box(self, x: float, y: float, w: float, label: str, options: list[tuple[str, bool]]) -> None:
        """Label above tick boxes, like 'Train:  [x] AC  [ ] Non-AC' on the printed form."""
        self.set_xy(x, y)
        self.set_font("Helvetica", "B", 7.5)
        self.set_text_color(*MUTED)
        self.cell(w, 4, _t(label.upper()))
        cx = x
        for text, ticked in options:
            by = y + 5.8
            self.set_draw_color(*NAVY)
            self.set_line_width(0.3)
            if ticked:
                self.set_fill_color(*SAFFRON)
                self.rect(cx, by, 3.6, 3.6, "DF")
                self.set_draw_color(255, 255, 255)
                self.set_line_width(0.45)
                self.line(cx + 0.8, by + 1.9, cx + 1.5, by + 2.7)
                self.line(cx + 1.5, by + 2.7, cx + 2.9, by + 0.9)
            else:
                self.rect(cx, by, 3.6, 3.6, "D")
            self.set_xy(cx + 4.6, y + 4.5)
            self.set_font("Helvetica", "B" if ticked else "", 10)
            self.set_text_color(*(NAVY if ticked else MUTED))
            tw = self.get_string_width(_t(text))
            self.cell(tw, 6.5, _t(text))
            cx += 4.6 + tw + 5
        self.rule(x, y + 12, w)


def _letterhead(doc: _Bill, company: Company, compact: bool = False) -> float:
    """Logo, name, tagline and contact details. Returns the y where the page body can start."""
    left, right = doc.l_margin, 210 - doc.r_margin
    width = right - left
    doc.set_fill_color(*SAFFRON)
    doc.rect(0, 0, 210, 2.5, "F")
    logo, text_x = (22, left + 23) if compact else (34, left + 35)
    if LOGO.exists():
        doc.image(str(LOGO), x=left - 1.5, y=6 if compact else 7, w=logo, h=logo)
    doc.set_xy(text_x, 9 if compact else 13)
    doc.set_font("Times", "B", 19 if compact else 25)
    doc.set_text_color(*NAVY)
    first, _, rest = company.name.upper().partition(" ")
    doc.cell(doc.get_string_width(_t(first)) + 2, 8 if compact else 10, _t(first))
    doc.set_font("Times", "BI", 18 if compact else 23)
    doc.set_text_color(*SAFFRON)
    doc.cell(70, 8 if compact else 10, _t(rest.title()), new_x="LMARGIN", new_y="NEXT")
    doc.set_x(text_x + 0.5)
    doc.set_font("Helvetica", "B", 6.5 if compact else 7)
    doc.set_text_color(*NAVY)
    doc.set_char_spacing(1.2)
    doc.cell(80, 5, _t(company.tagline.upper()), new_x="LMARGIN", new_y="NEXT")
    doc.set_char_spacing(0)

    contact = []
    if company.phone:
        contact.append(f"Call: {company.phone}")
    if company.whatsapp:
        digits = company.whatsapp.lstrip("+")
        contact.append(f"WhatsApp: +{digits[:2]} {digits[2:7]} {digits[7:]}" if len(digits) == 12 else company.whatsapp)
    if company.email:
        contact.append(company.email)
    doc.set_font("Helvetica", "", 8.2)
    doc.set_text_color(*INK)
    y = 8 if compact else 9.5
    for line in contact[: 2 if compact else 3]:
        doc.set_xy(right - 72, y)
        doc.cell(72, 4.4, _t(line), align="R")
        y += 4.4
    if compact:
        return 31
    if company.address:
        doc.set_xy(left + 35.5, 31)
        doc.set_font("Helvetica", "", 8.2)
        doc.multi_cell(width - 35.5, 4.2, _t(company.address), new_x="LMARGIN", new_y="NEXT")
    if company.gst_number:
        doc.set_x(left + 35.5)
        doc.set_font("Helvetica", "B", 8)
        doc.cell(0, 4.2, _t(f"GSTIN: {company.gst_number}"), new_x="LMARGIN", new_y="NEXT")
    return max(doc.get_y(), 42) + 3


def _title_band(doc: _Bill, y: float, title: str, slip: BookingSlip) -> None:
    left, right = doc.l_margin, 210 - doc.r_margin
    doc.set_fill_color(*NAVY)
    doc.rect(left, y, right - left, 12, "F")
    doc.set_xy(left + 4, y + 2)
    doc.set_text_color(255, 255, 255)
    doc.set_font("Helvetica", "B", 13)
    doc.set_char_spacing(1.5)
    doc.cell(90, 8, _t(title.upper()))
    doc.set_char_spacing(0)
    doc.set_fill_color(*SAFFRON)
    doc.rect(right - 44, y, 44, 12, "F")
    doc.set_xy(right - 44, y + 2)
    doc.set_font("Helvetica", "B", 7)
    doc.cell(12, 8, "NO.", align="R")
    doc.set_font("Helvetica", "B", 16)
    doc.cell(30, 8, str(slip.slip_no), align="C")
    doc.set_xy(right - 110, y + 2)
    doc.set_font("Helvetica", "", 8.5)
    doc.cell(62, 8, _t(f"Booking date: {_d(slip.booking_date)}"), align="R")


def _place_signatures(doc: _Bill, company: Company, gap: float) -> None:
    """Sign-off lines near the foot of the page, or on a fresh page if the content has run too far down."""
    y = max(doc.get_y() + gap, 262)
    if y > 274:
        doc.add_page()
        y = 40
    _signatures(doc, company, y)


def _signatures(doc: _Bill, company: Company, y: float, customer: str = "Customer signature") -> None:
    """Drawn with the automatic page break off: the labels sit inside the bottom margin, above the footer."""
    doc.set_auto_page_break(auto=False)
    left, right = doc.l_margin, 210 - doc.r_margin
    doc.set_draw_color(*INK)
    doc.set_line_width(0.3)
    doc.line(left, y, left + 60, y)
    doc.line(right - 60, y, right, y)
    doc.set_font("Helvetica", "", 8)
    doc.set_text_color(*MUTED)
    doc.set_xy(left, y + 1)
    doc.cell(60, 5, _t(customer), align="C")
    doc.set_xy(right - 60, y - 7)
    doc.set_font("Helvetica", "B", 9)
    doc.set_text_color(*SAFFRON)
    doc.cell(60, 5, _t(f"For, {company.name}"), align="C")
    doc.set_xy(right - 60, y + 1)
    doc.set_font("Helvetica", "", 8)
    doc.set_text_color(*MUTED)
    doc.cell(60, 5, "Authorised signatory", align="C")
    doc.set_auto_page_break(auto=True, margin=24)


def room_sharing(slip: BookingSlip) -> str:
    lo, hi = slip.room_share_min, slip.room_share_max
    if lo and hi and lo != hi:
        return f"{lo} to {hi} persons per room"
    if lo or hi:
        n = lo or hi
        return f"{n} person{'s' if n != 1 else ''} per room"
    return "-"


def bill_pdf(slip: BookingSlip, company: Company) -> bytes:
    """The booking slip: customer, tour, amounts and payments received."""
    doc = _Bill(company, f"Booking slip {slip.slip_no} - {slip.customer_name}")
    doc.add_page()
    _bill_page(doc, slip, company)
    return bytes(doc.output())


def booking_form_pdf(slip: BookingSlip, company: Company) -> bytes:
    """The booking form: every passenger with a box to sign, and the cancellation policy."""
    doc = _Bill(company, f"Booking form {slip.slip_no} - {slip.customer_name}")
    doc.add_page()
    _form_page(doc, slip, company)
    return bytes(doc.output())


def _bill_page(doc: _Bill, slip: BookingSlip, company: Company) -> None:
    left, right = doc.l_margin, 210 - doc.r_margin
    width = right - left
    y = _letterhead(doc, company)
    _title_band(doc, y, "Booking slip", slip)

    # ---- customer, tour, travel and stay
    y += 17
    half = (width - 8) / 2
    mobiles = _phone(slip.mobile) + (f"  /  {_phone(slip.alt_mobile)}" if slip.alt_mobile else "")
    doc.field_box(left, y, half, "Name", slip.customer_name)
    doc.field_box(left + half + 8, y, half, "Mobile", mobiles)
    y += 16
    doc.field_box(left, y, half, "Destination", slip.tour_name)
    doc.field_box(left + half + 8, y, half, "Departure date", _d(slip.tour_date))
    y += 16
    train_w, room_w = 66.0, 44.0
    doc.choice_box(
        left,
        y,
        train_w,
        "Train",
        [
            ("AC", slip.train_class == "ac"),
            ("Non-AC", slip.train_class == "non_ac"),
            ("No train", not slip.train_class),
        ],
    )
    doc.choice_box(
        left + train_w + 8,
        y,
        room_w,
        "Hotel room",
        [("AC", slip.room_type == "ac"), ("Non-AC", slip.room_type == "non_ac")],
    )
    share_x = left + train_w + room_w + 16
    doc.field_box(share_x, y, right - share_x, "Room sharing", room_sharing(slip), bold=False)

    # ---- package amount table
    y += 18
    doc.set_xy(left, y)
    _table_head(doc, [("Package amount", 86), ("Persons", 26), ("Rate per person", 35), ("Amount", width - 147)])
    rows = [("Adult", slip.adults, slip.adult_price)]
    if slip.children:
        rows.append(("Child", slip.children, slip.child_price))
    for name, qty, rate in rows:
        _table_row(
            doc, [(name, 86, "L"), (str(qty), 26, "C"), (_inr(rate), 35, "R"), (_inr(qty * rate), width - 147, "R")]
        )
    doc.set_font("Helvetica", "B", 9.5)
    doc.set_text_color(*NAVY)
    doc.cell(147, 8, "Total amount", align="R")
    doc.cell(width - 147, 8, _t(_inr(slip.amount_total)), align="R", new_x="LMARGIN", new_y="NEXT")

    # ---- payments (always four lines, like the printed slip)
    doc.ln(2)
    _table_head(
        doc, [("Payment received", 46), ("Date", 38), ("Mode", 40), ("Reference / note", 40), ("Amount", width - 164)]
    )
    payments = list(slip.payments or [])
    for i in range(4):
        p = payments[i] if i < len(payments) else None
        if p:
            cells = [
                (PAYMENT_LABELS[i], 46, "L"),
                (_d(p.get("paid_on")), 38, "L"),
                (MODE_LABELS.get(p.get("mode", ""), str(p.get("mode", "")).title()), 40, "L"),
                (p.get("note") or "-", 40, "L"),
                (_inr(int(p["amount"])), width - 164, "R"),
            ]
        else:
            cells = [
                (PAYMENT_LABELS[i], 46, "L"),
                ("", 38, "L"),
                ("", 40, "L"),
                ("", 40, "L"),
                ("-", width - 164, "R"),
            ]
        _table_row(doc, cells, muted=p is None)

    # ---- totals box + words
    y = doc.get_y() + 4
    box_w = 78
    bx = right - box_w
    doc.set_draw_color(*SAFFRON)
    doc.set_line_width(0.6)
    doc.rect(bx, y, box_w, 27)
    lines = [
        ("Total amount", _inr(slip.amount_total), False),
        ("Received", _inr(slip.amount_paid), False),
        ("Balance due", _inr(slip.amount_total - slip.amount_paid), True),
    ]
    ly = y + 2
    for name, value, strong in lines:
        if strong:
            doc.set_fill_color(*SAFFRON)
            doc.rect(bx, ly - 0.5, box_w, 8.5, "F")
            doc.set_text_color(255, 255, 255)
        else:
            doc.set_text_color(*NAVY)
        doc.set_xy(bx + 3, ly)
        doc.set_font("Helvetica", "B" if strong else "", 10 if strong else 9.5)
        doc.cell(34, 7.5, _t(name))
        doc.set_font("Helvetica", "B", 11 if strong else 10)
        doc.cell(box_w - 40, 7.5, _t(value), align="R")
        ly += 8.3
    doc.set_xy(left, y + 1)
    doc.label("Total amount in words")
    doc.set_x(left)
    doc.set_font("Helvetica", "BI", 9.5)
    doc.set_text_color(*NAVY)
    doc.multi_cell(
        width - box_w - 8, 5, _t(amount_in_words(slip.amount_total)), new_x="LMARGIN", new_y="NEXT", align="L"
    )
    if slip.amount_total > slip.amount_paid:
        doc.set_x(left)
        doc.set_font("Helvetica", "B", 8.5)
        doc.set_text_color(*SAFFRON)
        doc.multi_cell(width - box_w - 8, 4.5, _t(balance_reminder(slip)), new_x="LMARGIN", new_y="NEXT", align="L")
    doc.set_y(max(doc.get_y(), y + 27) + 5)

    # ---- notes
    if slip.notes:
        _notes_box(doc, "Notes", slip.notes)

    _place_signatures(doc, company, gap=14)


def _form_page(doc: _Bill, slip: BookingSlip, company: Company) -> None:
    left, right = doc.l_margin, 210 - doc.r_margin
    width = right - left
    y = _letterhead(doc, company)
    _title_band(doc, y, "Booking form", slip)

    y += 17
    half = (width - 8) / 2
    mobiles = _phone(slip.mobile) + (f"  /  {_phone(slip.alt_mobile)}" if slip.alt_mobile else "")
    doc.field_box(left, y, half, "Name", slip.customer_name)
    doc.field_box(left + half + 8, y, half, "Mobile", mobiles)
    y += 16
    doc.field_box(left, y, half, "Destination", slip.tour_name)
    doc.field_box(left + half + 8, y, half, "Departure date", _d(slip.tour_date))

    # ---- passengers, with a column for each to sign
    doc.set_xy(left, y + 18)
    doc.label("Passenger details", 8, NAVY)
    doc.ln(1)
    cols = [("No.", 12), ("Passenger name", 74), ("Gender", 22), ("Age", 16), ("Aadhaar card no.", width - 124)]
    _table_head(doc, cols, last_left=True)
    listed = list(slip.passengers or [])
    rows = max(len(listed), slip.adults + slip.children)
    row_h = 9.0 if rows <= 12 else 7.8  # big groups: still room to sign, on fewer pages
    for i in range(rows):
        p = listed[i] if i < len(listed) else {}
        if doc.will_page_break(row_h):
            doc.add_page()
            _table_head(doc, cols, last_left=True)
        age = p.get("age")
        _table_row(
            doc,
            [
                (str(i + 1), 12, "C"),
                (p.get("name", ""), 74, "L"),
                (GENDERS.get(p.get("gender") or "", ""), 22, "L"),
                ("" if age is None else str(age), 16, "C"),
                (_aadhaar(p.get("aadhaar")), width - 124, "L"),
            ],
            height=row_h,
            grid=True,
        )

    # ---- cancellation policy
    if company.cancellation_policy:
        doc.ln(5)
        doc.set_x(left)
        doc.label("Cancellation policy", 8, NAVY)
        doc.ln(1)
        doc.set_font("Helvetica", "", 8.6)
        doc.set_text_color(*INK)
        for n, rule in enumerate(company.cancellation_policy, 1):
            doc.set_x(left)
            doc.set_font("Helvetica", "B", 8.6)
            doc.set_text_color(*SAFFRON)
            doc.cell(6, 4.6, f"{n}.")
            doc.set_font("Helvetica", "", 8.6)
            doc.set_text_color(*INK)
            doc.multi_cell(width - 6, 4.6, _t(rule), new_x="LMARGIN", new_y="NEXT", align="L")
            doc.ln(0.8)

    # ---- please note + declaration
    doc.ln(3)
    doc.set_x(left)
    doc.label("Please note", 7)
    doc.set_font("Helvetica", "", 7.8)
    doc.set_text_color(*INK)
    for term in (
        "Carry a valid photo ID for every traveller (passport for international tours).",
        "This is a computer-generated document and is valid without a stamp.",
    ):
        doc.cell(0, 4, _t(f"-  {term}"), new_x="LMARGIN", new_y="NEXT")
    doc.ln(2)
    doc.set_font("Helvetica", "BI", 8.6)
    doc.set_text_color(*NAVY)
    doc.multi_cell(
        width,
        4.6,
        _t("I / We have read and agree to the booking details, the terms and the cancellation policy above."),
        new_x="LMARGIN",
        new_y="NEXT",
        align="L",
    )

    _place_signatures(doc, company, gap=18)


def _aadhaar(digits: str | None) -> str:
    """2341 2341 2346; blank when not given, so it can be written in by hand."""
    return " ".join(digits[i : i + 4] for i in range(0, 12, 4)) if digits else ""


def _phone(e164: str | None) -> str:
    if not e164:
        return "-"
    if e164.startswith("+91") and len(e164) == 13:
        return f"+91 {e164[3:8]} {e164[8:]}"
    return e164


def _table_head(doc: FPDF, cols: list[tuple[str, float]], last_left: bool = False) -> None:
    doc.set_fill_color(*SOFT)
    doc.set_text_color(*NAVY)
    doc.set_font("Helvetica", "B", 8)
    doc.set_draw_color(*LINE)
    for i, (name, w) in enumerate(cols):
        right = i == len(cols) - 1 and not last_left
        doc.cell(
            w, 7.5, _t(f"{name.upper()} " if right else f" {name.upper()} "), fill=True, align="R" if right else "L"
        )
    doc.ln(7.5)


def _table_row(
    doc: FPDF, cells: list[tuple[str, float, str]], muted: bool = False, height: float = 7.5, grid: bool = False
) -> None:
    doc.set_font("Helvetica", "", 9.5)
    doc.set_text_color(*(MUTED if muted else INK))
    x0, y0 = doc.l_margin, doc.get_y()
    for text, w, align in cells:
        pad = " " if align == "L" else ""
        doc.cell(w, height, _t(f"{pad}{text}{' ' if align == 'R' else ''}"), align=align)
    doc.ln(height)
    doc.set_draw_color(*LINE)
    doc.set_line_width(0.2)
    doc.line(x0, doc.get_y(), 210 - doc.r_margin, doc.get_y())
    if grid:  # vertical rules, so each passenger signs in their own box
        x = x0
        for _, w, _ in cells[:-1]:
            x += w
            doc.line(x, y0, x, y0 + height)


def _notes_box(doc: FPDF, title: str, text: str) -> None:
    left, width = doc.l_margin, 210 - doc.l_margin - doc.r_margin
    y = doc.get_y()
    doc.set_xy(left + 5, y + 2.5)
    doc.set_font("Helvetica", "B", 8)
    doc.set_text_color(*SAFFRON)
    doc.cell(0, 4, _t(title.upper()), new_x="LMARGIN", new_y="NEXT")
    doc.set_x(left + 5)
    doc.set_font("Helvetica", "", 9.5)
    doc.set_text_color(*NAVY)
    doc.multi_cell(width - 10, 5, _t(text), new_x="LMARGIN", new_y="NEXT")
    bottom = doc.get_y() + 2.5
    doc.set_fill_color(*SAFFRON)
    doc.rect(left, y, 1.4, bottom - y, "F")
    doc.set_draw_color(*LINE)
    doc.set_line_width(0.3)
    doc.rect(left, y, width, bottom - y)
    doc.set_y(bottom + 4)
