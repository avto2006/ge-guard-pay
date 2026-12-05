import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from supabase import Client, create_client

ENV_PATH: Path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "").strip()

supabase: Optional[Client] = None
if SUPABASE_URL.startswith("https://") and SUPABASE_KEY:
    try:
        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    except Exception as exc:
        print(f"[MCP SUPABASE INIT SKIP] {exc}")
        supabase = None

IMG_IPHONE_CLASSIC = "https://fdn2.gsmarena.com/vv/pics/apple/apple-iphone-5-1.jpg"
IMG_IPHONE_8 = "https://fdn2.gsmarena.com/vv/pics/apple/apple-iphone-8-1.jpg"
IMG_IPHONE_X = "https://fdn2.gsmarena.com/vv/pics/apple/apple-iphone-x-new.jpg"
IMG_IPHONE_12 = "https://fdn2.gsmarena.com/vv/pics/apple/apple-iphone-12-1.jpg"
IMG_IPHONE_14 = "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/iphone-14-finish-select-202209-6-1inch-midnight?wid=5120&hei=2880&fmt=p-jpg&qlt=80&.v=1661027785546"
IMG_IPHONE_15 = "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/iphone-15-finish-select-202309-6-1inch-black?wid=5120&hei=2880&fmt=p-jpg&qlt=80&.v=1692923777972"
IMG_IPHONE_16 = "https://fdn2.gsmarena.com/vv/pics/apple/apple-iphone-16-1.jpg"

IMG_GALAXY_A05S = "https://images.samsung.com/is/image/samsung/p6pim/ge/sm-a057fzkgeuc/gallery/ge-galaxy-a05s-sm-a057-483407741?$684_547_PNG$"
IMG_GALAXY_A55 = "https://fdn2.gsmarena.com/vv/pics/samsung/samsung-galaxy-a55-5g-1.jpg"
IMG_GALAXY_S24 = "https://images.samsung.com/is/image/samsung/p6pim/ge/2401/gallery/ge-galaxy-s24-s921-sm-s921bzkgcau-539359827?$684_547_PNG$"
IMG_PIXEL_8A = "https://fdn2.gsmarena.com/vv/pics/google/google-pixel-8a-1.jpg"
IMG_XIAOMI_14 = "https://fdn2.gsmarena.com/vv/pics/xiaomi/xiaomi-14-1.jpg"

IMG_MBA_M3 = "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/mba13-midnight-select-202402?wid=904&hei=840&fmt=jpeg&qlt=90&.v=1708367688034"
IMG_MBP_M3 = "https://fdn2.gsmarena.com/vv/pics/apple/apple-macbook-pro-14-2023-1.jpg"
IMG_LENOVO_LOQ = "https://p2-ofp.static.pub/fes/cms/2024/02/13/s6m1f5n83p587t3s8x0f6j64215993.png"
IMG_THINKPAD = "https://fdn2.gsmarena.com/vv/pics/lenovo/lenovo-thinkpad-e14-gen5.jpg"
IMG_ASUS_G14 = "https://dlcdnwebimgs.asus.com/gain/77246266-31d1-4a34-8f3e-b2c86b5e95c0/"
IMG_HP_PAV = "https://ssl-product-images.www8-hp.com/digimemes/prodimg/position/primary/p6786173.jpg"

IMG_AIRPODS_MAX = "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/airpods-max-select-spacegray-202011?wid=940&hei=1112&fmt=png-alpha&.v=1604709508000"
IMG_AIRPODS_PRO2 = "https://fdn2.gsmarena.com/vv/pics/apple/apple-airpods-pro-2nd-gen-1.jpg"
IMG_SONY_XM5 = "https://m.media-amazon.com/images/I/51a1p5L1vDL._AC_SL1500_.jpg"
IMG_JBL_TOUR = "https://fdn2.gsmarena.com/vv/pics/jbl/jbl-tour-one-m2-1.jpg"

CATALOG_PRODUCTS: List[Dict[str, Any]] = [
    # --- iPhones (5 -> 16) ---
    {
        "product_id": "PRD-IP5-32GB",
        "id": "PRD-IP5-32GB",
        "name": "Apple iPhone 5 32GB Slate",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 520.0,
        "rating": 4.4,
        "merchant": "Zoommer",
        "warranty": "6 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_CLASSIC,
        "specs": {"Display": "4.0\" Retina", "Chip": "Apple A6", "Storage": "32GB", "Form Factor": "Compact"},
        "description": "კლასიკური 4-დიუმიანი Apple iPhone 5 32GB — მსუბუქი და კომპაქტური სმარტფონი კოლექციის, სათადარიგო ტელეფონის ან მარტივი ზარებისთვის.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP6-64GB",
        "id": "PRD-IP6-64GB",
        "name": "Apple iPhone 6 64GB Space Gray",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 590.0,
        "rating": 4.5,
        "merchant": "Zoommer",
        "warranty": "6 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_CLASSIC,
        "specs": {"Display": "4.7\" Retina HD", "Chip": "Apple A8", "Storage": "64GB", "Touch ID": "Yes"},
        "description": "Apple iPhone 6 64GB თხელი ალუმინის კორპუსით და Touch ID სკანერით — პრაქტიკული ბიუჯეტური ვარიანტი.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP7-128GB",
        "id": "PRD-IP7-128GB",
        "name": "Apple iPhone 7 128GB Matte Black",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 680.0,
        "rating": 4.55,
        "merchant": "Alta",
        "warranty": "6 თვე",
        "delivery": "1-2 დღე",
        "image_url": IMG_IPHONE_CLASSIC,
        "specs": {"Display": "4.7\" Retina HD", "Chip": "Apple A10 Fusion", "Storage": "128GB", "Water Resist": "IP67"},
        "description": "Apple iPhone 7 128GB სტერეო დინამიკებით, IP67 წყალგამძლეობითა და A10 Fusion ჩიპსეტით.",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-IP8-64GB",
        "id": "PRD-IP8-64GB",
        "name": "Apple iPhone 8 64GB Gold",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 790.0,
        "rating": 4.6,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_8,
        "specs": {"Display": "4.7\" True Tone", "Chip": "Apple A11 Bionic", "Storage": "64GB", "Wireless Charge": "Qi"},
        "description": "Apple iPhone 8 64GB შუშის უკანა პანელით, უსადენო დატენვის მხარდაჭერითა და A11 Bionic პროცესორით.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IPX-256GB",
        "id": "PRD-IPX-256GB",
        "name": "Apple iPhone X 256GB Space Gray",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 960.0,
        "rating": 4.7,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_X,
        "specs": {"Display": "5.8\" Super Retina OLED", "Chip": "Apple A11 Bionic", "Storage": "256GB", "Auth": "Face ID"},
        "description": "Apple iPhone X 256GB OLED ეკრანითა და Face ID სისტემით — 500-1000 ლარის სეგმენტის გამორჩეული მოდელი.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IPXR-128GB",
        "id": "PRD-IPXR-128GB",
        "name": "Apple iPhone XR 128GB Coral",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 990.0,
        "rating": 4.72,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_X,
        "specs": {"Display": "6.1\" Liquid Retina LCD", "Chip": "Apple A12 Bionic", "Storage": "128GB", "Face ID": "Yes"},
        "description": "Apple iPhone XR 128GB A12 Bionic პროცესორითა და გამძლე ბატარეით ყოველდღიური გამოყენებისთვის.",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-IP11-128GB",
        "id": "PRD-IP11-128GB",
        "name": "Apple iPhone 11 128GB Black",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 1550.0,
        "rating": 4.78,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_12,
        "specs": {"Display": "6.1\" Liquid Retina", "Chip": "Apple A13 Bionic", "Storage": "128GB", "Camera": "Dual 12MP"},
        "description": "პოპულარული Apple iPhone 11 128GB ორმაგი კამერითა და სტაბილური A13 Bionic წარმადობით.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP12-128GB",
        "id": "PRD-IP12-128GB",
        "name": "Apple iPhone 12 128GB Blue",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 1690.0,
        "rating": 4.8,
        "merchant": "Elite",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_12,
        "specs": {"Display": "6.1\" Super Retina XDR OLED", "Chip": "Apple A14 Bionic", "Storage": "128GB", "5G": "Yes"},
        "description": "Apple iPhone 12 128GB OLED ეკრანით, MagSafe მხარდაჭერითა და 5G კავშირით.",
        "product_url": "https://ee.ge",
    },
    {
        "product_id": "PRD-IP13-128GB",
        "id": "PRD-IP13-128GB",
        "name": "Apple iPhone 13 128GB Starlight",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 1790.0,
        "rating": 4.84,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_14,
        "specs": {"Display": "6.1\" Super Retina XDR", "Chip": "Apple A15 Bionic", "Storage": "128GB", "Battery": "All-day"},
        "description": "Apple iPhone 13 128GB გაუმჯობესებული ბატარეითა და Cinematic ვიდეო რეჟიმით.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP14-ZOOMMER",
        "id": "PRD-IP14-ZOOMMER",
        "name": "Apple iPhone 14 128GB Midnight",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 1899.0,
        "rating": 4.85,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_14,
        "specs": {"Display": "6.1\" OLED", "Chip": "A15 Bionic", "RAM": "6GB", "Storage": "128GB"},
        "description": "Apple iPhone 14 128GB Midnight — 1500-3000 ლარის სეგმენტის ერთ-ერთი ყველაზე მოთხოვნადი სმარტფონი.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP15-ZOOMMER",
        "id": "PRD-IP15-ZOOMMER",
        "name": "Apple iPhone 15 128GB Black",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 2299.0,
        "rating": 4.9,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_15,
        "specs": {"Display": "6.1\" Dynamic Island OLED", "Chip": "A16 Bionic", "Storage": "128GB", "Port": "USB-C"},
        "description": "Apple iPhone 15 128GB Black Dynamic Island-ით, 48MP კამერითა და USB-C პორტით.",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-IP16-128GB",
        "id": "PRD-IP16-128GB",
        "name": "Apple iPhone 16 128GB Ultramarine",
        "brand": "Apple",
        "category": "Smartphones",
        "price_gel": 3150.0,
        "rating": 4.94,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_IPHONE_16,
        "specs": {"Display": "6.1\" OLED", "Chip": "Apple A18", "RAM": "8GB", "Storage": "128GB"},
        "description": "ახალი თაობის Apple iPhone 16 128GB A18 ჩიპსეტით, Camera Control ღილაკითა და მაღალი ავტონომიურობით (3000+ ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    # --- Android Smartphones ---
    {
        "product_id": "PRD-A05S-ESCALATE",
        "id": "PRD-A05S-ESCALATE",
        "name": "Samsung Galaxy A05s 4/128GB Black",
        "brand": "Samsung",
        "category": "Smartphones",
        "price_gel": 540.0,
        "rating": 4.6,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_GALAXY_A05S,
        "specs": {"Display": "6.7\" FHD+ 90Hz", "RAM": "4GB", "Storage": "128GB", "Battery": "5000 mAh"},
        "description": "Android სმარტფონი Samsung Galaxy A05s 5000 mAh ბატარეითა და 6.7-დიუმიანი 90Hz ეკრანით (500-1000 ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-PIXEL-8A",
        "id": "PRD-PIXEL-8A",
        "name": "Google Pixel 8a 8/128GB Obsidian",
        "brand": "Google",
        "category": "Smartphones",
        "price_gel": 1590.0,
        "rating": 4.86,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_PIXEL_8A,
        "specs": {"Display": "6.1\" OLED 120Hz", "Chip": "Google Tensor G3", "RAM": "8GB", "Storage": "128GB"},
        "description": "Google Pixel 8a Tensor G3 პროცესორით, სუფთა Android გამოცდილებითა და გამორჩეული ფოტოკამერით (1500-3000 ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-A55-256GB",
        "id": "PRD-A55-256GB",
        "name": "Samsung Galaxy A55 5G 8/256GB Awesome Navy",
        "brand": "Samsung",
        "category": "Smartphones",
        "price_gel": 1650.0,
        "rating": 4.82,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_GALAXY_A55,
        "specs": {"Display": "6.6\" Super AMOLED 120Hz", "RAM": "8GB", "Storage": "256GB", "5G": "Yes"},
        "description": "Samsung Galaxy A55 5G მეტალის ჩარჩოთი, 120Hz Super AMOLED ეკრანითა და 256GB მეხსიერებით.",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-S24-ELITE",
        "id": "PRD-S24-ELITE",
        "name": "Samsung Galaxy S24 8/128GB Onyx Black",
        "brand": "Samsung",
        "category": "Smartphones",
        "price_gel": 2150.0,
        "rating": 4.88,
        "merchant": "Elite",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_GALAXY_S24,
        "specs": {"Display": "6.2\" Dynamic AMOLED 2X 120Hz", "RAM": "8GB", "Storage": "128GB", "Color": "Onyx Black"},
        "description": "ფლაგმანი Android სმარტფონი Samsung Galaxy S24 120Hz ეკრანითა და AI ფუნქციებით (1500-3000 ₾ სეგმენტი).",
        "product_url": "https://ee.ge",
    },
    {
        "product_id": "PRD-XIAOMI-14",
        "id": "PRD-XIAOMI-14",
        "name": "Xiaomi 14 12/512GB Black",
        "brand": "Xiaomi",
        "category": "Smartphones",
        "price_gel": 3090.0,
        "rating": 4.89,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_XIAOMI_14,
        "specs": {"Display": "6.36\" LTPO AMOLED 120Hz", "Chip": "Snapdragon 8 Gen 3", "RAM": "12GB", "Storage": "512GB"},
        "description": "მძლავრი Xiaomi 14 Snapdragon 8 Gen 3 პროცესორითა და 512GB მეხსიერებით (3000+ ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    # --- Laptops (Multiple Series) ---
    {
        "product_id": "PRD-HP-PAV-15",
        "id": "PRD-HP-PAV-15",
        "name": "HP Pavilion 15 Series (Ryzen 7 7730U / 16GB / 512GB SSD)",
        "brand": "HP",
        "category": "Computers",
        "price_gel": 1790.0,
        "rating": 4.7,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_HP_PAV,
        "specs": {"Series": "Pavilion 15", "CPU": "Ryzen 7 7730U", "RAM": "16GB", "SSD": "512GB"},
        "description": "HP Pavilion 15 სერიის ლეპტოპი სწავლის, ოფისისა და ვებ-დეველოპმენტისთვის (1500-3000 ₾ სეგმენტი).",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-LEN-THINKPAD-E14",
        "id": "PRD-LEN-THINKPAD-E14",
        "name": "Lenovo ThinkPad E14 Series (Core i5 / 16GB / 512GB SSD)",
        "brand": "Lenovo",
        "category": "Computers",
        "price_gel": 2290.0,
        "rating": 4.85,
        "merchant": "Elite",
        "warranty": "24 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_THINKPAD,
        "specs": {"Series": "ThinkPad E14", "CPU": "Intel Core i5", "RAM": "16GB", "SSD": "512GB"},
        "description": "ბიზნეს და დეველოპერული Lenovo ThinkPad E14 სერია კომფორტული კლავიატურითა და გამძლე კორპუსით.",
        "product_url": "https://ee.ge",
    },
    {
        "product_id": "PRD-LEN-LOQ-15",
        "id": "PRD-LEN-LOQ-15",
        "name": "Lenovo LOQ 15IRX9 Series (i5-13450HX / RTX 4050 / 16GB / 512GB)",
        "brand": "Lenovo",
        "category": "Computers",
        "price_gel": 2480.0,
        "rating": 4.8,
        "merchant": "Elite",
        "warranty": "24 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_LENOVO_LOQ,
        "specs": {"Series": "LOQ 15", "CPU": "Core i5-13450HX", "GPU": "RTX 4050 6GB", "RAM": "16GB"},
        "description": "Lenovo LOQ 15 სერიის ლეპტოპი RTX 4050 გრაფიკითა და 16GB DDR5 მეხსიერებით (1500-3000 ₾ სეგმენტი).",
        "product_url": "https://ee.ge",
    },
    {
        "product_id": "PRD-MB-AIR-M3-8",
        "id": "PRD-MB-AIR-M3-8",
        "name": "Apple MacBook Air 13 M3 Series (8GB / 256GB)",
        "brand": "Apple",
        "category": "Computers",
        "price_gel": 3199.0,
        "rating": 4.9,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_MBA_M3,
        "specs": {"Series": "MacBook Air", "CPU": "Apple M3", "RAM": "8GB", "SSD": "256GB"},
        "description": "Apple MacBook Air 13 M3 სერია უხმო მუშაობითა და ხანგრძლივი ბატარეით (3000+ ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-ASUS-G14",
        "id": "PRD-ASUS-G14",
        "name": "ASUS ROG Zephyrus G14 Series (Ryzen 9 / RTX 4060 / 16GB / 1TB)",
        "brand": "ASUS",
        "category": "Computers",
        "price_gel": 3890.0,
        "rating": 4.92,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1-2 დღე",
        "image_url": IMG_ASUS_G14,
        "specs": {"Series": "ROG Zephyrus G14", "CPU": "Ryzen 9", "GPU": "RTX 4060", "SSD": "1TB"},
        "description": "ASUS ROG Zephyrus G14 სერია 14-დიუმიანი OLED ეკრანითა და RTX 4060 ვიდეობარათით (3000+ ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-MBP-14-M3",
        "id": "PRD-MBP-14-M3",
        "name": "Apple MacBook Pro 14 M3 Series (16GB / 512GB)",
        "brand": "Apple",
        "category": "Computers",
        "price_gel": 4690.0,
        "rating": 4.95,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1-2 დღე",
        "image_url": IMG_MBP_M3,
        "specs": {"Series": "MacBook Pro 14", "CPU": "Apple M3", "RAM": "16GB", "SSD": "512GB"},
        "description": "პროფესიული Apple MacBook Pro 14 M3 სერია Liquid Retina XDR ეკრანითა და 16GB მეხსიერებით (3000+ ₾ სეგმენტი).",
        "product_url": "https://alta.ge",
    },
    # --- Headphones ---
    {
        "product_id": "PRD-AIRPODS-PRO2",
        "id": "PRD-AIRPODS-PRO2",
        "name": "Apple AirPods Pro 2 (USB-C)",
        "brand": "Apple",
        "category": "Audio",
        "price_gel": 740.0,
        "rating": 4.88,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_AIRPODS_PRO2,
        "specs": {"Type": "In-Ear ANC", "Chip": "Apple H2", "Port": "USB-C", "Spatial Audio": "Yes"},
        "description": "Apple AirPods Pro 2 აქტიური ხმაურის ჩახშობით, Adaptive Audio-თი და USB-C ქეისით (500-1000 ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
    {
        "product_id": "PRD-JBL-TOUR-M2",
        "id": "PRD-JBL-TOUR-M2",
        "name": "JBL Tour One M2 Wireless ANC",
        "brand": "JBL",
        "category": "Audio",
        "price_gel": 860.0,
        "rating": 4.75,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_JBL_TOUR,
        "specs": {"Type": "Over-Ear ANC", "Battery": "Up to 50h", "Bluetooth": "5.3", "Color": "Black"},
        "description": "JBL Tour One M2 უსადენო ყურსასმენი 50 საათამდე მუშაობის დროითა და True Adaptive ANC-ით (500-1000 ₾ სეგმენტი).",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-SONY-XM5",
        "id": "PRD-SONY-XM5",
        "name": "Sony WH-1000XM5 Wireless Noise Canceling",
        "brand": "Sony",
        "category": "Audio",
        "price_gel": 1099.0,
        "rating": 4.9,
        "merchant": "Alta",
        "warranty": "12 თვე",
        "delivery": "1-2 დღე",
        "image_url": IMG_SONY_XM5,
        "specs": {"Type": "Over-Ear ANC", "Battery": "Up to 30h", "Charging": "USB-C Fast Charge", "Weight": "250g"},
        "description": "Sony WH-1000XM5 პრემიუმ უსადენო ყურსასმენი 30-საათიანი ბატარეითა და მაღალი ხარისხის ხმაურის ჩახშობით.",
        "product_url": "https://alta.ge",
    },
    {
        "product_id": "PRD-AIRPODS-MAX",
        "id": "PRD-AIRPODS-MAX",
        "name": "Apple AirPods Max Space Gray",
        "brand": "Apple",
        "category": "Audio",
        "price_gel": 1690.0,
        "rating": 4.87,
        "merchant": "Zoommer",
        "warranty": "12 თვე",
        "delivery": "1 დღე",
        "image_url": IMG_AIRPODS_MAX,
        "specs": {"Type": "Over-Ear ANC", "Chip": "Apple H1", "Battery": "Up to 20h", "Color": "Space Gray"},
        "description": "Apple AirPods Max ალუმინის კორპუსით, აქტიური ხმაურის ჩახშობითა და Spatial Audio მხარდაჭერით (1500-3000 ₾ სეგმენტი).",
        "product_url": "https://zoommer.ge",
    },
]


def _seed_supabase_catalog() -> None:
    if not supabase:
        return
    try:
        rows = [
            {
                "product_id": p["product_id"],
                "name": p["name"],
                "brand": p["brand"],
                "category": p["category"],
                "description": p["description"],
                "price_gel": float(p["price_gel"]),
                "merchant": p["merchant"],
                "warranty": p["warranty"],
                "delivery": p["delivery"],
                "rating": float(p["rating"]),
                "image_url": p["image_url"],
                "specs": p["specs"],
                "product_url": p["product_url"],
            }
            for p in CATALOG_PRODUCTS
        ]
        supabase.table("product_catalog").upsert(rows, on_conflict="product_id").execute()
    except Exception as exc:
        print(f"[MCP SEED SKIP] {exc}")


def _get_all_products() -> List[Dict[str, Any]]:
    fallback_map = {p["product_id"]: p for p in CATALOG_PRODUCTS}
    if supabase:
        try:
            res = supabase.table("product_catalog").select("*").execute()
            if res.data:
                merged: List[Dict[str, Any]] = []
                for row in res.data:
                    pid = str(row.get("product_id") or "")
                    fb = fallback_map.get(pid, {})
                    merged.append(
                        {
                            "id": pid,
                            "product_id": pid,
                            "name": str(row.get("name") or fb.get("name") or ""),
                            "brand": str(row.get("brand") or fb.get("brand") or ""),
                            "category": str(row.get("category") or fb.get("category") or "Electronics"),
                            "description": str(row.get("description") or fb.get("description") or ""),
                            "price_gel": float(row.get("price_gel") or fb.get("price_gel") or 0.0),
                            "merchant": str(row.get("merchant") or fb.get("merchant") or "Zoommer"),
                            "warranty": str(row.get("warranty") or fb.get("warranty") or "12 თვე"),
                            "delivery": str(row.get("delivery") or fb.get("delivery") or "1 დღე"),
                            "rating": float(row.get("rating") or fb.get("rating") or 4.8),
                            "image_url": str(row.get("image_url") or fb.get("image_url") or ""),
                            "specs": row.get("specs") if isinstance(row.get("specs"), dict) else fb.get("specs", {}),
                            "product_url": str(row.get("product_url") or fb.get("product_url") or ""),
                        }
                    )
                if merged:
                    return merged
        except Exception as exc:
            print(f"[MCP READ SUPABASE SKIP] {exc}")
    return [dict(p) for p in CATALOG_PRODUCTS]


app = FastAPI(title="GE-Guard MCP Product Catalog", version="2.0")


@app.on_event("startup")
def on_startup() -> None:
    _seed_supabase_catalog()


@app.get("/health")
def health() -> dict:
    items = _get_all_products()
    return {
        "status": "ok",
        "service": "mcp_catalog",
        "port": 8001,
        "count": len(items),
        "supabase_connected": supabase is not None,
    }


@app.get("/tools/products")
def list_products() -> List[Dict[str, Any]]:
    return _get_all_products()


@app.get("/tools/products/{product_id}")
def get_product(product_id: str) -> Dict[str, Any]:
    for item in _get_all_products():
        if item["product_id"] == product_id or item["id"] == product_id:
            return item
    raise HTTPException(status_code=404, detail="Product not found in MCP catalog")


@app.get("/tools/compare")
def compare_products(q: str = Query("")) -> dict:
    products = _get_all_products()
    raw_q = q.strip()
    lower = raw_q.lower()

    if not lower:
        return {"exact": [], "alternatives": sorted(products, key=lambda x: x["price_gel"])[:4]}

    alias_map = {
        "ლეპტოპ": "laptop",
        "ნოუთბუქ": "laptop",
        "კომპიუტერ": "computers",
        "სმარტფონ": "smartphones",
        "ტელეფონ": "smartphones",
        "ანდროიდ": "android",
        "android": "android",
        "ყურსასმენ": "audio",
        "airpods": "airpods",
        "iphone": "iphone",
        "აიფონ": "iphone",
    }
    expanded_terms = [lower]
    for ka_key, en_val in alias_map.items():
        if ka_key in lower:
            expanded_terms.append(en_val)

    android_brands = {"samsung", "google", "xiaomi"}
    tokens = [t for t in lower.replace("/", " ").replace("-", " ").split() if len(t) >= 2]
    for ka_key, en_val in alias_map.items():
        if any(ka_key in tok for tok in tokens):
            tokens.append(en_val)

    def matches_item(item: Dict[str, Any]) -> bool:
        brand_l = str(item.get("brand", "")).lower()
        cat_l = str(item.get("category", "")).lower()
        if ("android" in expanded_terms or "ანდროიდ" in lower) and brand_l in android_brands:
            return True
        if ("laptop" in expanded_terms or "ლეპტოპ" in lower) and cat_l == "computers":
            return True
        if ("smartphones" in expanded_terms or "ტელეფონ" in lower or "სმარტფონ" in lower) and cat_l == "smartphones":
            return True
        if ("audio" in expanded_terms or "ყურსასმენ" in lower) and cat_l == "audio":
            return True

        hay = " ".join(
            [
                str(item.get("name", "")),
                str(item.get("brand", "")),
                str(item.get("category", "")),
                str(item.get("description", "")),
                str(item.get("merchant", "")),
                " ".join(f"{k} {v}" for k, v in (item.get("specs") or {}).items()),
            ]
        ).lower()
        if any(term in hay for term in expanded_terms):
            return True
        if tokens and all(tok in hay for tok in tokens):
            return True
        return False

    exact = [p for p in products if matches_item(p)]
    exact.sort(key=lambda x: float(x["price_gel"]))

    if exact:
        return {"exact": exact, "alternatives": []}

    return {"exact": [], "alternatives": []}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)