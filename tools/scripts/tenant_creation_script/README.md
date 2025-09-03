# Platform V1 Tenant Creation Script

An enhanced automation script that reduces tenant onboarding time from hours to minutes by automating the complete tenant creation process for Platform V1.

## Features

- 🚀 **Complete Automation**: End-to-end tenant creation including GraphQL API, database setup, and user management
- 👥 **Multiple Admin Users**: Support for adding multiple admin users during tenant creation
- 📁 **Default Project Creation**: Optionally create a default project for new tenants
- 🔒 **Comprehensive Validation**: User existence verification and environment variable validation
- 🛡️ **Error Handling**: Robust error handling with rollback guidance
- 🎯 **Type Safety**: Full type hints and dataclass models for reliability
- ⚙️ **Environment-Based Configuration**: Flexible configuration via environment variables

## Prerequisites

### System Requirements

- Python 3.8 or higher
- Azure CLI installed and configured
- ODBC Driver 17 for SQL Server
- Access to Platform V1 infrastructure

### Azure Authentication

The script requires Azure CLI authentication to access SQL databases:

```bash
az login
```

Ensure your Azure account has the necessary permissions to:
- Access the platform databases (AUTH_DB_NAME, IRIS_DB_NAME, TENANT_DB_NAME)
- Generate Azure AD tokens for SQL Server authentication

### Database Access

You must have appropriate permissions on the following databases:
- **Authentication DB**: Read access to validate user existence
- **Iris DB**: Write access to create tenant accounts
- **Platform Tenant DB**: Write access to create roles, users, and projects

## Installation

### 1. Navigate to Script Directory

```bash
cd tools/scripts/tenant_creation_script
```

### 2. Create Virtual Environment (Recommended)

```bash
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
```

### 3. Install Dependencies

```bash
pip install -r requirements_enhanced.txt
```

### 4. Configure Environment Variables

Copy the environment template and configure your values:

```bash
cp .env.template .env
```

Edit `.env` with your configuration values (see [Configuration](#configuration) section below).

## Configuration

### Required Environment Variables

The script requires the following environment variables to be set:

| Variable | Description | Example |
|----------|-------------|---------|
| `GRAPHQL_ENDPOINT` | Decision Tree GraphQL API endpoint | `https://api-prd.internal.rootsautomation.net/decision-tree` |
| `GRAPHQL_API_KEY` | API key for GraphQL authentication | `your-secret-api-key` |
| `DB_HOST` | Azure SQL Server hostname | `e2pplfrmazsql-server.database.windows.net` |
| `IRIS_DB_NAME` | Iris database name | `pcapa-engine-db` |
| `AUTH_DB_NAME` | Authentication database name | `pfrnd-auth-db` |
| `TENANT_DB_NAME` | Platform tenant database name | `plfrm-tenant-db` |
| `AZURE_AD_RESOURCE` | Azure AD resource identifier | `https://database.windows.net/` |

### Environment Setup Methods

#### Option 1: Using .env file

```bash
# Copy template and edit
cp .env.template .env
# Edit .env file with your values
```

#### Option 2: Export variables directly

```bash
export GRAPHQL_ENDPOINT='https://api-prd.internal.rootsautomation.net/decision-tree'
export GRAPHQL_API_KEY='your-secret-api-key'
export DB_HOST='e2pplfrmazsql-server.database.windows.net'
export IRIS_DB_NAME='pcapa-engine-db'
export AUTH_DB_NAME='pfrnd-auth-db'
export TENANT_DB_NAME='plfrm-tenant-db'
export AZURE_AD_RESOURCE='https://database.windows.net/'
```

#### Option 3: Using source command with .env

```bash
# If you have a .env file, source it
source .env
```

### Environment Validation

The script automatically validates all required environment variables at startup. If any are missing, it will:

1. Display a clear error message listing missing variables
2. Provide examples of how to set them
3. Exit with an error code

Example error output:
```
❌ ERROR: Missing required environment variables:
  - GRAPHQL_API_KEY
  - DB_HOST

Please set all required environment variables before running the script.
Example:
  export GRAPHQL_API_KEY='your-value'
  export DB_HOST='your-value'

You can also use the .env.template file as a reference.
```

## Usage

### Basic Usage

```bash
python create_tenant.py
```

### Step-by-Step Process

The script will guide you through an interactive process:

1. **Azure Authentication Check**: Verifies you're logged into Azure CLI
2. **Tenant Information**: Prompts for tenant name and your details
3. **Additional Admin Users**: Option to add multiple admin users
4. **Default Project**: Option to create a default project
5. **User Validation**: Verifies all users exist in the platform database
6. **Tenant Creation**: Creates tenant via GraphQL API
7. **Database Setup**: Configures Iris and Platform databases
8. **Success Summary**: Displays creation results

### Example Session

```
🚀 Enhanced Tenant Creation Script v2.0
==================================================
✓ Azure login successful.

=== Tenant Information ===
Enter the tenant name: Acme Corporation
Current user: john.doe@rootsautomation.com

Primary admin user details:
Enter your first name: John
Enter your last name: Doe

=== Additional Admin Users ===
Do you want to add additional admin users? (y/n): y

Adding user #1:
Email address: jane.smith@acme.com
First name: Jane
Last name: Smith
Add another user? (y/n): n

=== Default Project ===
Create a default project? (y/n): y
Project name: Acme Main Project
Project description (optional): Primary project for Acme Corporation

Validating users...
✓ User john.doe@rootsautomation.com validated (ID: usr_123)
✓ User jane.smith@acme.com validated (ID: usr_456)

Creating tenant 'Acme Corporation'...
✓ Tenant created via GraphQL with ID: tenant_789

Setting up Iris database...
✓ Database connection established to pcapa-engine-db
✓ Iris DB account created successfully

Setting up platform database...
✓ Database connection established to plfrm-tenant-db
✓ Tenant roles created successfully
✓ User john.doe@rootsautomation.com added to tenant with admin role
✓ User jane.smith@acme.com added to tenant with admin role
✓ Default project 'Acme Main Project' created successfully

==================================================
🎉 TENANT CREATION COMPLETED SUCCESSFULLY!
==================================================
Tenant Name: Acme Corporation
Tenant ID: tenant_789
Primary Admin: john.doe@rootsautomation.com
Additional Admins: 1/1 added
Default Project: ✓ Created

Tenant is ready for use! 🚀
```

## Architecture

### Components Created

The script creates the following components:

1. **GraphQL Tenant**: Creates tenant via Decision Tree API
2. **Iris Account**: Database account in pcapa-engine-db
3. **Platform Roles**: Creates ROOTS_INTERNAL_ADMIN and ANNOTATOR roles
4. **Tenant Users**: Associates users with the tenant and assigns admin roles
5. **Default Project** (optional): Creates a default project for the tenant

### Database Schema

#### Iris Database (pcapa-engine-db)
```sql
-- account table
INSERT INTO [pcapa-engine-db].dbo.account (
    name,
    platform_tenant_uuid,
    monthly_forms_allowance,
    is_scoring_supported,
    is_qa_supported,
    stripe_payment_type,
    stripe_current_period_end,
    subscription_status_past_due,
    is_enabled
)
```

#### Platform Database (plfrm-tenant-db)
```sql
-- tenant_role table
INSERT INTO [plfrm-tenant-db].tenant.tenant_role (
    tenant_id, role_name, created_at, created_by
)

-- tenant_user table  
INSERT INTO [plfrm-tenant-db].tenant.tenant_user (
    tenant_id, platform_user_id, display_name, 
    first_name, last_name, created_at
)

-- tenant_user_role table
INSERT INTO [plfrm-tenant-db].tenant.tenant_user_role (
    tenant_user_id, tenant_role_id, created_at
)

-- project table (optional)
INSERT INTO [plfrm-tenant-db].tenant.project (
    id, tenant_id, name, description, 
    created_at, created_by, is_active
)
```

## Error Handling

### User Validation Errors

If users don't exist in the platform database:
- **Primary user not found**: Script exits with error
- **Additional users not found**: Warning displayed, user skipped

### Database Errors

All database operations are wrapped in transactions with automatic rollback on failure.

### Rollback Guidance

If the script fails partway through, it provides manual cleanup guidance:

```
❌ TENANT CREATION FAILED
Error: Failed to create tenant roles

🔄 ROLLBACK GUIDANCE:
Manual cleanup required:
  - GraphQL tenant ID: tenant_123
  - Iris account for tenant: Test Tenant
  - Platform roles and users for tenant ID: tenant_123
Please contact the platform team for manual cleanup assistance.
```

## Troubleshooting

### Common Issues

#### Azure Authentication
```bash
# Error: You are not logged into Azure
az login

# Verify login
az account show
```

#### Missing Environment Variables
```bash
# Check current variables
env | grep -E "(GRAPHQL|DB_|AZURE)"

# Set missing variables
export GRAPHQL_API_KEY='your-key'
```

#### Database Connection Issues
```bash
# Verify ODBC driver installation
odbcinst -q -d

# Test Azure SQL connectivity
az sql server show --name your-server --resource-group your-rg
```

#### User Not Found Errors
- Ensure users have logged into the platform at least once
- Check email addresses for typos
- Verify users exist in the authentication database

### Debug Mode

For additional debugging information, you can:

1. **Check Azure token**: 
   ```bash
   az account get-access-token --resource https://database.windows.net/
   ```

2. **Test database connectivity**:
   ```bash
   # Test with Azure CLI
   az sql db show --server your-server --name your-db --resource-group your-rg
   ```

3. **Verify GraphQL endpoint**:
   ```bash
   curl -X POST $GRAPHQL_ENDPOINT \
     -H "Ocp-Apim-Subscription-Key: $GRAPHQL_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{"query":"{ __schema { types { name } } }"}'
   ```

## Development

### Code Quality

The script uses:
- **Type hints**: Full type annotations for better IDE support
- **Dataclasses**: Structured data models for user info and results
- **Error handling**: Custom exception types with clear messages
- **Linting**: Code formatted with `ruff`

### Running Linting

```bash
# Install ruff (if not already installed)
pip install ruff

# Run linting
ruff check create_tenant.py

# Auto-fix issues
ruff check --fix create_tenant.py

# Format code
ruff format create_tenant.py
```

### Contributing

When modifying the script:

1. **Update type hints**: Maintain full type annotations
2. **Add error handling**: Use `TenantCreationError` for expected failures
3. **Update documentation**: Keep README and docstrings current
4. **Run linting**: Use `ruff` for code quality
5. **Test thoroughly**: Verify with test tenants in development environment

## Security Considerations

- **API Keys**: Store in environment variables, never commit to code
- **Database Access**: Uses Azure AD authentication, no connection strings with passwords
- **Minimal Permissions**: Script requires only necessary database permissions
- **Error Messages**: Sensitive information excluded from error outputs

## Version History

### v2.0 (Current)
- Environment-based configuration (no hardcoded values)
- Support for multiple admin users
- Default project creation
- Comprehensive error handling and rollback guidance
- Type safety with dataclasses and type hints
- Enhanced user validation
- Improved interactive experience

### v1.0 (Legacy)
- Basic tenant creation
- Single user support
- Hardcoded configuration values
- Limited error handling

## Support

For issues or questions:

1. **Check troubleshooting section** in this README
2. **Review error messages** for specific guidance
3. **Contact platform team** for infrastructure or permission issues
4. **Check Azure status** for service availability issues

## License

Internal use only - Roots Automation Platform Team
