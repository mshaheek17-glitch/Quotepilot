from sqlalchemy import inspect, text
from sqlmodel import SQLModel, Session, create_engine

from .config import get_settings


def make_engine(url: str | None = None):
    database_url = url or get_settings().database_url
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args, echo=False)


engine = make_engine()


def create_db_and_tables() -> None:
    SQLModel.metadata.create_all(engine)
    # Small additive SQLite/PostgreSQL migrations keep existing demo databases usable.
    migrations = {
        "enquiry": {"completed": "BOOLEAN NOT NULL DEFAULT FALSE"},
        "customer": {
            "daily_message_count": "INTEGER NOT NULL DEFAULT 0",
            "daily_message_date": "DATE",
            "last_message_at": "TIMESTAMP",
        },
        "standingorder": {
            "status_this_week": "VARCHAR(32) NOT NULL DEFAULT 'pending'",
            "current_run_date": "DATE",
        },
        "reminder": {"schedule_key": "VARCHAR(255)"},
        "draft": {"alternative_offer_sent": "BOOLEAN NOT NULL DEFAULT FALSE"},
    }
    with engine.begin() as connection:
        inspector = inspect(connection)
        for table, columns in migrations.items():
            if table not in inspector.get_table_names():
                continue
            present = {column["name"] for column in inspect(connection).get_columns(table)}
            for name, sql_type in columns.items():
                if name not in present:
                    connection.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{name}" {sql_type}'))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_reminder_schedule_key_unique ON reminder (schedule_key)"))


def get_session():
    with Session(engine) as session:
        yield session
