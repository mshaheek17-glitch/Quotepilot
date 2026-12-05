"""Load sample shop, catalogue, customers, standing orders, and eight enquiries."""
from sqlmodel import Session, select

from quotepilot.database import create_db_and_tables, engine
from quotepilot.models import (CatalogueItem, Customer, Draft, Enquiry, EnquiryStatus, Message,
                               Sender, Shop, ShopMode, StandingOrder)
from quotepilot.main import make_draft


def seed() -> None:
    create_db_and_tables()
    with Session(engine) as db:
        existing = db.exec(select(CatalogueItem)).all()
        if existing:
            # Keep existing shop data intact while extending known multilingual aliases.
            aliases_by_sku = {
                "G001": ["ಗೋಧಿ ಹಿಟ್ಟು", "கோதுமை மாவு", "గోధుమ పిండి", "gehun atta"],
                "G002": ["ಅಕ್ಕಿ", "அரிசி", "బియ్యం", "arisi", "biyyam"],
                "G003": ["ಸೂರ್ಯಕಾಂತಿ ಎಣ್ಣೆ", "சூரியகாந்தி எண்ணெய்", "పొద్దుతిరుగుడు నూనె"],
                "G004": ["ಹಾಲು", "பால்", "పాలు"],
                "G006": ["ಸಕ್ಕರೆ", "சர்க்கரை", "చక్కెర"],
                "G007": ["ತೊಗರಿ ಬೇಳೆ", "துவரம் பருப்பு", "కందిపప్పు"],
            }
            for item in existing:
                additions = aliases_by_sku.get(item.sku, [])
                item.aliases = list(dict.fromkeys([*item.aliases, *additions]))
                db.add(item)
            db.commit()
            print("Seed data already exists; added multilingual catalogue aliases without replacing shop data.")
            return
        db.add(Shop(id=1, name="QuotePilot Demo Shop", mode=ShopMode.kirana, gst_rate=5,
                    languages=["English", "Hindi", "Kannada", "Tamil", "Telugu", "Hinglish"]))
        print_items = [
            ("FLY-A4-BW", "A4 black and white flyer", ["flyer a4 bw", "pamphlet", "flyers"], "piece", 2.5, 5000, "printing"),
            ("FLY-A4-C", "A4 colour flyer", ["colour flyer", "color flyer"], "piece", 5, 3000, "printing"),
            ("FLY-A5-BW", "A5 black and white flyer", ["a5 flyer"], "piece", 1.8, 5000, "printing"),
            ("FLY-A5-C", "A5 colour flyer", ["a5 colour flyer"], "piece", 3.5, 3000, "printing"),
            ("VC-500", "Visiting cards 500", ["business cards", "visiting card"], "box", 450, 100, "printing"),
            ("BAN-6X3", "Banner 6x3 ft", ["flex banner", "banner"], "piece", 650, 30, "printing"),
        ]
        grocery = [
            ("G001", "Wheat flour atta", ["atta", "आटा", "ಗೋಧಿ ಹಿಟ್ಟು", "கோதுமை மாவு", "గోధుమ పిండి", "gehun atta"], "kg", 42, 80, "staples"),
            ("G002", "Rice sona masuri", ["rice", "chawal", "चावल", "ಅಕ್ಕಿ", "அரிசி", "బియ్యం", "arisi", "biyyam"], "kg", 58, 100, "staples"),
            ("G003", "Sunflower oil 1L", ["oil", "tel", "तेल", "ಸೂರ್ಯಕಾಂತಿ ಎಣ್ಣೆ", "சூரியகாந்தி எண்ணெய்", "పొద్దుతిరుగుడు నూనె"], "bottle", 135, 40, "oil"),
            ("G004", "Milk 500ml packet", ["milk", "doodh", "दूध", "ಹಾಲು", "பால்", "పాలు"], "packet", 28, 0, "dairy"),
            ("G005", "Toned milk 500ml packet", ["milk alternative", "toned milk"], "packet", 30, 25, "dairy"),
            ("G006", "Sugar", ["cheeni", "चीनी", "ಸಕ್ಕರೆ", "சர்க்கரை", "చక్కెర"], "kg", 46, 60, "staples"),
            ("G007", "Toor dal", ["arhar dal", "तूर दाल", "ತೊಗರಿ ಬೇಳೆ", "துவரம் பருப்பு", "కందిపప్పు"], "kg", 150, 35, "pulses"),
            ("G008", "Moong dal", ["mung dal"], "kg", 125, 28, "pulses"),
            ("G009", "Chana dal", ["gram dal"], "kg", 92, 30, "pulses"),
            ("G010", "Salt", ["namak", "नमक"], "kg", 20, 70, "staples"),
            ("G011", "Tea 250g", ["chai", "चाय"], "packet", 115, 18, "beverages"),
            ("G012", "Coffee 100g", ["कॉफी"], "packet", 95, 15, "beverages"),
            ("G013", "Bath soap", ["sabun", "साबुन"], "piece", 35, 45, "household"),
            ("G014", "Detergent powder 1kg", ["washing powder", "surf"], "packet", 110, 20, "household"),
            ("G015", "Dishwash bar", ["bartan soap"], "piece", 25, 32, "household"),
            ("G016", "Toothpaste 150g", ["paste"], "piece", 78, 24, "personal care"),
            ("G017", "Toothbrush", ["brush"], "piece", 25, 36, "personal care"),
            ("G018", "Biscuits glucose", ["parle g", "biscuit", "बिस्कुट"], "packet", 10, 90, "snacks"),
            ("G019", "Bread", ["pav", "ब्रेड"], "loaf", 40, 12, "bakery"),
            ("G020", "Eggs", ["anda", "अंडा"], "piece", 7, 120, "dairy"),
            ("G021", "Onion", ["pyaz", "प्याज"], "kg", 38, 50, "produce"),
            ("G022", "Potato", ["aloo", "आलू"], "kg", 32, 55, "produce"),
            ("G023", "Tomato", ["tamatar", "टमाटर"], "kg", 30, 40, "produce"),
            ("G024", "Turmeric powder", ["haldi", "हल्दी"], "100g pack", 32, 25, "spices"),
            ("G025", "Red chilli powder", ["mirchi", "मिर्च"], "100g pack", 38, 22, "spices"),
            ("G026", "Coriander powder", ["dhania powder", "धनिया"], "100g pack", 28, 25, "spices"),
            ("G027", "Peanuts", ["groundnut", "moongfali", "मूंगफली"], "kg", 120, 20, "snacks"),
            ("G028", "Jaggery", ["gur", "गुड़"], "kg", 65, 18, "staples"),
            ("G029", "Curd 500g", ["dahi", "दही"], "cup", 35, 14, "dairy"),
            ("G030", "Water bottle 1L", ["paani", "पानी"], "bottle", 20, 60, "beverages"),
        ]
        for row in print_items + grocery:
            db.add(CatalogueItem(sku=row[0], name=row[1], aliases=row[2], unit=row[3], rate=row[4], stock=row[5], category=row[6], low_stock_threshold=5))
        customers = [Customer(telegram_id="demo-1001", name="Asha Stores", language="Hindi", trust_score=70),
                     Customer(telegram_id="demo-1002", name="Ravi Traders", language="Kannada", trust_score=35),
                     Customer(telegram_id="demo-1003", name="Meena", language="English", trust_score=5)]
        db.add_all(customers); db.flush()
        db.add_all([StandingOrder(customer_id=customers[0].id, items=[{"sku":"G001","quantity":10},{"sku":"G003","quantity":4}], weekday=0),
                    StandingOrder(customer_id=customers[1].id, items=[{"sku":"G002","quantity":20},{"sku":"G006","quantity":5}], weekday=4)])
        db.commit()
        samples = [
            (customers[2], "Need 500 flyers deliver by Friday", ShopMode.print),
            (customers[0], "2 kg atta, 1 packet milk, 1 oil, deliver by evening", ShopMode.kirana),
            (customers[1], "ನಾಳೆ 5 kg ಅಕ್ಕಿ ಬೇಕು", ShopMode.kirana),
            (customers[0], "10 kg atta and 2 kg rice", ShopMode.kirana),
            (customers[1], "Need 2 sunflower oil bottles today", ShopMode.kirana),
            (customers[2], "200 visiting cards", ShopMode.print),
            (customers[0], "3 kg sugar and 1 kg toor dal", ShopMode.kirana),
            (customers[2], "One 6x3 banner by tomorrow", ShopMode.print),
        ]
        shop = db.get(Shop, 1)
        for customer, message, mode in samples:
            shop.mode = mode; enquiry = Enquiry(customer_id=customer.id, language=customer.language, source="seed")
            db.add(enquiry); db.flush(); db.add(Message(enquiry_id=enquiry.id, sender=Sender.customer, content=message))
            make_draft(db, enquiry, message)
        shop.mode = ShopMode.kirana
        db.add(shop)
        db.commit()
    print("QuotePilot seed data loaded (30 kirana items, print card, 3 customers, 2 standing orders, 8 enquiries).")


if __name__ == "__main__": seed()
