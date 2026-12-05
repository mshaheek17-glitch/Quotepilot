"""Clarification agent asks exactly one missing-field question per turn."""
import re

from ..agents import ExtractedRequest


class ClarificationAgent:
    def next_question(self, request: ExtractedRequest, mode: str, source_text: str,
                      unmatched: list[str] | None = None, alternatives: list[dict] | None = None,
                      missing_quantities: list[str] | None = None,
                      missing_details: list[str] | None = None) -> str | None:
        text = source_text.lower()
        unmatched = unmatched or []
        missing_quantities = list(missing_quantities or [])
        missing_quantities.extend(str(item["query"]) for item in request.items
                                  if item.get("quantity") is None and str(item["query"]) not in missing_quantities)
        missing_details = missing_details or []
        if alternatives:
            option = alternatives[0]
            difference = float(option.get("price_difference", 0))
            comparison = (f" It costs ₹{float(option['rate']):.2f} "
                          f"({('₹' if difference >= 0 else '-₹')}{abs(difference):.2f} per {option.get('unit', 'unit')}).")
            return (f"{option['requested_name']} is out of stock. Would you like "
                    f"{option['name']} instead?{comparison}")
        if unmatched:
            return f"Which catalogue item did you mean by ‘{unmatched[0]}’?"
        if missing_quantities:
            return f"How many {missing_quantities[0]} would you like?"
        if missing_details:
            if missing_details[0] == "milk pack size":
                return "Which milk pack size would you like (for example, 500 ml or 1 litre)?"
            return "What oil quantity or bottle size would you like?"
        if not request.items:
            return request.clarification or "I couldn't identify an item. Please send the item name and quantity, for example: 2 kg atta."
        if mode == "print":
            if not re.search(r"\b(a[3456]|size)\b", text):
                return "What paper size should I use (A4, A5, or another size)?"
            if not re.search(r"\b\d+(?:\.\d+)?\b", text):
                return "How many copies do you need?"
            if not re.search(r"\b(colou?r|black|white|mono|bw|single[- ]side|both[- ]side)\b", text):
                return "Should this be colour or black and white?"
            if not re.search(r"\b(today|tomorrow|by\s+\w+|before\s+\w+|evening|morning|pickup|pick up)\b", text):
                return "When do you need this order?"
        return request.clarification
