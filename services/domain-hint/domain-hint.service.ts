import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { prisma } from "@/db/connection";
import {
  getDomainHintByUserEmail,
  getDomainHintByHostname,
} from "@/db/client/sql";

export const domainHintService = {
  findByEmail: async (email: string) => {
    const hostname = email.split("@")[1];
    log.info("lookup by email or hostname", { email, hostname });

    const [user, identityProvider] = await Promise.all([
      prisma.$queryRawTyped(getDomainHintByUserEmail(email)),
      prisma.$queryRawTyped(getDomainHintByHostname(hostname)),
    ]);

    let identityProviderId: string | null = null;
    let domainHint: string | null = null;
    let isDeleted = false;

    // not that we expect more than one row,
    // but I couldn't find a way to hint Prisma to return just one row
    // and not an array
    for (const row of user) {
      if (row.deletedAt) {
        log.debug("domain hint is deleted", { email, ...row });
        isDeleted = true;
      } else {
        identityProviderId = row.id;
        domainHint = row.domainHint;
      }
      break;
    }

    // If no domain hint found in user, check identity provider
    if (!domainHint && identityProvider.length > 0) {
      for (const row of identityProvider) {
        log.debug("identity provider found via hostname lookup fallback", { email, ...row });
        identityProviderId = row.id;
        domainHint = row.domainHint;
        break;
      }
    }

    if (isDeleted || !identityProviderId || !domainHint) {
      log.error("no domain hint found", {
        email,
        identityProviderId,
        domainHint,
      });
      throw APIError.notFound("No domain hints found");
    }

    return { identityProviderId, domainHint };
  },
};
