export CORE_DB_URL := $(shell encore db conn-uri core)
export CORE_DB_URL_SHADOW := $(shell encore db conn-uri core --shadow)

.PHONY: db-generate db-migrate db-reset db-seed db-status db-studio db-url db-url-shadow openapi-identity openapi-permissions openapi-tenant

.PHONY: setup
setup: pnpm-install local-secrets db-generate db-migrate docker-compose cosmos-init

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

.PHONY: cosmos-init
cosmos-init: docker-compose
	encore exec -- npx tsx src/tools/scripts/initCosmos.ts

.PHONY: docker-compose
docker-compose:
	docker compose up --detach

.PHONY: db-deploy
db-deploy:
	npx prisma migrate deploy

.PHONY: db-generate
db-generate:
	npx prisma generate

.PHONY: db-env
db-env:
	export CORE_DB_URL="$$(encore db conn-uri core)"; \
	export CORE_DB_URL_SHADOW="$$(encore db conn-uri core --shadow)";
	echo $$CORE_DB_URL && \
	echo $$CORE_DB_URL_SHADOW

.PHONY: db-migrate
db-migrate:
	@echo $(CORE_DB_URL)
	@echo $(CORE_DB_URL_SHADOW)
	npx prisma migrate dev

.PHONY: db-reset
db-reset:
	@echo $(CORE_DB_URL)
	@echo $(CORE_DB_URL_SHADOW)
	npx prisma migrate reset --force
	encore db reset core

.PHONY: db-seed
db-seed:
	encore exec -- npx tsx ./src/services/db/seed.ts

.PHONY: db-seed-dev
db-seed-dev:
	encore exec -- npx tsx ./src/services/db/seed.ts development

.PHONY: db-seed-prod
db-seed-prod:
	encore exec -- npx tsx ./src/services/db/seed.ts production

.PHONY: db-status
db-status:
	npx prisma migrate status

.PHONY: db-studio
db-studio:
	npx prisma studio

.PHONY: local-secrets
local-secrets:
	cp -n .secrets.local.cue.sample .secrets.local.cue

.PHONY: openapi-identity
openapi-identity:
	encore gen client --lang=openapi --services=Identity -o ./src/services/docs/generated/api-catalog/identity.json && npx json2yaml ./src/services/docs/generated/api-catalog/identity.json > ./src/services/docs/generated/api-catalog/identity.yaml

.PHONY: openapi-permissions
openapi-permissions:
	encore gen client --lang=openapi --services=Permissions -o ./src/services/docs/generated/api-catalog/permissions.json && npx json2yaml ./src/services/docs/generated/api-catalog/permissions.json > ./src/services/docs/generated/api-catalog/permissions.yaml

.PHONY: openapi-tenant
openapi-tenant:
	encore gen client --lang=openapi --services=Tenant -o ./src/services/docs/generated/api-catalog/tenant.json && npx json2yaml ./src/services/docs/generated/api-catalog/tenant.json > ./src/services/docs/generated/api-catalog/tenant.yaml

.PHONY: openapi-work-item
openapi-work-item:
	encore gen client --lang=openapi --services=work-item -o ./src/services/docs/generated/api-catalog/work-item.json && npx json2yaml ./src/services/docs/generated/api-catalog/work-item.json > ./src/services/docs/generated/api-catalog/work-item.yaml

.PHONY: pnpm-install
pnpm-install:
	pnpm install
