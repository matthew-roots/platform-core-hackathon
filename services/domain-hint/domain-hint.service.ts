import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { prisma } from "@/db/connection";

export const domainHintService = {
  findByEmail: async (email: string) => {
    const hostname = email.split("@")[1];
    log.info("lookup by email or hostname", { email, hostname });

    const [user, identityProvider] = await Promise.all([
      prisma.$queryRaw<
        {
          id: string | null;
          domainHint: string | null;
          deletedAt: Date | null;
        }[]
      >`
        SELECT ip.id, ip.domain_hint as "domainHint", u.deleted_at as "deletedAt"
        FROM identity.users u 
        LEFT JOIN identity.user_identities ui ON ui.user_id = u.id
        LEFT JOIN identity.identity_providers ip ON ip.id = ui.identity_provider_id
        WHERE LOWER(u.email) = LOWER(${email})
        AND ip.deleted_at IS NULL
      `,
      prisma.$queryRaw<
        {
          id: string;
          domainHint: string;
        }[]
      >`
        SELECT ip.id, ip.domain_hint as "domainHint"
        FROM identity.identity_providers ip
        WHERE LOWER(${hostname}) = ANY(LOWER(ip.hostnames::text)::text[])
        AND ip.deleted_at IS NULL;
      `,
    ]);

    let identityProviderId: string | null = null;
    let domainHint: string | null = null;
    let isDeleted = false;

    // If user is deleted,
    // we need to short circuit to avoid returning domain hint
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
        log.debug("identity provider found via hostname lookup fallback", {
          email,
          ...row,
        });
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
