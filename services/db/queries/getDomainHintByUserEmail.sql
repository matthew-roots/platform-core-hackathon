-- @param {String} $1:email The email of the user
-- @param {String} $2:hostname The hostname of email

SELECT ip.domain_hint, ip.id, 1 as priority
FROM identity.identity_providers ip
INNER JOIN identity.user_identities ui ON ui.identity_provider_id = ip.id
INNER JOIN identity.users u ON u.id = ui.user_id
WHERE u.email = $1

UNION ALL

SELECT ip.domain_hint, ip.id, 2 as priority
FROM identity.identity_providers ip
WHERE $2 = ANY(ip.hostnames)

ORDER BY priority
