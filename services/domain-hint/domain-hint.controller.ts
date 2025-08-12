import { singleResponse } from "@roots-ai/platform-libraries/utils/utils";
import { domainHintService } from "./domain-hint.service";
import type { DomainHintByUserEmailDto } from "./dto/domain-hint-by-user-email.dto";
import type { DomainHintResponseDto } from "./dto/domain-hint-response.dto";

export class DomainHintController {
  // Public
  // TODO: add rate limiter
  static async findDomainHintByUserEmail({ email }: DomainHintByUserEmailDto) {
    const { id, domainHint } = await domainHintService.findByEmail(email);
    return singleResponse<DomainHintResponseDto>({
      data: { identityProviderId: id, domainHint },
    });
  }
}
