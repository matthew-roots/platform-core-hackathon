import { api, APIError, Query } from "encore.dev/api";
import { v7 as uuidv7 } from "uuid";

/**
 * Generate UUID v7 strings
 */
export const next = api(
  {
    method: "GET",
    path: "/uuidgen/next",
    expose: true,
  },
  async (req: { count?: Query<number> }): Promise<{ uuids: string[] }> => {
    // Default to 1 if count is not provided
    const count = req.count ?? 1;

    // Validate count is between 1 and 10
    if (count < 1 || count > 10) {
      throw APIError.invalidArgument("Count must be between 1 and 10");
    }

    // Generate the requested number of UUID v7 strings
    const uuids: string[] = [];
    for (let i = 0; i < count; i++) {
      uuids.push(uuidv7());
    }

    return { uuids };
  },
);
