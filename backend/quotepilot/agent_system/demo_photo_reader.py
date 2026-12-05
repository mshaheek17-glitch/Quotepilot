"""Exact-byte lookup for the three bundled QuotePilot demo grocery lists."""
from __future__ import annotations

import hashlib
from pathlib import Path


DEMO_TEXT_BY_FILENAME = {
    "list1.png": "2 kg aata\n1 pkt dudh\n1 tel\n6 anda\n1 kg chini",
    "list2.png": "5 kg chawal\n1 L oil\n2 pkt chai patti\n1 dal\n3 sabun",
    "list3.png": "10 pkt biscuit\n2 kg namak\n1 haldi\n4 maggi\n1 doodh",
}
_IMAGE_DIR = Path(__file__).resolve().parents[3] / "demo" / "grocery_lists"


def _load_demo_image_hashes() -> dict[str, str]:
    """Build the exact-byte lookup from the bundled images when the app starts."""
    return {
        hashlib.sha256(path.read_bytes()).hexdigest(): DEMO_TEXT_BY_FILENAME[path.name]
        for path in _IMAGE_DIR.glob("*.png")
        if path.name in DEMO_TEXT_BY_FILENAME
    }


_DEMO_IMAGE_TEXT = _load_demo_image_hashes()


def extract_photo_text(image_bytes: bytes) -> str | None:
    """Return clean text only for an exact bundled image byte sequence."""
    return _DEMO_IMAGE_TEXT.get(hashlib.sha256(image_bytes).hexdigest())
