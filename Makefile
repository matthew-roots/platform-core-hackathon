export CORE_DB_URL := $(shell encore db conn-uri core)
export CORE_DB_URL_SHADOW := $(shell encore db conn-uri core --shadow)

.PHONY: dev run build test db-deploy db-generate db-migrate db-reset db-seed db-status db-studio db-url db-url-shadow openapi-identity openapi-permissions openapi-tenant


dev:
	encore run

build:
	encore build

# See https://github.com/encoredev/encore/pull/1607/files for details on fileParallelism
test:
	encore test --fileParallelism=true

db-deploy:
	npx prisma migrate deploy

db-generate:
	npx prisma generate

db-migrate: 
	@echo $(CORE_DB_URL)
	@echo $(CORE_DB_URL_SHADOW)
	npx prisma migrate dev --schema=./src/db/schema.prisma

db-reset: 
	@echo $(CORE_DB_URL)
	@echo $(CORE_DB_URL_SHADOW)
	npx prisma migrate reset --schema=./src/db/schema.prisma && encore db reset core

db-seed:
	encore exec -- npx tsx ./src/db/seed.ts

db-seed-dev:
	encore exec -- npx tsx ./src/db/seed.ts development

db-seed-test:
	encore exec -- npx tsx ./src/db/seed.ts test

db-seed-prod:
	encore exec -- npx tsx ./src/db/seed.ts production

db-studio:
	npx prisma studio

openapi-identity:
	encore gen client --lang=openapi --services=Identity -o ./openapi/identity.json && npx json2yaml ./openapi/identity.json > ./openapi/identity.yaml

openapi-permissions:
	encore gen client --lang=openapi --services=Permissions -o ./openapi/permissions.json && npx json2yaml ./openapi/permissions.json > ./openapi/permissions.yaml

openapi-tenant:
	encore gen client --lang=openapi --services=Tenant -o ./openapi/tenant.json && npx json2yaml ./openapi/tenant.json > ./openapi/tenant.yaml
