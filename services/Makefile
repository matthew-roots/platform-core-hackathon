export CORE_DB_URL := $(shell encore db conn-uri core)
export CORE_DB_URL_SHADOW := $(shell encore db conn-uri core --shadow)

# All targets are phony (don't create files with these names)
.PHONY: *

help: ## Show this help message
	@sed -n 's/^\([a-z-]*\):.*## \(.*\)/\1	\2/p' $(MAKEFILE_LIST) | expand -t 24

setup: pnpm-install local-secrets db-generate db-env db-migrate docker-compose

dev: ## Start development server
	encore run

build: ## Build the project
	encore build

# See https://github.com/encoredev/encore/pull/1607/files for details on fileParallelism
test: ## Run tests
	encore test --fileParallelism=true

lint: type-check ## Run linting
	npx biome check --fix

type-check: ## Run TypeScript type checking
	npx tsc --noEmit

temporal: ## Start Temporal server
	temporal --version && temporal server start-dev

client: ## Generate TypeScript client
	encore gen client --lang=typescript --ts:shared-types --excluded-services=db,docs,health -o ../frontend/service-client/index.ts

.PHONY: db-deploy
db-deploy: db-env
cosmos-init: docker-compose ## Initialize Cosmos DB
	encore exec -- npx tsx ../tools/scripts/initCosmos.ts

docker-compose: ## Start Docker containers
	docker compose up --detach

local-secrets: ## Copy local secrets template
	cp -n .secrets.local.cue.sample .secrets.local.cue 2>/dev/null || echo ".secrets.local.cue already exists, skipping copy"

pnpm-install: ## Install dependencies
	pnpm install

db-deploy: db-env ## Deploy database migrations
	npx prisma migrate deploy

db-env: ## Set database environment variables
	export CORE_DB_URL="$$(encore db conn-uri core)";
	export CORE_DB_URL_SHADOW="$$(encore db conn-uri core --shadow)";

db-generate: ## Generate Prisma client
	npx prisma generate

db-migrate: db-env ## Run database migrationsmake db-env

	npx prisma migrate dev --skip-generate --skip-seed

db-migrate-new: db-env ## Run database migrations
	npx prisma migrate dev --name create_trigger_schema

db-reset: db-env ## Reset database
	npx prisma migrate reset --force
	encore db reset core

db-seed: db-env ## Seed database
	ENCORE_LOG=info encore exec -- npx tsx ./db/seed.ts

db-seed-dev: db-env ## Seed database for development
	encore exec -- npx tsx ./db/seed.ts development

db-seed-prod: db-env ## Seed database for production
	encore exec -- npx tsx ./db/seed.ts production

db-status: db-env ## Check migration status
	npx prisma migrate status

db-studio: db-env ## Open Prisma Studio
	npx prisma studio

.PHONY: db-url
db-url:
	echo "PostgreSQL URL: $$CORE_DB_URL"

.PHONY: local-secrets
local-secrets:
	cp -n .secrets.local.cue.sample .secrets.local.cue 2>/dev/null || echo ".secrets.local.cue already exists, skipping copy"

.PHONY: openapi-identity
openapi-identity:
	encore gen client --lang=openapi --services=Identity -o ./docs/generated/api-catalog/identity.json && npx json2yaml ./docs/generated/api-catalog/identity.json > ./docs/generated/api-catalog/identity.yaml

openapi-permissions: ## Generate Permissions service OpenAPI
	encore gen client --lang=openapi --services=Permissions -o ./docs/generated/api-catalog/permissions.json && npx json2yaml ./docs/generated/api-catalog/permissions.json > ./docs/generated/api-catalog/permissions.yaml

openapi-organization:
	encore gen client --lang=openapi --services=Organization -o ./docs/generated/api-catalog/organization.json && npx json2yaml ./docs/generated/api-catalog/organization.json > ./docs/generated/api-catalog/organization.yaml

openapi-work-item: ## Generate Work Item service OpenAPI
	encore gen client --lang=openapi --services=work-item -o ./docs/generated/api-catalog/work-item.json && npx json2yaml ./docs/generated/api-catalog/work-item.json > ./docs/generated/api-catalog/work-item.yaml
