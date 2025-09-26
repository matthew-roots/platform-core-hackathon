import Client, { Local } from "../service-client";

const apiKey = import.meta.env.VITE_ENCORE_API_KEY;

export const apiClient = new Client(Local).with({
  auth: {
    apiKey: apiKey,
  },
});

export default apiClient;
