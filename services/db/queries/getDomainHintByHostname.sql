-- @param {String} $1:hostname The hostname of email

SELECT ip.id, ip.domain_hint as "domainHint"
FROM identity.identity_providers ip
WHERE LOWER($1) = ANY(LOWER(ip.hostnames::text)::text[])
  AND ip.deleted_at IS NULL;
