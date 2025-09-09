# Secrets Service - Local Development Configuration
#
# Add these secrets to your secrets.local.cue file for local development
# These settings enable full local mocking of Azure services and K8s secrets

# Azure Table Storage Local Mocking
SECRETSVC_LOCAL_TABLE_STORAGE_PATH: "./local-data/table-storage"

# Kubernetes Secrets Local Mocking  
SECRETSVC_LOCAL_K8S_SECRETS_PATH: "./local-data/k8s-secrets"
SECRETSVC_K8S_WORKFLOW_NAMESPACE: "workflow-runners"

# Local Encryption (DO NOT USE IN PRODUCTION)
SECRETSVC_MOCK_ENCRYPTION_KEY: "local-dev-key-32-characters-long"

# Azure Table Storage Connection (Required)
# For local development with Azurite:
SECRETSVC_AZURE_STORAGE_CONNECTION_STRING: "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;TableEndpoint=http://127.0.0.1:10002/devstoreaccount1;"

# Production Configuration Examples (managed via Encore Cloud)
# SECRETSVC_AZURE_STORAGE_CONNECTION_STRING: "DefaultEndpointsProtocol=https;AccountName=youraccountname;AccountKey=youraccountkey;EndpointSuffix=core.windows.net"
# SECRETSVC_AZURE_KEY_VAULT_URL: "https://your-keyvault.vault.azure.net/"

# Optional: Override default table names
# SECRETSVC_ORGANIZATIONS_TABLE: "organizations"
# SECRETSVC_ENVIRONMENTS_TABLE: "environments" 
# SECRETSVC_VARIABLES_TABLE: "variables"
# SECRETSVC_WORKITEMS_TABLE: "workitems"
