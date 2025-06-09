import { generateToken } from "@/Auth/token/service";
import type { Token } from "@/Auth/models";

export class TokenController {
  static async generateToken(payload: Token) {
    return generateToken(payload);
  }
}
