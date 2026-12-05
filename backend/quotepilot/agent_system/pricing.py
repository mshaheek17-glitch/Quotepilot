"""Catalogue matching and deterministic price calculation agent."""
from dataclasses import dataclass, field
from typing import Any

from ..agents import ExtractedRequest, compute_totals, match_catalogue
from ..models import CatalogueItem


@dataclass
class PricingResult:
    lines: list[dict[str, Any]] = field(default_factory=list)
    alternatives: list[dict[str, Any]] = field(default_factory=list)
    unmatched: list[str] = field(default_factory=list)
    missing_quantities: list[str] = field(default_factory=list)
    missing_details: list[str] = field(default_factory=list)
    subtotal: float = 0
    gst: float = 0
    total: float = 0


class PricingAgent:
    def run(self, request: ExtractedRequest, catalogue: list[CatalogueItem], gst_rate: float,
            quantities: dict[str, float] | None = None, discount_percent: float = 0) -> PricingResult:
        result = PricingResult()
        for requested in request.items:
            query_text = str(requested["query"])
            hint = str(requested.get("unit_hint") or "").casefold()
            # A counted packet can be matched to the shop's packet SKU (for example,
            # Milk 500ml packet). The catalogue decides the actual pack size.
            if (query_text.casefold() in {"milk", "doodh", "दूध"}
                    and hint not in {"packet", "packets", "pack", "packs", "pkt", "pckt",
                                     "ml", "millilitre", "milliliter", "l", "litre", "liter"}):
                result.missing_details.append("milk pack size")
                continue
            if (query_text.casefold() in {"oil", "tel", "तेल"} and hint not in {"ml", "millilitre", "milliliter", "l", "litre", "liter"}):
                result.missing_details.append("oil quantity or bottle size")
                continue
            if requested.get("quantity") is None:
                result.missing_quantities.append(str(requested["query"]))
                continue
            item, confidence = match_catalogue(str(requested["query"]), catalogue)
            if item is None or confidence < 62:
                result.unmatched.append(str(requested["query"]))
                continue
            quantity = float((quantities or {}).get(item.sku, requested["quantity"]))
            line = {"sku": item.sku, "name": item.name, "quantity": quantity, "unit": item.unit, "rate": float(item.rate)}
            result.lines.append(line)
            if item.stock < quantity:
                replacement = next((candidate for candidate in catalogue if candidate.sku != item.sku
                                   and candidate.category == item.category and candidate.stock >= quantity), None)
                if replacement:
                    result.alternatives.append({
                        "requested_sku": item.sku, "requested_name": item.name,
                        "sku": replacement.sku, "name": replacement.name, "rate": float(replacement.rate),
                        "unit": replacement.unit, "price_difference": round(replacement.rate - item.rate, 2),
                        "stock_available": float(replacement.stock), "requested_stock": float(item.stock),
                    })
        result.subtotal, result.gst, result.total = compute_totals(result.lines, gst_rate, discount_percent)
        return result
