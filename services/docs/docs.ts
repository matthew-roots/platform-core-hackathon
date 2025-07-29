import { api } from "encore.dev/api";

export const assets = api.static({
  expose: true,
  path: "/docs/*path",
  dir: "./generated",
});
