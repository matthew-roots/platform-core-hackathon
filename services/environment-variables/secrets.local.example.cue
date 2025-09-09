# Environment Variables Service - Local Development Configuration
#
# Add these secrets to your secrets.local.cue file for local development
# These settings enable full local mocking of Azure services and K8s secrets

# Azure Table Storage Local Mocking
ENVVARS_LOCAL_TABLE_STORAGE_PATH: "./local-data/table-storage"

# Kubernetes Secrets Local Mocking  
ENVVARS_LOCAL_K8S_SECRETS_PATH: "./local-data/k8s-secrets"
ENVVARS_K8S_WORKFLOW_NAMESPACE: "workflow-runners"

# Local Encryption (DO NOT USE IN PRODUCTION)
ENVVARS_MOCK_ENCRYPTION_KEY: "local-dev-key-32-characters-long"

# Production Configuration Examples (managed via Encore Cloud)
# ENVVARS_AZURE_STORAGE_CONNECTION_STRING: "DefaultEndpointsProtocol=https;..."
# ENVVARS_AZURE_KEY_VAULT_URL: "https://your-keyvault.vault.azure.net/"

# Optional: Override default table names
# ENVVARS_ORGANIZATIONS_TABLE: "organizations"
# ENVVARS_ENVIRONMENTS_TABLE: "environments" 
# ENVVARS_VARIABLES_TABLE: "variables"
# ENVVARS_WORKITEMS_TABLE: "workitems"
