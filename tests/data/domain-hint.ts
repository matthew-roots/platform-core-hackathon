import { domainHintService } from "@roots-ai/platform-services/domain-hint/domain-hint.service";
import { faker } from "@faker-js/faker";

/**
 * Helper to generate a test email for a specific domain
 */
export function generateTestEmailForDomain(domain: string): string {
  return `${faker.internet.username()}@${domain}`;
}

/**
 * Test the domain hint lookup functionality
 */
export async function testDomainHintLookup(email: string) {
  return domainHintService.findByEmail(email);
}
