# Platform V1 Tenant Creation Script

An enhanced automation script that reduces tenant onboarding time from hours to minutes by automating the complete tenant creation process for Platform V1.

## Features

- 🚀 **Complete Automation**: End-to-end tenant creation including GraphQL API, database setup, and user management
- 👥 **Multiple Admin Users**: Support for adding multiple admin users during tenant creation
- 📁 **Default Project Creation**: Optionally create a default project with automatic member assignment for all admin users
- 🔍 **Tenant Name Validation**: Prevents duplicate tenant creation by checking existing tenant names via REST API
- 🔒 **Comprehensive Validation**: User existence verification, environment variable validation, and tenant name uniqueness checks
- 🛡️ **Error Handling**: Robust error handling with rollback guidance and fail-fast approach
- 🎯 **Type Safety**: Full type hints and dataclass models for reliability
- ⚙️ **Environment-Based Configuration**: Flexible configuration via environment variables with .env file support
- 🧪 **Testing Support**: Built-in testing functionality for project member endpoints
- 🔧 **Auto-Detection**: Automatic ODBC driver detection supporting SQL Server drivers 18, 17, 16, and 15

## Prerequisites

### System Requirements

- Python 3.8 or higher
- Azure CLI installed and configured
- ODBC Driver for SQL Server (supports versions 18, 17, 16, or 15 with automatic detection)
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

The script automatically loads environment variables from a `.env` file if present. 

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
| `GRAPHQL_ENDPOINT` | Decision Tree GraphQL API endpoint | `https://api-stg.internal.rootsautomation.net/decision-tree` |
| `GRAPHQL_API_KEY` | API key for GraphQL authentication | `your_graphql_api_key_here` |
| `TENANT_LIST_API_ENDPOINT` | REST API endpoint to retrieve existing tenant list | `https://api-stg.internal.rootsautomation.net/platform-auth/tenant` |
| `DB_HOST` | Azure SQL Server hostname | `e2pplfrmazsql-server.database.windows.net` |
| `IRIS_DB_NAME` | Iris database name | `pcapa-engine-db` |
| `AUTH_DB_NAME` | Authentication database name | `pfrnd-auth-db` |
| `TENANT_DB_NAME` | Platform tenant database name | `plfrm-tenant-db` |
| `AZURE_AD_RESOURCE` | Azure AD resource identifier | `https://database.windows.net/` |

### Environment Setup

The script automatically loads environment variables from a `.env` file if present in the script directory:

```bash
# Copy template and edit
cp .env.template .env
# Edit .env file with your values
# Run script - it will automatically load the .env file
python create_tenant.py
```

**⚠️ Security Note**: The `.env.template` file contains placeholder values for security. Always use actual API keys only in your local `.env` file and never commit them to version control.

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
  - TENANT_LIST_API_ENDPOINT

Please set all required environment variables before running the script.
Example:
  export GRAPHQL_API_KEY='your-value'
  export DB_HOST='your-value'
  export TENANT_LIST_API_ENDPOINT='your-value'

You can also use the .env.template file as a reference.
```

## Usage

### Basic Usage

```bash
python create_tenant.py
```

### Testing Mode

To test project member endpoint functionality without creating a tenant:

```bash
python create_tenant.py --test-project-members
```

### Step-by-Step Process

The script will guide you through an interactive process:

1. **Azure Authentication Check**: Verifies you're logged into Azure CLI
2. **Tenant List Retrieval**: Fetches existing tenant names to prevent duplicates
3. **Tenant Information**: Prompts for tenant name with duplicate validation and primary user details
4. **Additional Admin Users**: Option to add multiple admin users with interactive prompts
5. **Default Project**: Option to create a default project with automatic member assignment
6. **User Validation**: Verifies all users exist in the platform database
7. **Tenant Creation**: Creates tenant via GraphQL API
8. **Database Setup**: Configures Iris and Platform databases with comprehensive role management
9. **Project Setup**: Creates default project and assigns all admin users as members (if selected)
10. **Success Summary**: Displays detailed creation results

### Example Session

```
🚀 Enhanced Tenant Creation Script v2.2
==================================================
✓ Azure login successful.

Retrieving existing tenant list...
✓ Successfully retrieved 45 tenants
✓ Found 42 unique tenant names

=== Tenant Information ===
Enter the tenant name: Acme Corporation
❌ Error: Tenant name 'Acme Corporation' already exists (ID: 7DEACCF2-5EC2-41BA-A59C-0EE6182B2F03).
Please choose a different tenant name.
Enter the tenant name: New Acme Corporation

Primary admin user details:
New User Email to Onboard: john.doe@acme.com
Enter first name: John
Enter last name: Doe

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
Project description (optional): Primary project for New Acme Corporation

Validating users...
✓ Primary user john.doe@acme.com validated/created
✓ User jane.smith@acme.com validated/created
✓ User validation completed

Creating tenant 'New Acme Corporation'...
✓ Tenant created via GraphQL with ID: ABC123-DEF4-5678-9ABC-DEF123456789

Setting up Iris database...
✓ Database connection established to pcapa-engine-db
✓ Iris DB account created successfully

Setting up platform database...
✓ Database connection established to plfrm-tenant-db
✓ Tenant permissions created successfully
✓ Tenant roles created successfully (ROOTS_ADMIN, ANNOTATOR)
✓ Role-permission relationships established
✓ Primary user john.doe@acme.com added to tenant with admin role
✓ User jane.smith@acme.com added to tenant with admin role (1/1 additional users)
✓ Default project 'Acme Main Project' created successfully
✓ All admin users assigned as project members (2/2 users)

==================================================
🎉 TENANT CREATION COMPLETED SUCCESSFULLY!
==================================================
Tenant Name: New Acme Corporation
Tenant ID: ABC123-DEF4-5678-9ABC-DEF123456789
Primary Admin: john.doe@acme.com
Additional Admins: 1/1 added successfully
Default Project: ✓ Created (2/2 members assigned)

Tenant is ready for use! 🚀
```

## Architecture

### Components Created

The script creates the following components:

1. **GraphQL Tenant**: Creates tenant via Decision Tree API
2. **Iris Account**: Database account in pcapa-engine-db with configured allowances
3. **Platform Permissions**: Creates comprehensive tenant-specific permission set
4. **Platform Roles**: Creates ROOTS_ADMIN and ANNOTATOR roles with proper permissions
5. **Tenant Users**: Associates users with the tenant and assigns admin roles
6. **Default Project** (optional): Creates a default project with automatic member assignment for all admin users
7. **Role-Permission Relationships**: Establishes proper RBAC structure

### Database Schema

The script uses Platform-SQL repository compliant schemas with proper UNIQUEIDENTIFIER types and foreign key relationships.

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
-- tenant_permission table
INSERT INTO [plfrm-tenant-db].tenant.tenant_permission (
    tenant_permission_id, tenant_id, tenant_permission_name, 
    created_at, created_by
)

-- tenant_role table
INSERT INTO [plfrm-tenant-db].tenant.tenant_role (
    tenant_role_id, tenant_id, role_name, created_at, created_by
)

-- tenant_user table  
INSERT INTO [plfrm-tenant-db].tenant.tenant_user (
    tenant_user_id, tenant_id, platform_user_id, display_name, 
    first_name, last_name, created_at
)

-- tenant_user_role table
INSERT INTO [plfrm-tenant-db].tenant.tenant_user_role (
    tenant_user_role_id, tenant_user_id, tenant_role_id, created_at
)

-- project table (optional)
INSERT INTO [plfrm-tenant-db].tenant.project (
    project_id, tenant_id, name, description, 
    created_at, created_by, is_active
)

-- project_member table (optional)
INSERT INTO [plfrm-tenant-db].tenant.project_member (
    project_member_id, project_id, tenant_user_id, 
    created_at, created_by
)
```
INSERT INTO [plfrm-tenant-db].tenant.tenant_user_role (
    tenant_user_id, tenant_role_id, created_at
)

-- project table (optional)
INSERT INTO [plfrm-tenant-db].tenant.project (
    id, tenant_id, name, description, 
    created_at, created_by, is_active
)
```

## Schema Analysis & Platform-SQL Repository Mapping

This section documents the comprehensive analysis of SQL operations in the tenant creation script and their mapping to the Platform-SQL repository schema files.

### Multi-Database Architecture

The tenant creation script operates across **3 distinct database systems**, reflecting the platform's evolved architecture:

| Database | Purpose | Schema Files Location |
|----------|---------|----------------------|
| **platform-auth-db** | Central authentication system | `platform-auth-db/` |
| **tenant-core-db** | Modern tenant architecture | `tenant-core-db/` |
| **platform-capabilities-document-db** | Legacy Iris system | `platform-capabilities-document-db/` |

### SQL Schema File Mapping

#### 1. Platform-Auth Database Schema

**Script Usage**: `platform-auth.[user]` table operations (lines 220-280)

- **Fields Used**: `id`, `name`, `email`, `image`, `created_on`, `verified_on`
- **Repository Status**: 
  - ⚠️ **Missing CREATE TABLE**: The actual table definition is not present in repository search results
  - ✅ **Schema Definition**: `platform-auth-db/Security/platform-auth.sql`
  - ✅ **Foreign Key Reference**: `platform-auth-db/platform-auth/Tables/api_key.sql` references user table
  - ✅ **Extensive Seed Data**: Multiple files show table structure:
    - `platform-auth-db/Scripts/SeedData/ProductionSeed.sql`
    - `docker-seed-data/platform-auth-db-seed-data.sql`
    - `docker-seed-data/dev-seed.sql`
    - `docker-seed-data/qa-seed.sql`

**Inferred Table Structure** (from seed data analysis):
```sql
CREATE TABLE [platform-auth].[user] (
    [id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    [name] NVARCHAR(MAX) NOT NULL,
    [email] NVARCHAR(MAX) NOT NULL,
    [image] NVARCHAR(MAX) NULL,
    [created_on] DATETIME2 NOT NULL,
    [verified_on] DATETIME2 NULL
);
```

#### 2. Tenant Core Database Schema

**Modern tenant architecture with UNIQUEIDENTIFIER pattern and comprehensive audit trails.**

| Table | Repository File | Script Usage | Key Fields |
|-------|----------------|--------------|------------|
| `tenant.tenant_permission` | `tenant-core-db/tenant/Tables/tenant_permission.sql` | Permission seeding (lines 720-750) | `tenant_permission_id`, `tenant_permission_name`, `permission_description` |
| `tenant.tenant_role` | `tenant-core-db/tenant/Tables/tenant_role.sql` | Role creation (lines 760-800) | `tenant_role_id`, `tenant_id`, `role_name` |
| `tenant.tenant_user` | ✅ `tenant-core-db/tenant/Tables/tenant_user.sql` | User-tenant relationships (lines 880-900) | `tenant_user_id`, `tenant_id`, `platform_user_id`, `display_name` |
| `tenant.project` | `tenant-core-db/tenant/Tables/project.sql` | Project creation (lines 940-970) | `project_id`, `tenant_id`, `display_name` |
| `tenant.project_members` | `tenant-core-db/tenant/Tables/project_members.sql` | Project membership management | `id`, `project_id`, `tenant_user_id`, audit fields |

**Additional Supporting Tables**:
- `tenant.tenant` → `tenant-core-db/tenant/Tables/tenant.sql` (main tenant table)
- `tenant.tenant_user_role` → `tenant-core-db/tenant/Tables/tenant_user_role.sql` (role assignments)
- `tenant.tenant_role_permission` → `tenant-core-db/tenant/Tables/tenant_role_permission.sql` (permission mapping)

#### 3. Platform Capabilities Database Schema (Legacy)

**Script Usage**: `dbo.account` operations in Iris database (lines 650-680)

- **Repository File**: ✅ `platform-capabilities-document-db/dbo/Tables/account.sql`
- **Key Fields**: `id`, `name`, `monthly_forms_allowance`, `is_scoring_supported`, `is_qa_supported`, `platform_tenant_uuid`
- **Purpose**: Legacy account management bridging to new tenant architecture

**Related Legacy Tables**:
- `dbo.user_profile` → `platform-capabilities-document-db/dbo/Tables/user_profile.sql`
- `dbo.user_preferences` → `platform-capabilities-document-db/dbo/Tables/user_preferences.sql`
- Multiple `dbo.auth_*` tables → Django authentication system tables

### Schema Design Patterns

#### 1. UNIQUEIDENTIFIER Primary Keys
```sql
-- Consistent pattern across tenant-core-db
[tenant_permission_id] UNIQUEIDENTIFIER CONSTRAINT [DF_tenant_permission_id] DEFAULT (newid()) NOT NULL
```

#### 2. Comprehensive Audit Trails
```sql
-- Standard audit fields across all tenant tables
[created_at] DATETIME2(7) DEFAULT (getutcdate()) NOT NULL,
[created_by] UNIQUEIDENTIFIER NULL,
[updated_at] DATETIME2(7) NULL,
[updated_by] UNIQUEIDENTIFIER NULL,
[deleted_at] DATETIME2(7) NULL,
[deleted_by] UNIQUEIDENTIFIER NULL
```

#### 3. Proper Foreign Key Relationships
```sql
-- Example from tenant_user table
FOREIGN KEY ([tenant_id]) REFERENCES [tenant].[tenant] ([tenant_id]),
CONSTRAINT [UC_TenantUser] UNIQUE ([platform_user_id], [tenant_id])
```

### Schema Evolution Insights

#### 1. **Architecture Migration**
- **Legacy System**: `platform-capabilities-document-db` (Django-based, INTEGER PKs)
- **Modern System**: `tenant-core-db` (UNIQUEIDENTIFIER PKs, comprehensive audit)
- **Bridge Pattern**: Script connects both systems during transition period

#### 2. **Data Type Consistency**
- **Old**: `BIGINT IDENTITY(1,1)` primary keys
- **New**: `UNIQUEIDENTIFIER DEFAULT (newid())` primary keys
- **Timestamps**: Consistent `DATETIME2(7)` usage with UTC defaults

#### 3. **Security & Audit Improvements**
- **Audit Trail**: Every operation tracked with user context
- **Soft Deletes**: `deleted_at`/`deleted_by` pattern for data retention
- **Referential Integrity**: Comprehensive foreign key constraints

### Repository Structure Analysis

```
Platform-SQL/
├── platform-auth-db/
│   ├── Security/platform-auth.sql          # Schema definition
│   ├── platform-auth/Tables/api_key.sql    # References user table
│   └── Scripts/SeedData/                    # User table seed data
├── tenant-core-db/
│   ├── Security/
│   │   ├── tenant.sql                       # Tenant schema
│   │   └── common.sql                       # Common schema
│   └── tenant/Tables/                       # All tenant-related tables
│       ├── tenant.sql
│       ├── tenant_permission.sql
│       ├── tenant_role.sql
│       ├── tenant_user.sql
│       ├── project.sql
│       └── project_members.sql
└── platform-capabilities-document-db/
    └── dbo/Tables/
        ├── account.sql                      # Legacy account table
        ├── user_profile.sql                 # Legacy user management
        └── auth_*.sql                       # Django auth tables
```

### Compliance Verification

✅ **Schema Alignment**: All script SQL operations align with Platform-SQL repository definitions

✅ **Data Type Compliance**: Script uses correct UNIQUEIDENTIFIER types and field lengths

✅ **Foreign Key Integrity**: Script maintains proper referential relationships

✅ **Audit Trail Compliance**: Script populates all required audit fields (`created_at`, `created_by`)

⚠️ **Missing Definition**: The `platform-auth.[user]` table CREATE statement requires investigation

### Recommendations

1. **Investigate Missing User Table**: Locate the `platform-auth.[user]` CREATE TABLE definition
2. **Schema Documentation**: Document the relationship between legacy and modern systems
3. **Migration Path**: Plan the complete migration from legacy to modern tenant architecture
4. **Consistency Check**: Verify all script operations match the latest Platform-SQL repository schemas

This analysis ensures the tenant creation script maintains proper database consistency and follows established platform architecture patterns.

## Error Handling

### Tenant Name Validation

The script now prevents duplicate tenant creation:
- **Exact match found**: Displays error with existing tenant ID and prevents creation
- **Case-insensitive match**: Warns about similar names and asks for confirmation
- **API unavailable**: Script terminates with error (fail-fast approach)

### User Validation Errors

If users don't exist in the platform database:
- **Primary user not found**: User is automatically created in the platform
- **Additional users not found**: Users are automatically created as needed

### Database Errors

All database operations are wrapped in transactions with comprehensive error handling and detailed error messages.

### Rollback Guidance

If the script fails partway through, it provides manual cleanup guidance:

```
❌ TENANT CREATION FAILED
Error: Failed to create tenant roles

🔄 ROLLBACK GUIDANCE:
Manual cleanup required:
  - GraphQL tenant ID: ABC123-DEF4-5678-9ABC-DEF123456789
  - Iris account for tenant: Test Tenant
  - Platform roles and users for tenant ID: ABC123-DEF4-5678-9ABC-DEF123456789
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

#### Tenant List API Issues
```bash
# Error: Failed to retrieve tenant list
# Check API endpoint and key
curl -H "Ocp-Apim-Subscription-Key: $GRAPHQL_API_KEY" $TENANT_LIST_API_ENDPOINT

# Verify environment variables
echo $TENANT_LIST_API_ENDPOINT
echo $GRAPHQL_API_KEY
```

#### Missing Environment Variables
```bash
# Check current variables
env | grep -E "(GRAPHQL|DB_|AZURE|TENANT_LIST)"

# Set missing variables
export GRAPHQL_API_KEY='your-key'
export TENANT_LIST_API_ENDPOINT='your-endpoint'
```

#### Database Connection Issues
```bash
# Verify ODBC driver installation
odbcinst -q -d

# Test Azure SQL connectivity
az sql server show --name your-server --resource-group your-rg
```

#### User Not Found Errors
- Users are now automatically created if they don't exist in the platform database
- Ensure email addresses are correct and users have valid Azure AD accounts
- Check that users can access the platform authentication system

#### Tenant Name Conflicts
- The script automatically validates against existing tenant names
- Choose a unique tenant name if conflicts are detected
- Use descriptive, organization-specific names to avoid conflicts

### Testing Features

#### Project Members Endpoint Testing
```bash
# Test project member functionality
python create_tenant.py --test-project-members
```

This mode allows you to:
- Test API connectivity for project member endpoints
- Validate project IDs and tenant user IDs
- Verify project member addition without creating a tenant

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

4. **Test tenant list endpoint**:
   ```bash
   curl -H "Ocp-Apim-Subscription-Key: $GRAPHQL_API_KEY" \
        -H "Content-Type: application/json" \
        $TENANT_LIST_API_ENDPOINT
   ```

## Development

### Code Quality

The script uses:
- **Type hints**: Full type annotations for better IDE support and reliability
- **Dataclasses**: Structured data models for user info and results
- **Error handling**: Custom exception types with clear messages
- **Environment configuration**: Complete .env file support with validation
- **API integration**: REST API integration for tenant validation
- **Auto-detection**: Automatic ODBC driver detection with fallback support
- **Comprehensive logging**: Detailed progress and error reporting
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
3. **Test thoroughly**: Verify with test tenants in development environment
4. **Update documentation**: Keep README and docstrings current
5. **Run linting**: Use `ruff` for code quality
6. **Test API integration**: Verify tenant list API functionality
7. **Validate schema compliance**: Ensure database operations match Platform-SQL repository

## Security Considerations

- **API Keys**: Store in environment variables, never commit to code
- **Database Access**: Uses Azure AD authentication, no connection strings with passwords
- **Minimal Permissions**: Script requires only necessary database permissions
- **Error Messages**: Sensitive information excluded from error outputs

## Version History

### v2.2 (Current)
- **Tenant Name Validation**: Integrated REST API to prevent duplicate tenant creation
- **Fail-Fast Approach**: Script terminates if tenant list retrieval fails
- **Enhanced User Experience**: Case-insensitive duplicate warnings with user confirmation
- **Platform-SQL Schema Compliance**: All SQL queries verified against Platform-SQL repository
- **Comprehensive Permission Management**: Full RBAC with tenant permissions and role relationships
- **Automatic User Creation**: Users are created in platform if they don't exist
- **Testing Support**: Built-in `--test-project-members` mode for endpoint testing
- **Auto ODBC Detection**: Automatic detection of SQL Server ODBC drivers (18, 17, 16, 15)

### v2.1
- Environment-based configuration with .env file support
- Support for multiple admin users
- Default project creation with automatic member assignment
- Comprehensive error handling and rollback guidance
- Type safety with dataclasses and type hints
- Enhanced user validation

### v2.0
- Complete rewrite with enhanced features
- Multiple admin users support
- Default project creation
- Environment variable configuration
- Robust error handling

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
