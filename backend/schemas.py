
from datetime import date
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field


class ReceiptItemCreate(BaseModel):
    description: str
    quantity: Decimal = Decimal("1")
    unit_price: Optional[Decimal] = None
    line_total: Decimal
    category_id: Optional[int] = None




class ReceiptCreate(BaseModel):
    original_filename: Optional[str] = None
    merchant: str
    receipt_date: Optional[date] = None
    subtotal: Optional[Decimal] = None
    tax: Optional[Decimal] = None
    total: Optional[Decimal] = None
    currency: Optional[str] = "USD"
    extracted_text: Optional[str] = None

    category_id: Optional[int] = None

    items: list[ReceiptItemCreate] = Field(default_factory=list)