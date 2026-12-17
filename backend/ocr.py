
from pathlib import Path

import pytesseract
from PIL import Image, ImageOps, ImageEnhance


def extract_text(file_path: str):
    """Extract text from a receipt image using Tesseract OCR."""

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    with Image.open(path) as image:
        # Correct image orientation
        image = ImageOps.exif_transpose(image)

        # Improve readability for receipt text
        image = ImageOps.grayscale(image)
        image = ImageEnhance.Contrast(image).enhance(2)

        # Extract English text
        extracted_text = pytesseract.image_to_string(
            image,
            lang="eng",
            config="--oem 1 --psm 6"
        )

    print("OCR prediction completed.")

    extracted_text = extracted_text.strip()

    print(f"OCR extracted {len(extracted_text.splitlines())} lines.")

    return extracted_text
+









+























































