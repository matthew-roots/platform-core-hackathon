// // encore exec -- npx tsx ./seed.ts

// import { faker } from "@faker-js/faker";
// import { prisma } from "../database";
// import { Tenant } from "../tenant/tenant.model";

// faker.seed(88);

// function createTenant(): Tenant {
//   return {
//     id: faker.string.uuid(),
//     name: faker.company.name(),
//     createdAt: faker.date.past(),
//     updatedAt: faker.date.recent(),
//     decisionTreeId: null,
//   };
// }

// const tenants = Array.from({ length: 10 }, createTenant);

// try {
//   await prisma.tenant.createMany({
//     data: tenants,
//   });
//   console.log("Tenants seeded successfully");
// } catch (error) {
//   console.error("Error seeding tenants:", error);
// } finally {
//   // Disconnect from the database
//   await prisma.$disconnect();
// }
