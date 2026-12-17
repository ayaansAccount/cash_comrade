
from sqlalchemy import (
    Column, Integer, String, Date, DateTime,
    Numeric, Text, ForeignKey, func
)
from sqlalchemy.orm import relationship

from database import Base


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(String(255))

    items = relationship("ReceiptItem", back_populates="category")
    receipts = relationship("Receipt", back_populates="category")


class Receipt(Base):
    __tablename__ = "receipts"

    id = Column(Integer, primary_key=True, index=True)
    original_filename = Column(String(255))
    merchant = Column(String(255), nullable=False)
    receipt_date = Column(Date)
    subtotal = Column(Numeric(12, 2))
    tax = Column(Numeric(12, 2))
    total = Column(Numeric(12, 2))
    currency = Column(String(3))
    extracted_text = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # One category for the entire receipt
    category_id = Column(Integer, ForeignKey("categories.id"))

    category = relationship("Category", back_populates="receipts")

    items = relationship(
        "ReceiptItem",
        back_populates="receipt",
        cascade="all, delete-orphan"
    )


class ReceiptItem(Base):
    __tablename__ = "receipt_items"

    id = Column(Integer, primary_key=True, index=True)
    receipt_id = Column(
        Integer,
        ForeignKey("receipts.id", ondelete="CASCADE"),
        nullable=False
    )
    description = Column(String(255), nullable=False)
    quantity = Column(Numeric(10, 3), default=1)
    unit_price = Column(Numeric(12, 2))
    line_total = Column(Numeric(12, 2), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"))

    receipt = relationship("Receipt", back_populates="items")
    category = relationship("Category", back_populates="items")
