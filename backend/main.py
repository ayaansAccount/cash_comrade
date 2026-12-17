
from pathlib import Path
import uuid

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from ocr import extract_text
from receipt_routes import router as receipt_router
from ai_routes import router as ai_router

app = FastAPI(
    title="Cash Comrade API",
    description="AI-powered expense intelligence platform",
    version="1.0.0"
)

# Frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
         "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:65042",
    "http://127.0.0.1:65042",
    "http://localhost:65043",
"http://127.0.0.1:65043",
"https://cash-comrade.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register receipt database routes
app.include_router(receipt_router)
app.include_router(ai_router)

@app.get("/")
def home():
    return {
        "message": "Welcome to Cash Comrade API!",
        "status": "running"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "application": "Cash Comrade"
    }


# Receipt upload directory
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


@app.post("/api/upload")
async def upload_receipt(file: UploadFile = File(...)):

    allowed_types = {
        "image/jpeg": {".jpg", ".jpeg"},
        "image/png": {".png"},
        "application/pdf": {".pdf"},
    }

    suffix = Path(file.filename or "").suffix.lower()

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and PDF files are supported."
        )

    if suffix not in allowed_types[file.content_type]:
        raise HTTPException(
            status_code=400,
            detail="File extension does not match the file type."
        )

    saved_name = f"{uuid.uuid4().hex}{suffix}"
    destination = UPLOAD_DIR / saved_name

    contents = await file.read()

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="File is too large. Maximum size is 10 MB."
        )

    destination.write_bytes(contents)

    try:
        if suffix == ".pdf":
            import fitz

            pdf = fitz.open(destination)
            extracted_text = ""

            for page in pdf:
                pix = page.get_pixmap(
                    matrix=fitz.Matrix(2, 2)
                )

                image_path = UPLOAD_DIR / f"{uuid.uuid4().hex}.png"
                pix.save(image_path)

                extracted_text += extract_text(str(image_path)) + "\n"
                image_path.unlink(missing_ok=True)

            pdf.close()

        else:
            extracted_text = extract_text(str(destination))

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Receipt uploaded, but OCR failed: {str(e)}"
        )

    return {
        "message": "Receipt uploaded and scanned successfully!",
        "original_filename": file.filename,
        "saved_as": saved_name,
        "extracted_text": extracted_text
    }
