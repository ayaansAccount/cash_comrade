
from database import engine, SessionLocal, Base
from models import Category

# Create database tables
Base.metadata.create_all(bind=engine)

# Add default expense categories
default_categories = [
    ("Groceries", "Food and household groceries"),
    ("Dining", "Restaurants and takeaway"),
    ("Transport", "Travel and transportation"),
    ("Healthcare", "Medical and healthcare expenses"),
    ("Shopping", "Clothing and general shopping"),
    ("Utilities", "Electricity, water and internet"),
    ("Entertainment", "Movies, games and leisure"),
    ("Education", "Books, courses and education"),
    ("Housing", "Rent and home expenses"),
    ("Other", "Uncategorized expenses"),
]

db = SessionLocal()

try:
    for name, description in default_categories:
        existing = db.query(Category).filter_by(name=name).first()

        if not existing:
            db.add(Category(name=name, description=description))

    db.commit()
    print("DATABASE TABLES CREATED SUCCESSFULLY!")
    print("DEFAULT CATEGORIES ADDED!")

except Exception as error:
    db.rollback()
    print("DATABASE SETUP FAILED:")
    print(error)

finally:
    db.close()
