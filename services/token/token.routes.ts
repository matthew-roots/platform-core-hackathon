import { api } from "encore.dev/api";
import type {
  SingleResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { TokenController } from "@/token/token.controller";
// import type { RefreshTokenDto } from "./dto/refresh-token.dto";
import type { AuthenticateRequestDto } from "./dto/authenticate-request.dto";
import type { AuthenticateResponseDto } from "./dto/authenticate-response.dto";
// import type { RefreshResponseDto } from "./dto/refresh-response.dto";
import type { IntrospectRequestDto } from "./dto/introspect-request.dto";
import type { IntrospectResponseDto } from "./dto/introspect-response.dto";

export const authenticate = api<
  AuthenticateRequestDto,
  SingleResponse<AuthenticateResponseDto>
>(
  {
    auth: false,
    expose: true,
    method: "POST",
    path: "/token/authenticate",
    tags: ["Tokens"],
  },
  TokenController.authenticate,
);

// export const refresh = api<RefreshTokenDto, SingleResponse<RefreshResponseDto>>(
//   {
//     auth: true,
//     expose: true,
//     method: "POST",
//     path: "/token/refresh",
//     tags: ["Tokens"],
//   },
//   TokenController.refresh,
// );

export const validate = api<void, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "HEAD",
    path: "/token/validate",
    tags: ["Tokens"],
  },
  TokenController.validate,
);

export const introspect = api<
  IntrospectRequestDto,
  SingleResponse<IntrospectResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/token/introspect",
    tags: ["Tokens"],
  },
  TokenController.introspect,
);
