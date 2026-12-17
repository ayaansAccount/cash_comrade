
from sqlalchemy import text
from database import engine

try:
    with engine.connect() as connection:
        result = connection.execute(text("SELECT version()"))
        print("POSTGRESQL CONNECTED SUCCESSFULLY!")
        print(result.fetchone()[0])

except Exception as error:
    print("DATABASE CONNECTION FAILED:")
    print(error)
