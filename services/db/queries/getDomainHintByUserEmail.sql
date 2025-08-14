-- @param {String} $1:email The email of the user

SELECT ip.id, ip.domain_hint as "domainHint", u.deleted_at as "deletedAt"
FROM identity.users u 
INNER JOIN identity.user_identities ui ON ui.user_id = u.id
INNER JOIN identity.identity_providers ip ON ip.id = ui.identity_provider_id
WHERE LOWER(u.email) = LOWER($1)
  AND ip.deleted_at IS NULL
