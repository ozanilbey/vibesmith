# Created by create-claude-app for decision pe.database=postgres. See DECISIONS.md.
# Local Postgres matching DATABASE_URL in .env.example. `docker compose up -d`, then
# `npm run db:migrate`.
services:
  postgres:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: app
      POSTGRES_DB: app
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d app"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres-data:
