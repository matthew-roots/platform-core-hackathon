import { api } from "encore.dev/api";
import { DomainHintController } from "./domain-hint.controller";
import type { SingleResponse } from "@roots-ai/platform-types/responses";
import { DomainHintByUserEmailDto } from "./dto/domain-hint-by-user-email.dto";
import { DomainHintResponseDto } from "./dto/domain-hint-response.dto";

export const findDomainHintByUserEmail = api<
  DomainHintByUserEmailDto,
  SingleResponse<DomainHintResponseDto>
>(
  { auth: false, expose: true, method: "POST", path: "/domain-hint" },
  DomainHintController.findDomainHintByUserEmail,
);
