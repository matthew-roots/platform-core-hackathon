export CORE_DB_URL := $(shell encore db conn-uri core)
export CORE_DB_URL_SHADOW := $(shell encore db conn-uri core --shadow)

.PHONY: db-generate db-env db-migrate db-reset db-seed db-status db-studio db-url db-url-shadow openapi-identity openapi-permissions openapi-organization

.PHONY: setup
setup: pnpm-install local-secrets db-generate db-env db-migrate docker-compose cosmos-init

.PHONY: dev
dev:
	encore run

.PHONY: build
build:
	encore build

# See https://github.com/encoredev/encore/pull/1607/files for details on fileParallelism
.PHONY: test
test:
	encore test --fileParallelism=true

.PHONY: lint
lint: type-check
	npx biome check --fix

.PHONY: type-check
type-check:
	npx tsc --noEmit

.PHONY: temporal
temporal:
	temporal --version && temporal server start-dev

.PHONY: client
client:
	encore gen client --lang=typescript --ts:shared-types --excluded-services=db,docs,health -o ../frontend/service-client/index.ts

.PHONY: cosmos-init
cosmos-init: docker-compose
	encore exec -- npx tsx ../tools/scripts/initCosmos.ts

.PHONY: docker-compose
docker-compose:
	docker compose up --detach

.PHONY: db-deploy
db-deploy: db-env
	npx prisma migrate deploy

.PHONY: db-env
db-env:
	export CORE_DB_URL="$$(encore db conn-uri core)";
	export CORE_DB_URL_SHADOW="$$(encore db conn-uri core --shadow)";

.PHONY: db-generate
db-generate:
	npx prisma generate

.PHONY: db-migrate
db-migrate: db-env
	npx prisma migrate dev --skip-generate --skip-seed

.PHONY: db-reset
db-reset: db-env
	npx prisma migrate reset --force
	encore db reset core

.PHONY: db-seed
db-seed: db-env
	encore exec -- npx tsx ./db/seed.ts

.PHONY: db-seed-dev
db-seed-dev: db-env
	encore exec -- npx tsx ./db/seed.ts development

.PHONY: db-seed-prod
db-seed-prod: db-env
	encore exec -- npx tsx ./db/seed.ts production

.PHONY: db-status
db-status: db-env
	npx prisma migrate status

.PHONY: db-studio
db-studio: db-env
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

.PHONY: openapi-permissions
openapi-permissions:
	encore gen client --lang=openapi --services=Permissions -o ./docs/generated/api-catalog/permissions.json && npx json2yaml ./docs/generated/api-catalog/permissions.json > ./docs/generated/api-catalog/permissions.yaml

.PHONY: openapi-organization
openapi-organization:
	encore gen client --lang=openapi --services=Organization -o ./docs/generated/api-catalog/organization.json && npx json2yaml ./docs/generated/api-catalog/organization.json > ./docs/generated/api-catalog/organization.yaml

.PHONY: openapi-work-item
openapi-work-item:
	encore gen client --lang=openapi --services=work-item -o ./docs/generated/api-catalog/work-item.json && npx json2yaml ./docs/generated/api-catalog/work-item.json > ./docs/generated/api-catalog/work-item.yaml

.PHONY: pnpm-install
pnpm-install:
	pnpm install
