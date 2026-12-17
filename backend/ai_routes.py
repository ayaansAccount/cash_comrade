
from datetime import date
from decimal import Decimal
import requests

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database import get_db
from models import Receipt, Category


router = APIRouter(prefix="/api/ai", tags=["AI Companion"])

OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_MODEL = "llama3.2:3b"


class QuestionRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)


def money(value):
    return float(value or Decimal("0"))


def currency_totals(receipts, field="total"):
    totals = {}

    for receipt in receipts:
        currency = receipt.currency or "USD"
        amount = money(getattr(receipt, field))
        totals[currency] = totals.get(currency, 0) + amount

    return [
        {"currency": currency, "amount": round(amount, 2)}
        for currency, amount in sorted(totals.items())
    ]


def ask_ollama(question, data, fallback_answer):
    prompt = f"""
You are Cash Comrade, a friendly personal expense assistant.

Answer the user's question using ONLY the verified financial data below.

Rules:
- Never invent financial figures.
- Never change or calculate new totals.
- Do not make up receipts, merchants, or transactions.
- If the data does not answer the question, say so.
- Explain the information in simple, friendly language.
- Keep the response concise.

User question:
{question}

Verified financial data:
{data}

Write a helpful answer:
"""

    try:
        response = requests.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.2
                }
            },
            timeout=90
        )

        response.raise_for_status()

        answer = response.json().get("response", "").strip()

        if answer:
            return answer

    except requests.RequestException as error:
        print(f"Ollama connection error: {error}")

    except (ValueError, KeyError) as error:
        print(f"Ollama response error: {error}")

    return fallback_answer


@router.post("/ask")
def ask_question(
    request: QuestionRequest,
    db: Session = Depends(get_db)
):
    question = request.question.strip()
    normalized_question = question.lower()

    receipts = db.query(Receipt).all()

    if not receipts:
        return {
            "answer": "You haven't saved any receipts yet. Upload a receipt first, and I'll help you understand your spending.",
            "data": {}
        }

    # Filter receipts for this month when requested.
    if "this month" in normalized_question or "current month" in normalized_question:
        today = date.today()
        first_day = today.replace(day=1)

        receipts = [
            receipt for receipt in receipts
            if receipt.receipt_date
            and first_day <= receipt.receipt_date <= today
        ]

    if not receipts:
        return {
            "answer": "I couldn't find any saved receipts for that period.",
            "data": {}
        }

    # Tax questions.
    if "tax" in normalized_question:
        totals = currency_totals(receipts, "tax")

        fallback = "Your recorded receipt tax totals are: " + ", ".join(
            f"{item['currency']} {item['amount']:.2f}"
            for item in totals
        )

        data = {"tax_totals": totals}

    else:
        # Find a category mentioned in the question.
        categories = db.query(Category).all()

        matched_category = next(
            (
                category for category in categories
                if category.name.lower() in normalized_question
            ),
            None
        )

        if matched_category:
            category_receipts = [
                receipt for receipt in receipts
                if receipt.category_id == matched_category.id
            ]

            totals = currency_totals(category_receipts)

            if not category_receipts:
                fallback = (
                    f"I couldn't find any saved receipts in "
                    f"{matched_category.name}."
                )
            else:
                fallback = (
                    f"Your spending in {matched_category.name} is: "
                    + ", ".join(
                        f"{item['currency']} {item['amount']:.2f}"
                        for item in totals
                    )
                )

            data = {
                "category": matched_category.name,
                "spending": totals,
                "receipt_count": len(category_receipts)
            }

        # Merchant questions.
        elif any(word in normalized_question for word in [
            "merchant", "store", "shop", "where", "most at"
        ]):
            merchant_totals = {}

            for receipt in receipts:
                merchant = receipt.merchant or "Unknown merchant"
                currency = receipt.currency or "USD"
                key = (merchant, currency)

                merchant_totals[key] = (
                    merchant_totals.get(key, 0)
                    + money(receipt.total)
                )

            results = [
                {
                    "merchant": merchant,
                    "currency": currency,
                    "amount": round(amount, 2)
                }
                for (merchant, currency), amount
                in merchant_totals.items()
            ]

            results.sort(
                key=lambda item: item["amount"],
                reverse=True
            )

            results = results[:5]

            fallback = "Your highest-spending merchants are: " + "; ".join(
                f"{item['merchant']} ({item['currency']} "
                f"{item['amount']:.2f})"
                for item in results
            )

            data = {"top_merchants": results}

        else:
            # General spending question.
            totals = currency_totals(receipts)
            total_count = len(receipts)

            fallback = (
                f"You have {total_count} saved receipts. "
                "Your total recorded spending is: "
                + ", ".join(
                    f"{item['currency']} {item['amount']:.2f}"
                    for item in totals
                )
            )

            data = {
                "receipt_count": total_count,
                "totals_by_currency": totals
            }

    # Generate a conversational answer using local Ollama.
    answer = ask_ollama(
        question=question,
        data=data,
        fallback_answer=fallback
    )

    return {
        "answer": answer,
        "data": data
    }
