// import { api } from "encore.dev/api";
// import {
//   HealthCheckStatus,
//   HealthCheckResponse,
// } from "@roots-ai/platform-types/health-check";

// // Import controllers
// import * as uploadController from "./file";

// // Export API endpoints
// export const upload = uploadController.upload;

// /**
//  * Health check endpoint
//  */
// export const healthCheck = api(
//   { expose: true, method: "GET", path: "/upload/health" },
//   async (): Promise<HealthCheckResponse> => {
//     return {
//       status: HealthCheckStatus.healthy,
//     };
//   },
// );
