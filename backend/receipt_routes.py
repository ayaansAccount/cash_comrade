
from datetime import date
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models import Receipt, ReceiptItem, Category
from schemas import ReceiptCreate

router = APIRouter(prefix="/api", tags=["Receipts"])


@router.post("/receipts")
def save_receipt(receipt_data: ReceiptCreate, db: Session = Depends(get_db)):
    try:
        category = None

        if receipt_data.category_id is not None:
            category = db.query(Category).filter(
                Category.id == receipt_data.category_id
            ).first()

            if not category:
                raise HTTPException(
                    status_code=400,
                    detail="Selected receipt category does not exist"
                )

        receipt = Receipt(
            original_filename=receipt_data.original_filename,
            merchant=receipt_data.merchant,
            receipt_date=receipt_data.receipt_date,
            subtotal=receipt_data.subtotal,
            tax=receipt_data.tax,
            total=receipt_data.total,
            currency=receipt_data.currency,
            extracted_text=receipt_data.extracted_text,
            category_id=receipt_data.category_id
        )

        db.add(receipt)
        db.flush()

        for item in receipt_data.items:
            receipt_item = ReceiptItem(
                receipt_id=receipt.id,
                description=item.description,
                quantity=item.quantity,
                unit_price=item.unit_price,
                line_total=item.line_total,
                category_id=item.category_id
            )
            db.add(receipt_item)

        db.commit()
        db.refresh(receipt)

        return {
            "message": "Receipt saved successfully",
            "receipt_id": receipt.id,
            "merchant": receipt.merchant,
            "total": receipt.total,
            "category": category.name if category else None,
            "items_saved": len(receipt_data.items)
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Could not save receipt: {str(error)}"
        )


@router.get("/receipts")
def get_receipts(db: Session = Depends(get_db)):
    receipts = (
        db.query(Receipt)
        .options(
            joinedload(Receipt.category),
            joinedload(Receipt.items).joinedload(ReceiptItem.category)
        )
        .order_by(Receipt.created_at.desc())
        .all()
    )

    return [
        {
            "id": receipt.id,
            "merchant": receipt.merchant,
            "receipt_date": receipt.receipt_date,
            "subtotal": receipt.subtotal,
            "tax": receipt.tax,
            "total": receipt.total,
            "currency": receipt.currency,
            "category": (
                receipt.category.name if receipt.category else None
            ),
            "category_id": receipt.category_id,
            "items": [
                {
                    "id": item.id,
                    "description": item.description,
                    "quantity": item.quantity,
                    "unit_price": item.unit_price,
                    "line_total": item.line_total,
                    "category": (
                        item.category.name if item.category else None
                    )
                }
                for item in receipt.items
            ]
        }
        for receipt in receipts
    ]


@router.delete("/receipts/{receipt_id}")
def delete_receipt(receipt_id: int, db: Session = Depends(get_db)):
    receipt = db.query(Receipt).filter(
        Receipt.id == receipt_id
    ).first()

    if not receipt:
        raise HTTPException(
            status_code=404,
            detail="Receipt not found"
        )

    try:
        db.query(ReceiptItem).filter(
            ReceiptItem.receipt_id == receipt_id
        ).delete(synchronize_session=False)

        db.delete(receipt)
        db.commit()

        return {
            "message": "Receipt deleted successfully",
            "receipt_id": receipt_id
        }

    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete receipt: {str(error)}"
        )


@router.get("/categories")
def get_categories(db: Session = Depends(get_db)):
    categories = db.query(Category).order_by(Category.name).all()

    return [
        {
            "id": category.id,
            "name": category.name,
            "description": category.description
        }
        for category in categories
    ]


@router.get("/analytics")
def get_analytics(
    start_date: date = None,
    end_date: date = None,
    db: Session = Depends(get_db)
):
    query = db.query(Receipt).options(
        joinedload(Receipt.category)
    )

    if start_date:
        query = query.filter(Receipt.receipt_date >= start_date)

    if end_date:
        query = query.filter(Receipt.receipt_date <= end_date)

    receipts = query.all()

    totals_by_currency = defaultdict(float)
    category_totals = defaultdict(float)
    monthly_totals = defaultdict(float)
    merchant_totals = defaultdict(float)
    tax_totals = defaultdict(float)

    highest_receipts = []

    for receipt in receipts:
        currency = receipt.currency or "USD"

        if receipt.total is not None:
            amount = float(receipt.total)
            totals_by_currency[currency] += amount

            category_name = (
                receipt.category.name
                if receipt.category else "Uncategorized"
            )

            category_totals[(category_name, currency)] += amount

            merchant_name = receipt.merchant or "Unknown merchant"
            merchant_totals[(merchant_name, currency)] += amount

            if receipt.receipt_date:
                month = receipt.receipt_date.strftime("%Y-%m")
                monthly_totals[(month, currency)] += amount

            highest_receipts.append({
                "id": receipt.id,
                "merchant": receipt.merchant,
                "receipt_date": receipt.receipt_date,
                "total": amount,
                "currency": currency,
                "category": category_name
            })

        if receipt.tax is not None:
            tax_totals[currency] += float(receipt.tax)

    highest_receipts.sort(
        key=lambda receipt: receipt["total"],
        reverse=True
    )

    return {
        "receipt_count": len(receipts),
        "totals_by_currency": [
            {"currency": currency, "amount": round(amount, 2)}
            for currency, amount in totals_by_currency.items()
        ],
        "tax_totals": [
            {"currency": currency, "amount": round(amount, 2)}
            for currency, amount in tax_totals.items()
        ],
        "category_spending": [
            {
                "category": category,
                "currency": currency,
                "amount": round(amount, 2)
            }
            for (category, currency), amount in category_totals.items()
        ],
        "monthly_spending": [
            {
                "month": month,
                "currency": currency,
                "amount": round(amount, 2)
            }
            for (month, currency), amount in monthly_totals.items()
        ],
        "merchant_spending": [
            {
                "merchant": merchant,
                "currency": currency,
                "amount": round(amount, 2)
            }
            for (merchant, currency), amount in merchant_totals.items()
        ],
        "highest_receipts": highest_receipts[:5]
    }
