
from paddleocr import PaddleOCR
from pathlib import Path

# Initialize OCR engine
ocr_engine = PaddleOCR(
    lang="en",
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False,
    enable_mkldnn=False
)


def extract_text(file_path: str):
    """Extract text from a receipt image."""

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    result = ocr_engine.predict(str(path))
    print("OCR prediction completed.")
    extracted_lines = []

    for page in result:
        data = page.json

        if callable(data):
            data = data()

        if isinstance(data, dict):
            page_data = data.get("res", data)
            texts = page_data.get("rec_texts", [])

            extracted_lines.extend(
                text.strip()
                for text in texts
                if text and text.strip()
            )

    print(f"OCR extracted {len(extracted_lines)} lines.")

    return "\n".join(extracted_lines)
