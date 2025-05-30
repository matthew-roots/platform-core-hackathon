import { secret } from "encore.dev/config";
import { sign, verify } from "@node-rs/jsonwebtoken";
import { AuthData, Subject, Token } from "@/Auth/models";
import { AccessTokenDto } from "@/Auth/token/dto/access-token.dto";

const expiresIn = "1h";
const privateKey = secret("JWT_PRIVATE_KEY");
const publicKey = secret("JWT_PUBLIC_KEY");

export function generateToken(payload: Token) {
  return sign(payload, privateKey());
}

export async function getAuthDataFromToken({
  token,
}: AccessTokenDto): Promise<AuthData> {
  const {
    sub: subject,
    tid: tenantId,
    pids: projectIds,
    scp: permissions,
  } = (await verify(token, privateKey(), {
    aud: ["https://platform.rootsautomation.com"],
  })) as Token;

  const [userType, userID] = subject.split(":") as [
    Subject["type"],
    Subject["id"],
  ];

  return {
    userID,
    userType,
    tenantId,
    projectIds,
    permissions,
  };
}
