from datetime import datetime

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def add_returned_at(engine: Engine) -> None:
    """Adds the returned_at column to a database made before it existed.

    create_all only makes missing tables, it never adds a column to an existing one.
    Reservations that had already ended count as given back, so they do not all come back in the list.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("reservations")}
    if "returned_at" in columns:
        return
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE reservations ADD COLUMN returned_at TIMESTAMP"))
        # The time comes from Python and not from now() in the database, which runs in another time zone
        connection.execute(
            text("UPDATE reservations SET returned_at = end_date + end_time WHERE end_date + end_time <= :now"),
            {"now": datetime.now()},
        )


def add_problem_reservation(engine: Engine) -> None:
    """Adds the reservation_id column to item_problems in a database made before it existed.

    Problems reported before this change do not know their reservation, they keep it empty.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("item_problems")}
    if "reservation_id" in columns:
        return
    with engine.begin() as connection:
        connection.execute(
            text(
                "ALTER TABLE item_problems ADD COLUMN reservation_id INTEGER "
                "REFERENCES reservations (reservation_id) ON DELETE SET NULL"
            )
        )


def add_summer_period(engine: Engine) -> None:
    """Adds the period of the summer rules to a database made before it existed.

    Both stay empty, so summer rules that were already switched on keep counting all the time.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("application_settings")}
    with engine.begin() as connection:
        for name in ("summer_from_date", "summer_until_date"):
            if name not in columns:
                connection.execute(text(f"ALTER TABLE application_settings ADD COLUMN {name} DATE"))
