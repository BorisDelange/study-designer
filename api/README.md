# Study Designer API

The server of Study Designer's server mode (*Server mode* in docs/architecture.md): protocols,
libraries and files stored with accounts, rights and revisions; the instance's vocabularies as
Parquet, searched with DuckDB, and its data dictionaries. FastAPI, SQLAlchemy 2 and Alembic; SQLite
in the data folder by default, PostgreSQL with `SD_DATABASE_URL` (install the `postgres` extra).
It runs as one process (the vocabulary import jobs live in its memory).

```bash
uv sync                                        # Python 3.12, the dependencies
uv run uvicorn app.main:app_factory --factory --reload --port 8000
uv run pytest                                  # the tests, each on a data folder of its own
uv run ruff check .
```

The settings are environment variables prefixed `SD_` (see `app/config.py`). Run the site against
it with `PUBLIC_API_URL=http://localhost:8000/ SD_CORS_ORIGINS=http://localhost:4321`, or build the
site with `PUBLIC_API_URL=/` and serve it from the API with `SD_STATIC_DIR=../dist`.
