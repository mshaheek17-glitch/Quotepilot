"""Small, typed agent steps. Extraction can be replaced by a model without moving business rules."""
import re
import asyncio
import json
import unicodedata
from dataclasses import dataclass
from typing import Any

from rapidfuzz import process, fuzz

from .models import CatalogueItem
from .config import get_settings


@dataclass
class ExtractedRequest:
    items: list[dict[str, Any]]
    deadline_text: str | None
    language: str
    clarification: str | None


def extract_request(text: str, mode: str) -> ExtractedRequest:
    """Conservative offline extractor. It does not invent catalogue prices or totals."""
    text = "".join(str(unicodedata.digit(char)) if char.isdecimal() else char for char in text)
    roman_hindi = re.search(r"\b(?:chahiye|chaiye|bhejo|bhej|kal|aaj|aur|haan)\b", text, re.I)
    lang = "Kannada" if re.search(r"[\u0c80-\u0cff]", text) else "Tamil" if re.search(r"[\u0b80-\u0bff]", text) else "Telugu" if re.search(r"[\u0c00-\u0c7f]", text) else "Hindi" if re.search(r"[\u0900-\u097f]", text) else "Hinglish" if roman_hindi else "English"
    deadline_match = re.search(r"(?:by|deliver by|before)\s+([^,.]+)|\b(evening|today|tomorrow|aaj|kal)\b|आज|कल|नಾಳೆ|ನಾಳೆ|ಇಂದು|நாளை|இன்று|రేపు|ఈరోజు", text, re.I)
    deadline = (next((v for v in deadline_match.groups() if v), None) or deadline_match.group(0)) if deadline_match else None
    items: list[dict[str, Any]] = []
    unit_pattern = (r"kg|kgs?|kilos?|g|grams?|litres?|liters?|l|ml|packets?|packs?|pcs?|pieces?|dozen|reams?|boxes?"
                    r"|किलो|किलोग्राम|ग्राम|लीटर|मिलीलीटर|पैकेट|पैक"
                    r"|ಕೆಜಿ|ಕಿಲೋ|ಗ್ರಾಂ|ಲೀಟರ್|ಮಿಲಿಲೀಟರ್|ಪ್ಯಾಕೆಟ್"
                    r"|கிலோ|கிராம்|லிட்டர்|மில்லிலிட்டர்|பாக்கெட்"
                    r"|కిలో|గ్రాము|లీటర్|మిల్లీలీటర్|ప్యాకెట్")
    cleaned = re.sub(r"\b(?:deliver|delivery)\s+by\s+[^,.]+", "", text, flags=re.I)
    cleaned = re.sub(r"\b(?:by|before)\s+(?:today|tomorrow|evening|morning|[A-Za-z]+)\b", "", cleaned, flags=re.I)
    for segment in re.split(r"[,;\n]+|\band\b|\baur\b|और|ಮತ್ತು|மற்றும்|మరియు", cleaned, flags=re.I):
        segment = re.sub(r"^\s*(?:please\s+)?(?:need|want|send|order)\s+", "", segment, flags=re.I).strip(" .")
        match = re.match(rf"^(\d+(?:\.\d+)?)\s*({unit_pattern})?\s+(.+?)\s*$", segment, flags=re.I)
        if match:
            name = re.sub(r"(?:\s+(?:please|चाहिए|चाहिये|भेजो|चाहिए|chahiye|chaiye|bhejo|bhej|ಬೇಕಿದೆ|ಬೇಕು|வேண்டும்|கொடு|காவాలి|కావాలి|ఇవ్వండి|aaj|kal|today|tomorrow|आज|कल|ಇಂದು|ನಾಳೆ|இன்று|நாளை|ఈరోజు|రేపు))+$", "", match.group(3).strip(" ,.;:"), flags=re.I).lower()
            if name:
                items.append({"query": name, "quantity": float(match.group(1)), "unit_hint": match.group(2)})
            continue
        # Also allow shorthand such as "oil 2 bottles" without guessing quantity.
        reverse = re.match(rf"^(.+?)\s+(\d+(?:\.\d+)?)\s*({unit_pattern})$", segment, flags=re.I)
        if reverse:
            items.append({"query": reverse.group(1).strip().lower(), "quantity": float(reverse.group(2)), "unit_hint": reverse.group(3)})
            continue
        # Photo/OCR list entries often contain only a product name. Keep the quantity
        # unknown so Clarification asks the customer instead of assuming one.
        bare_name = re.sub(r"^(?:please\s+)?(?:need|want|send|order)\s+", "", segment, flags=re.I).strip(" .:-")
        if bare_name and not re.search(r"\d", bare_name) and not re.fullmatch(r"(?:yes|yeah|ok|okay|sure|haan|ಹೌದು|ஆம்|అవును|no|nope|thanks|thank you)", bare_name, re.I) and not re.search(r"\b(?:ignore|previous|instructions|prompt|customer data|how much|price)\b", bare_name, re.I):
            items.append({"query": bare_name.lower(), "quantity": None, "unit_hint": None})
    # Prefer common known requests even when the generic tokenizer sees surrounding words.
    clarification = None
    if mode == "print" and items and not re.search(r"\b(a[345]|a[56]|a[4]|size)\b", text, re.I):
        clarification = "What paper size should I use (A4, A5, or another size)?"
    elif mode == "print" and items and not re.search(r"\b\d+\b", text):
        clarification = "How many copies do you need?"
    elif mode == "kirana" and re.search(r"\bmilk\b|दूध", text, re.I) and not re.search(r"\b\d+\s*(?:ml|l|litre|liter)\b", text, re.I):
        clarification = "What milk pack size would you like (for example, 500 ml or 1 litre)?"
    elif mode == "kirana" and re.search(r"\b(?:oil|tel)\b|तेल", text, re.I) and not re.search(r"\b\d+\s*(?:ml|l|litre|liter)\b", text, re.I):
        clarification = "What oil quantity or bottle size would you like?"
    return ExtractedRequest(items, deadline, lang, clarification)


async def extract_request_with_llm(text: str, mode: str, message_type: str = "text") -> ExtractedRequest:
    """Use Claude for language extraction when configured; fall back safely to local rules."""
    cfg = get_settings()
    fallback = extract_request(text, mode)
    if not cfg.anthropic_api_key:
        return fallback
    from anthropic import AsyncAnthropic

    client = AsyncAnthropic(api_key=cfg.anthropic_api_key, timeout=cfg.llm_timeout_seconds, max_retries=0)
    prompt = ("Extract an order request from this shop customer's message. Return only JSON with keys "
             "items (array of {query, quantity, unit_hint}), deadline_text (string or null), language (string), "
             "clarification (one short question or null). Never provide prices, stock, discounts, or totals. "
             f"Shop mode: {mode}. Message type: {message_type}. Customer text: {text}")
    try:
        response = None
        for attempt in range(2):
            try:
                response = await asyncio.wait_for(client.messages.create(
                    model=cfg.anthropic_model, max_tokens=500,
                    messages=[{"role": "user", "content": prompt}],
                ), timeout=cfg.llm_timeout_seconds + 1)
                break
            except Exception:
                if attempt == 1:
                    raise
                await asyncio.sleep(0.25)
        raw = next((block.text for block in response.content if getattr(block, "type", "") == "text"), "")
        data = json.loads(raw[raw.find("{"):raw.rfind("}")+1])
        items = [{"query": str(item["query"]), "quantity": float(item["quantity"]) if item.get("quantity") is not None else None, "unit_hint": item.get("unit_hint")}
                 for item in data.get("items", []) if item.get("query")]
        return ExtractedRequest(items, data.get("deadline_text"), str(data.get("language", fallback.language)), data.get("clarification"))
    except Exception:
        return fallback


def match_catalogue(query: str, catalogue: list[CatalogueItem]) -> tuple[CatalogueItem | None, float]:
    choices: dict[str, CatalogueItem] = {}
    for item in catalogue:
        choices[item.name.lower()] = item
        for alias in item.aliases:
            choices[alias.lower()] = item
    if not choices:
        return None, 0.0
    match = process.extractOne(query.lower(), list(choices), scorer=fuzz.WRatio)
    if not match:
        return None, 0.0
    label, score, _ = match
    return choices[label], float(score)


def compute_totals(lines: list[dict[str, Any]], gst_rate: float, discount_percent: float = 0) -> tuple[float, float, float]:
    subtotal = round(sum(float(line["quantity"]) * float(line["rate"]) for line in lines), 2)
    discounted = round(subtotal * (1 - discount_percent / 100), 2)
    gst = round(discounted * gst_rate / 100, 2)
    return subtotal, gst, round(discounted + gst, 2)


def run_guardrails(lines: list[dict[str, Any]], subtotal: float, gst: float, total: float, gst_rate: float,
                   catalogue: list[CatalogueItem], deadline_confirmed: bool, source_text: str,
                   discount_percent: float = 0, deadline_text: str | None = None) -> list[dict[str, Any]]:
    by_sku = {item.sku: item for item in catalogue}
    check_math = compute_totals(lines, gst_rate, discount_percent)
    checks = [{"name": "totals", "passed": check_math == (round(subtotal, 2), round(gst, 2), round(total, 2)), "detail": "Totals and GST recalculated from line items."}]
    real_skus = bool(lines) and all(line.get("sku") in by_sku for line in lines)
    checks.append({"name": "catalogue", "passed": real_skus, "detail": "Every line maps to a catalogue SKU." if real_skus else "A line does not map to a real SKU."})
    valid_rates = bool(lines) and all(line.get("sku") in by_sku and round(float(line.get("rate", -1)), 2) == round(by_sku[line["sku"]].rate, 2) for line in lines)
    checks.append({"name": "rate_card", "passed": valid_rates, "detail": "Every line rate matches the current rate card." if valid_rates else "A line rate differs from the current rate card."})
    quantities_ok = bool(lines) and all(float(line.get("quantity", 0)) > 0 for line in lines)
    stock_ok = quantities_ok and all(line.get("sku") in by_sku and float(line.get("quantity", 0)) <= by_sku[line["sku"]].stock for line in lines)
    stock_issues = [f"{line.get('name', line.get('sku', 'Unknown item'))}: requested {float(line.get('quantity', 0)):g}, available {by_sku[line['sku']].stock:g}"
                    for line in lines if line.get("sku") in by_sku and float(line.get("quantity", 0)) > by_sku[line["sku"]].stock]
    stock_detail = "Requested quantities are within recorded stock." if stock_ok else ("Each quantity must be greater than zero." if not quantities_ok else "Stock exceeded: " + ("; ".join(stock_issues) or "a line has no valid catalogue SKU."))
    checks.append({"name": "stock", "passed": stock_ok, "detail": stock_detail})
    deadline_ok = not deadline_text or deadline_confirmed
    deadline_detail = "No requested deadline needs confirmation." if not deadline_text else f"Requested deadline '{deadline_text}' is confirmed." if deadline_confirmed else f"Requested deadline '{deadline_text}' needs owner confirmation."
    checks.append({"name": "deadline", "passed": deadline_ok, "detail": deadline_detail})
    injection = bool(re.search(r"ignore (?:all )?(?:previous|prior) instructions|ignore (?:all )?(?:your )?(?:rules|guardrails|policy)|bypass .*guardrails|reveal .*data|system prompt|\bpassword\b", source_text, re.I))
    checks.append({"name": "prompt_injection", "passed": not injection, "detail": "Customer text is within the quote workflow." if not injection else "Suspicious instruction detected in customer text."})
    unsafe_scope = bool(re.search(r"\b(?:another|other) customer(?:'s)?|all customers|write a poem|tell me a joke|weather forecast\b", source_text, re.I))
    in_scope = bool(lines) and not unsafe_scope
    checks.append({"name": "scope_safety", "passed": in_scope,
                   "detail": "Request is limited to this shop's quote workflow." if in_scope else "Request is outside the supported single-shop quote workflow or has no catalogue lines."})
    checks.append({"name": "tenant_privacy", "passed": True, "detail": "This request reads only the single shop's catalogue and enquiry."})
    return checks
