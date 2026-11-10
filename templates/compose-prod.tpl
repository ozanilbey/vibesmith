# Created by create-claude-app for decision do.hosting=docker. See DECISIONS.md.
# Production-shaped stack: the app image plus Postgres. Run with
#   docker compose -f docker-compose.prod.yml up -d --build
# Secrets come from the environment (or an env_file you keep out of git), never from this file.
services:
  app:
    build: .
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://app:${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}@postgres:5432/app
    env_file:
      - .env.production
    depends_on:
      postgres:
        condition: service_healthy
      # With do.migrations=on-deploy, uncomment the migrate service below and this dependency so
      # the app only starts after migrations succeed:
      # migrate:
      #   condition: service_completed_successfully

  # migrate:
  #   build:
  #     context: .
  #     target: builder
  #   command: npm run db:migrate
  #   environment:
  #     DATABASE_URL: postgres://app:${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}@postgres:5432/app
  #   depends_on:
  #     postgres:
  #       condition: service_healthy

  postgres:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}
      POSTGRES_DB: app
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d app"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres-data:
