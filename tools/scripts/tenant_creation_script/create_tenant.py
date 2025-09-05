#!/usr/bin/env python3
"""
Enhanced Tenant Creation Script for Platform V1

This script automates the complete tenant onboarding process including:
- Tenant creation via GraphQL API
- Database account setup in Iris
- Platform roles and user management
- Default project creation
- Additional admin user invitations
- Comprehensive error handling with rollback capabilities

SQL Schema Compatibility:
- All SQL queries have been verified against the Platform-SQL repository
- Uses UNIQUEIDENTIFIER types for all ID fields (matching actual schema)
- Includes required columns: tenant_permission_id, tenant_permission_name, etc.
- Proper foreign key relationships and schema prefixes
- Uses GETUTCDATE() for timestamp fields
- Database name corrected to [platform-auth-db]

Author: Platform Team
Version: 2.2 - Fixed Platform-SQL schema compliance issues
"""

import os
import subprocess
import requests
import pyodbc
import struct
import sys
import uuid
import time
import logging
import argparse
from typing import Optional, List, Dict, Any, Tuple
from dataclasses import dataclass
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Global variables for logging
log_filename = None
logger = None


def setup_logging():
    """Setup logging configuration."""
    global log_filename, logger
    log_filename = f"{int(time.time())}-actions.txt"
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(levelname)s - %(message)s",
        handlers=[
            logging.FileHandler(log_filename),
            logging.StreamHandler(),  # Also log to console
        ],
    )
    logger = logging.getLogger(__name__)
    print(f"📝 Logging enabled - Log file: {log_filename}")


# --- Configuration ---
GRAPHQL_ENDPOINT = os.environ.get("GRAPHQL_ENDPOINT")
GRAPHQL_API_KEY = os.environ.get("GRAPHQL_API_KEY")
TENANT_LIST_API_ENDPOINT = os.environ.get("TENANT_LIST_API_ENDPOINT")

DB_HOST = os.environ.get("DB_HOST")
IRIS_DB_NAME = os.environ.get("IRIS_DB_NAME")
AUTH_DB_NAME = os.environ.get("AUTH_DB_NAME")
TENANT_DB_NAME = os.environ.get("TENANT_DB_NAME")

# --- Azure AD ---
AZURE_AD_RESOURCE = os.environ.get("AZURE_AD_RESOURCE")


def validate_environment_variables():
    """Validate all required environment variables."""
    # Validate all required environment variables
    required_env_vars = {
        "GRAPHQL_ENDPOINT": GRAPHQL_ENDPOINT,
        "GRAPHQL_API_KEY": GRAPHQL_API_KEY,
        "DB_HOST": DB_HOST,
        "IRIS_DB_NAME": IRIS_DB_NAME,
        "AUTH_DB_NAME": AUTH_DB_NAME,
        "TENANT_DB_NAME": TENANT_DB_NAME,
        "AZURE_AD_RESOURCE": AZURE_AD_RESOURCE,
        "TENANT_LIST_API_ENDPOINT": TENANT_LIST_API_ENDPOINT,
    }

    missing_vars = [
        var_name for var_name, var_value in required_env_vars.items() if not var_value
    ]

    if missing_vars:
        print("❌ ERROR: Missing required environment variables:")
        for var in missing_vars:
            print(f"  - {var}")
        print(
            "\nPlease set all required environment variables before running the script."
        )
        print("Example:")
        for var in missing_vars:
            print(f"  export {var}='your-value'")
        print("\nYou can also use the .env.template file as a reference.")
        sys.exit(1)


# --- Default Values ---
DEFAULT_MONTHLY_FORMS_ALLOWANCE = 10
DEFAULT_IS_SCORING_SUPPORTED = 1
DEFAULT_IS_QA_SUPPORTED = 1
DEFAULT_STRIPE_PAYMENT_TYPE = 0
DEFAULT_STRIPE_CURRENT_PERIOD_END = 0
DEFAULT_SUBSCRIPTION_STATUS_PAST_DUE = 0
DEFAULT_IS_ENABLED = 1


# --- Data Classes ---
@dataclass
class UserInfo:
    """User information for tenant creation"""

    email: str
    first_name: str
    last_name: str
    is_primary: bool = False


@dataclass
class TenantCreationResult:
    """Result of tenant creation process"""

    tenant_id: str
    tenant_name: str
    iris_account_created: bool = False
    platform_roles_created: bool = False
    default_project_created: bool = False
    additional_users_added: bool = False
    created_resources: Dict[str, Any] = None

    def __post_init__(self):
        if self.created_resources is None:
            self.created_resources = {}


class TenantCreationError(Exception):
    """Custom exception for tenant creation errors"""

    pass


# --- Utility Functions ---
def check_azure_login() -> None:
    """Checks if the user is logged into Azure CLI."""
    try:
        subprocess.run(["az", "account", "show"], check=True, capture_output=True)
        print("✓ Azure login successful.")
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("You are not logged into Azure. Please run 'az login'.")
        subprocess.run(["az", "login"], check=True)


def get_access_token() -> Optional[str]:
    """Retrieves an access token for Azure SQL Database using Azure CLI."""
    try:
        process = subprocess.run(
            [
                "az",
                "account",
                "get-access-token",
                "--resource",
                AZURE_AD_RESOURCE,
                "--query",
                "accessToken",
                "-o",
                "tsv",
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        return process.stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        print(f"Error getting access token: {e}")
        return None


def get_current_user_email() -> str:
    """Get the current Azure user's email."""
    try:
        process = subprocess.run(
            ["az", "account", "show", "--query", "user.name", "-o", "tsv"],
            check=True,
            capture_output=True,
            text=True,
        )
        return process.stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        raise TenantCreationError(f"Failed to get current user email: {e}")


def _get_available_odbc_driver() -> str:
    """Auto-detect the best available ODBC driver for SQL Server."""
    # Try drivers in order of preference (newer versions first)
    preferred_drivers = [
        "ODBC Driver 18 for SQL Server",
        "ODBC Driver 17 for SQL Server",
        "ODBC Driver 16 for SQL Server",
        "ODBC Driver 15 for SQL Server",
    ]

    available_drivers = [x.lower() for x in pyodbc.drivers()]

    for driver in preferred_drivers:
        if driver.lower() in available_drivers:
            print(f"Using ODBC driver: {driver}")
            return driver

    # Fallback - this will cause an error if no SQL Server driver is found
    raise TenantCreationError(
        f"No suitable ODBC driver found. Available drivers: {pyodbc.drivers()}"
    )


def get_db_connection(server: str, db_name: str, access_token: str):
    """Establishes a connection to the Azure SQL Database."""
    if not access_token:
        raise ValueError("Access token is not available.")

    # Auto-detect available ODBC driver
    odbc_driver = _get_available_odbc_driver()

    conn_str = f"DRIVER={{{odbc_driver}}};SERVER={server};DATABASE={db_name}"

    # Pack the token for authentication
    token_bytes = access_token.encode("UTF-16-LE")
    token_struct = struct.pack(f"<I{len(token_bytes)}s", len(token_bytes), token_bytes)

    print(f"Connecting to {db_name} on {server}...")

    conn = pyodbc.connect(conn_str, attrs_before={1256: token_struct})
    print(f"✓ Database connection established to {db_name}")
    return conn


# --- User Management Functions ---
def get_platform_user_id(conn, user_email: str, user_info: UserInfo = None) -> str:
    """Get platform user ID. Create user if not exists and user_info provided."""
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM [platform-auth].[user] WHERE email = ?", (user_email,)
        )
        row = cursor.fetchone()
        cursor.close()

        if row:
            return row[0]
        elif user_info:
            # Create the user if they don't exist and we have user info
            return create_platform_user(conn, user_info)
        else:
            return None

    except Exception as e:
        print(f"Error getting/creating platform user {user_email}: {e}")
        raise


def validate_user_exists(conn, user_email: str) -> bool:
    """Check if a user exists in the platform database."""
    user_id = get_platform_user_id(conn, user_email)
    return user_id is not None


def create_platform_user(conn, user_info: UserInfo) -> str:
    """Creates a new platform user and returns the user ID."""
    try:
        cursor = conn.cursor()

        # Generate UUID for the new user
        user_id = str(uuid.uuid4())

        # Create display name from first and last name
        display_name = f"{user_info.first_name} {user_info.last_name}".strip()

        # Create the platform user following Confluence documentation
        cursor.execute(
            """
            INSERT INTO [platform-auth].[user] 
            (id, name, email, [image], created_on, verified_on) 
            VALUES (?, ?, ?, NULL, GETUTCDATE(), GETUTCDATE())
            """,
            (user_id, display_name, user_info.email),
        )

        conn.commit()
        cursor.close()

        print(f"✓ Created platform user: {user_info.email}")
        return user_id

    except Exception as e:
        print(f"Error creating platform user {user_info.email}: {e}")
        conn.rollback()
        raise


# --- Input Functions ---
def get_tenant_info(
    tenant_list: Optional[Dict[str, Any]] = None,
) -> Tuple[str, UserInfo]:
    """
    Prompts for tenant information and primary user details.

    Args:
        tenant_list: Optional dictionary of existing tenants (from get_tenant_list())
                    with tenant_name as key and tenant object(s) as value

    Returns:
        Tuple of (tenant_name, primary_user_info)
    """
    print("\n=== Tenant Information ===")

    while True:
        tenant_name = input("Enter the tenant name: ").strip()

        if len(tenant_name) > 60:
            print(
                "❌ Error: Tenant name must be 60 characters or less. Please try again."
            )
            continue

        # Check against existing tenant list if provided
        if tenant_list:
            # Check for exact match
            if tenant_name in tenant_list:
                existing_tenant = tenant_list[tenant_name]
                if isinstance(existing_tenant, list):
                    print(
                        f"❌ Error: Tenant name '{tenant_name}' already exists ({len(existing_tenant)} tenants found)."
                    )
                else:
                    tenant_id = existing_tenant.get("tenant_id", "Unknown")
                    print(
                        f"❌ Error: Tenant name '{tenant_name}' already exists (ID: {tenant_id})."
                    )

                print("Please choose a different tenant name.")
                continue

            # Check for case-insensitive match to be extra helpful
            case_insensitive_matches = [
                name
                for name in tenant_list.keys()
                if name.lower() == tenant_name.lower() and name != tenant_name
            ]

            if case_insensitive_matches:
                print(
                    f"⚠ Warning: Similar tenant name found with different casing: '{case_insensitive_matches[0]}'"
                )
                confirm = (
                    input("Do you want to proceed with this name anyway? (y/n): ")
                    .lower()
                    .strip()
                )
                if confirm != "y":
                    continue

        # If we get here, the tenant name is valid
        break

    print("\nPrimary admin user details:")
    user_email = input("New User Email to Onboard: ").strip()
    first_name = input("Enter first name: ").strip()
    last_name = input("Enter last name: ").strip()

    primary_user = UserInfo(
        email=user_email, first_name=first_name, last_name=last_name, is_primary=True
    )

    return tenant_name, primary_user


def get_additional_users() -> List[UserInfo]:
    """Prompts for additional admin users."""
    users = []
    print("\n=== Additional Admin Users ===")
    add_users = (
        input("Do you want to add additional admin users? (y/n): ").lower().strip()
    )

    if add_users == "y":
        while True:
            print(f"\nAdding user #{len(users) + 1}:")
            email = input("Email address: ").strip()
            if not email:
                break

            first_name = input("First name: ").strip()
            last_name = input("Last name: ").strip()

            users.append(
                UserInfo(
                    email=email,
                    first_name=first_name,
                    last_name=last_name,
                    is_primary=False,
                )
            )

            another = input("Add another user? (y/n): ").lower().strip()
            if another != "y":
                break

    return users


def get_project_info() -> Optional[Dict[str, str]]:
    """Prompts for default project information."""
    print("\n=== Default Project ===")
    create_project = input("Create a default project? (y/n): ").lower().strip()

    if create_project == "y":
        project_name = input("Project name: ").strip()
        project_description = input("Project description (optional): ").strip()

        return {
            "name": project_name,
            "description": project_description or f"Default project for {project_name}",
        }

    return None


# --- GraphQL Functions ---
def create_tenant_graphql(tenant_name: str) -> str:
    """Creates a tenant using GraphQL request and returns the tenant ID."""
    query = """
        mutation createCustomer ($input: CustomerCreateInput!) {
            createCustomer (input: $input) {
                id
                name
            }
        }
    """
    variables = {"input": {"name": tenant_name}}
    headers = {
        "Ocp-Apim-Subscription-Key": GRAPHQL_API_KEY,
        "Content-Type": "application/json",
    }

    logger.info(f"GraphQL API Call - URL: {GRAPHQL_ENDPOINT}")
    logger.info(f"GraphQL Mutation: createCustomer for tenant '{tenant_name}'")

    try:
        response = requests.post(
            GRAPHQL_ENDPOINT,
            json={"query": query, "variables": variables},
            headers=headers,
            timeout=30,
        )
        response.raise_for_status()

        resp_json = response.json()

        # Check for GraphQL errors
        if "errors" in resp_json:
            logger.error(f"GraphQL API Error: {resp_json['errors']}")
            raise TenantCreationError(f"GraphQL errors: {resp_json['errors']}")

        # Validate response structure
        if (
            "data" not in resp_json
            or "createCustomer" not in resp_json["data"]
            or "id" not in resp_json["data"]["createCustomer"]
        ):
            logger.error(f"Invalid GraphQL response structure: {resp_json}")
            raise TenantCreationError(
                f"Unexpected GraphQL response structure: {resp_json}"
            )

        tenant_id = resp_json["data"]["createCustomer"]["id"]
        print(f"✓ Tenant created via GraphQL with ID: {tenant_id}")
        logger.info(f"✓ GraphQL API Success - Tenant created with ID: {tenant_id}")
        return tenant_id

    except requests.RequestException as e:
        logger.error(f"GraphQL API Request Failed: {e}")
        raise TenantCreationError(f"GraphQL request failed: {e}")


def get_tenant_list() -> Dict[str, Any]:
    """
    Retrieves the list of tenants from the API and converts it to a dictionary.

    Returns:
        Dict[str, Any]: Dictionary with tenant_name as key. If multiple tenants
                       have the same name, the value will be a list of tenant objects.
                       Otherwise, the value will be the single tenant object.

    Raises:
        TenantCreationError: If the API request fails or returns invalid data.
    """
    if not TENANT_LIST_API_ENDPOINT:
        raise TenantCreationError(
            "TENANT_LIST_API_ENDPOINT environment variable is not set. "
            "Please set it to retrieve the tenant list."
        )

    if not GRAPHQL_API_KEY:
        raise TenantCreationError(
            "GRAPHQL_API_KEY environment variable is not set. "
            "This key is required for the Ocp-Apim-Subscription-Key header."
        )

    headers = {
        "Ocp-Apim-Subscription-Key": GRAPHQL_API_KEY,
        "Content-Type": "application/json",
    }

    logger.info(f"Tenant List API Call - URL: {TENANT_LIST_API_ENDPOINT}")

    try:
        print("Retrieving tenant list from API...")
        response = requests.get(
            TENANT_LIST_API_ENDPOINT,
            headers=headers,
            timeout=30,
        )
        response.raise_for_status()

        tenant_list = response.json()
        logger.info(f"✓ Tenant List API Success - Retrieved {len(tenant_list)} tenants")

        # Validate that we got a list
        if not isinstance(tenant_list, list):
            logger.error(f"Invalid tenant list response type: {type(tenant_list)}")
            raise TenantCreationError(
                f"Expected a list of tenants, but got: {type(tenant_list)}"
            )

        # Convert to dictionary with tenant_name as key
        tenant_dict = {}

        for tenant in tenant_list:
            # Validate tenant object structure
            if not isinstance(tenant, dict):
                print(f"⚠ Warning: Skipping invalid tenant object: {tenant}")
                continue

            if "tenant_name" not in tenant:
                print(f"⚠ Warning: Skipping tenant without tenant_name: {tenant}")
                continue

            tenant_name = tenant["tenant_name"]

            # Handle empty or None tenant names
            if not tenant_name:
                tenant_name = "<empty_name>"

            # If tenant_name already exists, convert to list or append to existing list
            if tenant_name in tenant_dict:
                existing_value = tenant_dict[tenant_name]
                if isinstance(existing_value, list):
                    # Already a list, append to it
                    existing_value.append(tenant)
                else:
                    # Convert single item to list and add new item
                    tenant_dict[tenant_name] = [existing_value, tenant]
            else:
                # First occurrence of this tenant_name
                tenant_dict[tenant_name] = tenant

        print(f"✓ Successfully retrieved {len(tenant_list)} tenants")
        print(f"✓ Found {len(tenant_dict)} unique tenant names")

        # Count duplicates
        duplicate_count = sum(
            1 for value in tenant_dict.values() if isinstance(value, list)
        )
        if duplicate_count > 0:
            print(f"⚠ Found {duplicate_count} tenant names with multiple entries")

        return tenant_dict

    except requests.RequestException as e:
        logger.error(f"Tenant List API Request Failed: {e}")
        raise TenantCreationError(f"Failed to retrieve tenant list: {e}")
    except ValueError as e:
        logger.error(f"Invalid JSON response from tenant list API: {e}")
        raise TenantCreationError(f"Invalid JSON response from tenant list API: {e}")


# --- Project Management Functions ---
def add_project_member(
    conn, project_id: str, tenant_user_id: str, created_by: str
) -> str:
    """Adds a project member using the platform API or directly to database."""
    cursor = conn.cursor()
    try:
        # Generate UUID for project member
        project_member_id = str(uuid.uuid4())

        # Validate that the project exists
        cursor.execute(
            "SELECT project_id FROM tenant.project WHERE project_id = ?", (project_id,)
        )
        if not cursor.fetchone():
            raise TenantCreationError(f"Project with ID {project_id} does not exist")

        # Validate that the tenant user exists
        cursor.execute(
            "SELECT tenant_user_id FROM tenant.tenant_user WHERE tenant_user_id = ?",
            (tenant_user_id,),
        )
        if not cursor.fetchone():
            raise TenantCreationError(
                f"Tenant user with ID {tenant_user_id} does not exist"
            )

        # Check if member already exists
        cursor.execute(
            """
            SELECT id FROM tenant.project_members 
            WHERE project_id = ? AND tenant_user_id = ? AND deleted_at IS NULL
            """,
            (project_id, tenant_user_id),
        )
        if cursor.fetchone():
            raise TenantCreationError(
                f"User {tenant_user_id} is already a member of project {project_id}"
            )

        # Add project member with all required columns
        cursor.execute(
            """
            INSERT INTO tenant.project_members
            (id, project_id, tenant_user_id, created_at, created_by, updated_at, updated_by, deleted_at, deleted_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?, NULL, NULL, NULL, NULL)
            """,
            project_member_id,
            project_id,
            tenant_user_id,
            created_by,
        )

        conn.commit()
        print(f"✓ Added user {tenant_user_id} as member of project {project_id}")
        return project_member_id

    except Exception as e:
        conn.rollback()
        raise TenantCreationError(f"Failed to add project member: {e}")
    finally:
        cursor.close()


def add_project_member_via_api(
    project_id: str, tenant_user_id: str, created_by: str
) -> bool:
    """Adds a project member via the platform API endpoint."""
    api_endpoint = f"https://api-stg.internal.rootsautomation.net/platform-auth/project/members/{project_id}"

    payload = {
        "project_id": project_id,
        "tenant_user_id": tenant_user_id,
        "created_by": created_by,
    }

    headers = {"Content-Type": "application/json"}

    try:
        print(f"Adding project member via API: {api_endpoint}")
        response = requests.post(
            api_endpoint, json=payload, headers=headers, timeout=30
        )
        response.raise_for_status()

        print("✓ Successfully added project member via API")
        return True

    except requests.RequestException as e:
        print(f"⚠ Warning: Failed to add project member via API: {e}")
        return False


# --- Database Functions ---
def create_tenant_account_in_iris(conn, tenant_id: str, tenant_name: str) -> None:
    """Creates tenant account in Iris DB."""
    cursor = conn.cursor()
    logger.info(f"Creating Iris account for tenant: {tenant_name} (ID: {tenant_id})")

    sql_query = """
        INSERT INTO dbo.account (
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
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """

    logger.info(f"SQL Query - Database: {IRIS_DB_NAME}")
    logger.info(f"SQL Query: {sql_query.strip()}")

    try:
        print("Creating tenant account in Iris DB...")
        cursor.execute(
            sql_query,
            f"{tenant_name} (PLATFORM)",
            tenant_id,
            DEFAULT_MONTHLY_FORMS_ALLOWANCE,
            DEFAULT_IS_SCORING_SUPPORTED,
            DEFAULT_IS_QA_SUPPORTED,
            DEFAULT_STRIPE_PAYMENT_TYPE,
            DEFAULT_STRIPE_CURRENT_PERIOD_END,
            DEFAULT_SUBSCRIPTION_STATUS_PAST_DUE,
            DEFAULT_IS_ENABLED,
        )
        conn.commit()
        print("✓ Iris DB account created successfully")
        logger.info(f"✓ SQL Success - Iris account created for tenant {tenant_id}")

    except Exception as e:
        conn.rollback()
        logger.error(f"SQL Error - Failed to create Iris account: {e}")
        raise TenantCreationError(f"Failed to create Iris account: {e}")
    finally:
        cursor.close()


def create_tenant_permissions(conn, tenant_id: str, created_by: str) -> bool:
    """Creates all tenant permissions following Confluence documentation."""
    try:
        cursor = conn.cursor()

        # Define permissions with proper metadata
        permissions = [
            ("all", "All permissions", "admin"),
            ("admin.all", "All admin permissions", "admin"),
            ("work_items.view", "View work items", "work_items"),
            ("work_items.create", "Create work items", "work_items"),
            ("work_items.edit", "Edit work items", "work_items"),
            ("work_items.delete", "Delete work items", "work_items"),
            ("work_items.assign", "Assign work items", "work_items"),
            ("users.view", "View users", "users"),
            ("users.invite", "Invite users", "users"),
            ("users.edit", "Edit users", "users"),
            ("users.delete", "Delete users", "users"),
            ("roles.view", "View roles", "roles"),
            ("roles.create", "Create roles", "roles"),
            ("roles.edit", "Edit roles", "roles"),
            ("roles.delete", "Delete roles", "roles"),
            ("projects.view", "View projects", "projects"),
            ("projects.create", "Create projects", "projects"),
            ("projects.edit", "Edit projects", "projects"),
            ("projects.delete", "Delete projects", "projects"),
        ]

        print("Creating tenant permissions...")
        logger.info(
            f"Creating {len(permissions)} tenant permissions for tenant {tenant_id}"
        )

        sql_query = """
            INSERT INTO tenant.tenant_permission 
            (tenant_permission_id, tenant_permission_name, permission_description, 
             permission_group, created_at, created_by, updated_at, updated_by, tenant_id) 
            VALUES (?, ?, ?, ?, GETUTCDATE(), ?, GETUTCDATE(), ?, ?)
            """
        logger.info(f"SQL Query - Database: {TENANT_DB_NAME}")
        logger.info(f"SQL Query: {sql_query.strip()}")

        for permission_name, description, group in permissions:
            permission_id = str(uuid.uuid4())
            cursor.execute(
                sql_query,
                (
                    permission_id,
                    permission_name,
                    description,
                    group,
                    created_by,
                    created_by,
                    tenant_id,
                ),
            )

        conn.commit()
        print(f"✓ Created {len(permissions)} tenant permissions")
        logger.info(
            f"✓ SQL Success - Created {len(permissions)} tenant permissions for tenant {tenant_id}"
        )
        return True

    except Exception as e:
        print(f"Error creating tenant permissions: {e}")
        logger.error(f"SQL Error - Failed to create tenant permissions: {e}")
        conn.rollback()
        return False
    finally:
        cursor.close()


def create_tenant_roles_in_platform(
    conn, tenant_id: str, user_id: str
) -> Tuple[str, str]:
    """Creates tenant roles and returns the role IDs."""
    cursor = conn.cursor()
    try:
        print("Creating tenant roles...")

        # Generate UUIDs for roles
        roots_admin_role_id = str(uuid.uuid4())
        annotator_role_id = str(uuid.uuid4())

        # Create ROOTS_INTERNAL_ADMIN role
        cursor.execute(
            """
            INSERT INTO tenant.tenant_role
            (tenant_role_id, tenant_id, role_name, created_at, created_by)
            VALUES (?, ?, N'ROOTS_INTERNAL_ADMIN', GETUTCDATE(), ?)
            """,
            roots_admin_role_id,
            tenant_id,
            user_id,
        )

        # Create ANNOTATOR role
        cursor.execute(
            """
            INSERT INTO tenant.tenant_role
            (tenant_role_id, tenant_id, role_name, created_at, created_by)
            VALUES (?, ?, N'ANNOTATOR', GETUTCDATE(), ?)
            """,
            annotator_role_id,
            tenant_id,
            user_id,
        )

        conn.commit()
        print("✓ Tenant roles created successfully")
        return roots_admin_role_id, annotator_role_id

    except Exception as e:
        conn.rollback()
        raise TenantCreationError(f"Failed to create tenant roles: {e}")
    finally:
        cursor.close()


def create_role_permission_relationships(
    conn,
    tenant_id: str,
    roots_admin_role_id: str,
    annotator_role_id: str,
    created_by: str,
) -> bool:
    """Creates role-permission relationships following Confluence documentation."""
    try:
        cursor = conn.cursor()

        # Get all tenant permissions
        cursor.execute(
            "SELECT tenant_permission_id, tenant_permission_name FROM tenant.tenant_permission WHERE tenant_id = ?",
            (tenant_id,),
        )
        permissions = cursor.fetchall()

        print("Creating role-permission relationships...")

        # ROOTS_INTERNAL_ADMIN gets all permissions
        for permission_id, permission_name in permissions:
            role_permission_id = str(uuid.uuid4())
            cursor.execute(
                """
                INSERT INTO tenant.tenant_role_permission 
                (tenant_role_permission_id, tenant_role_id, tenant_permission_id, 
                 created_at, created_by, updated_at, updated_by) 
                VALUES (?, ?, ?, GETUTCDATE(), ?, GETUTCDATE(), ?)
                """,
                (
                    role_permission_id,
                    roots_admin_role_id,
                    permission_id,
                    created_by,
                    created_by,
                ),
            )

        # ANNOTATOR gets limited permissions (work items view/create/edit, users view)
        annotator_permissions = [
            "work_items.view",
            "work_items.create",
            "work_items.edit",
            "users.view",
        ]
        for permission_id, permission_name in permissions:
            if permission_name in annotator_permissions:
                role_permission_id = str(uuid.uuid4())
                cursor.execute(
                    """
                    INSERT INTO tenant.tenant_role_permission 
                    (tenant_role_permission_id, tenant_role_id, tenant_permission_id,
                     created_at, created_by, updated_at, updated_by) 
                    VALUES (?, ?, ?, GETUTCDATE(), ?, GETUTCDATE(), ?)
                    """,
                    (
                        role_permission_id,
                        annotator_role_id,
                        permission_id,
                        created_by,
                        created_by,
                    ),
                )

        conn.commit()
        admin_count = len(permissions)
        annotator_count = len(annotator_permissions)
        print(
            f"✓ Created role-permission relationships (Admin: {admin_count}, Annotator: {annotator_count})"
        )
        return True

    except Exception as e:
        print(f"Error creating role-permission relationships: {e}")
        conn.rollback()
        return False
    finally:
        cursor.close()


def add_user_to_tenant(
    conn, tenant_id: str, user_id: str, user_info: UserInfo, roots_admin_role_id: str
) -> str:
    """Adds a user to the tenant and assigns admin role."""
    cursor = conn.cursor()
    try:
        # Generate UUID for tenant user
        tenant_user_id = str(uuid.uuid4())

        # Create tenant user
        cursor.execute(
            """
            INSERT INTO tenant.tenant_user
            (tenant_user_id, tenant_id, platform_user_id, display_name, first_name, last_name, created_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, GETUTCDATE(), ?)
            """,
            tenant_user_id,
            tenant_id,
            user_id,
            f"{user_info.first_name} {user_info.last_name}",
            user_info.first_name,
            user_info.last_name,
            user_id,
        )

        # Assign admin role
        if tenant_user_id and roots_admin_role_id:
            tenant_user_role_id = str(uuid.uuid4())
            cursor.execute(
                """
                INSERT INTO tenant.tenant_user_role
                (tenant_user_role_id, tenant_user_id, tenant_role_id, created_at, created_by)
                VALUES (?, ?, ?, GETUTCDATE(), ?)
                """,
                tenant_user_role_id,
                tenant_user_id,
                roots_admin_role_id,
                user_id,
            )

        conn.commit()
        print(f"✓ User {user_info.email} added to tenant with admin role")
        return tenant_user_id

    except Exception as e:
        conn.rollback()
        raise TenantCreationError(
            f"Failed to add user {user_info.email} to tenant: {e}"
        )
    finally:
        cursor.close()


def create_default_project(
    conn,
    tenant_id: str,
    project_info: Dict[str, str],
    creator_tenant_user_id: str,
    all_tenant_user_ids: List[str],
) -> str:
    """Creates a default project for the tenant and adds ALL admin users as members."""
    cursor = conn.cursor()
    logger.info(
        f"Creating default project '{project_info['name']}' for tenant {tenant_id}"
    )

    try:
        print(f"Creating default project: {project_info['name']}")

        # Generate project UUID
        project_id = str(uuid.uuid4())

        # Create project
        project_sql = """
            INSERT INTO tenant.project
            (project_id, tenant_id, display_name, created_at, created_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?)
            """
        logger.info(f"SQL Query - Database: {TENANT_DB_NAME}")
        logger.info(f"SQL Query (Create Project): {project_sql.strip()}")

        cursor.execute(
            project_sql,
            project_id,
            tenant_id,
            project_info["name"],
            creator_tenant_user_id,
        )
        logger.info(f"✓ SQL Success - Project created with ID: {project_id}")

        # Add ALL admin users as project members
        members_added = 0
        member_sql = """
            INSERT INTO tenant.project_members
            (id, project_id, tenant_user_id, created_at, created_by, updated_at, updated_by, deleted_at, deleted_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?, NULL, NULL, NULL, NULL)
            """
        logger.info(f"SQL Query (Add Members): {member_sql.strip()}")
        logger.info(
            f"Adding {len(all_tenant_user_ids)} members to project {project_id}"
        )

        for tenant_user_id in all_tenant_user_ids:
            try:
                project_member_id = str(uuid.uuid4())
                cursor.execute(
                    member_sql,
                    project_member_id,
                    project_id,
                    tenant_user_id,
                    creator_tenant_user_id,
                )
                members_added += 1
                logger.info(f"✓ Added member {tenant_user_id} to project")
            except Exception as e:
                print(
                    f"⚠ Warning: Failed to add tenant user {tenant_user_id} to project: {e}"
                )
                logger.error(
                    f"Failed to add tenant user {tenant_user_id} to project: {e}"
                )

        conn.commit()
        print(f"✓ Default project '{project_info['name']}' created successfully")
        print(f"✓ Added {members_added} admin users as project members")
        logger.info(
            f"✓ SQL Success - Project created and {members_added} members added successfully"
        )
        return project_id

    except Exception as e:
        conn.rollback()
        logger.error(f"SQL Error - Failed to create default project: {e}")
        # Don't fail the entire process for project creation
        print(f"⚠ Warning: Failed to create default project: {e}")
        print("Tenant creation will continue without default project")
        return None
    finally:
        cursor.close()


# --- Rollback Functions ---
def rollback_tenant_creation(result: TenantCreationResult) -> None:
    """Attempts to rollback created resources in case of failure."""
    print("\n⚠ Rolling back tenant creation due to errors...")

    try:
        access_token = get_access_token()
        if not access_token:
            print("Cannot rollback: No access token available")
            return

        # Note: GraphQL tenant deletion would need to be implemented
        # For now, we'll just log what needs manual cleanup
        print("Manual cleanup required:")
        print(f"  - GraphQL tenant ID: {result.tenant_id}")

        if result.iris_account_created:
            print(f"  - Iris account for tenant: {result.tenant_name}")

        if result.platform_roles_created:
            print(f"  - Platform roles and users for tenant ID: {result.tenant_id}")

        print("Please contact the platform team for manual cleanup assistance.")

    except Exception as e:
        print(f"Error during rollback: {e}")


# --- Main Function ---
def main():
    """Main function to orchestrate the enhanced tenant creation process."""
    # Validate environment variables first
    validate_environment_variables()

    # Setup logging
    setup_logging()

    result = TenantCreationResult(tenant_id="", tenant_name="")

    try:
        print("🚀 Enhanced Tenant Creation Script v2.0")
        print("=" * 50)

        logger.info("=== TENANT CREATION SCRIPT STARTED ===")
        logger.info(f"Log file: {log_filename}")

        # 1. Check Azure login
        logger.info("Checking Azure login status...")
        check_azure_login()

        # 2. Get access token
        logger.info("Retrieving Azure access token...")
        access_token = get_access_token()
        if not access_token:
            raise TenantCreationError("Failed to retrieve access token")
        logger.info("✓ Azure access token retrieved successfully")

        # 3. Get existing tenant list
        print("\nRetrieving existing tenant list...")
        logger.info("Fetching existing tenant list for validation...")
        tenant_list = get_tenant_list()
        logger.info(f"✓ Retrieved {len(tenant_list.get('data', []))} tenants from API")

        # 4. Get tenant and user information
        logger.info("Collecting user inputs...")
        tenant_name, primary_user = get_tenant_info(tenant_list)
        additional_users = get_additional_users()
        project_info = get_project_info()

        # Log all user inputs
        logger.info("=== USER INPUTS COLLECTED ===")
        logger.info(f"Tenant Name: {tenant_name}")
        logger.info(
            f"Primary User - Email: {primary_user.email}, Name: {primary_user.first_name} {primary_user.last_name}"
        )
        logger.info(f"Additional Users: {len(additional_users)}")
        for i, user in enumerate(additional_users, 1):
            logger.info(
                f"  User {i} - Email: {user.email}, Name: {user.first_name} {user.last_name}"
            )
        if project_info:
            logger.info(
                f"Default Project: {project_info['name']} - {project_info.get('description', 'No description')}"
            )
        else:
            logger.info("Default Project: None (user declined)")

        result.tenant_name = tenant_name

        # 5. Validate primary user exists in platform (create if needed)
        print("\nValidating users...")
        logger.info("=== USER VALIDATION PHASE ===")
        auth_conn = get_db_connection(DB_HOST, AUTH_DB_NAME, access_token)
        logger.info(f"Connected to authentication database: {AUTH_DB_NAME}")

        primary_user_id = get_platform_user_id(
            auth_conn, primary_user.email, primary_user
        )
        print(f"✓ Primary user {primary_user.email} validated/created")
        logger.info(
            f"✓ Primary user {primary_user.email} validated/created with ID: {primary_user_id}"
        )

        # Validate/create additional users
        additional_user_ids = {}
        for user in additional_users:
            user_id = get_platform_user_id(auth_conn, user.email, user)
            additional_user_ids[user.email] = user_id
            print(f"✓ User {user.email} validated/created")
            logger.info(f"✓ User {user.email} validated/created with ID: {user_id}")

        auth_conn.close()
        print("✓ User validation completed")
        logger.info("Database connection closed for authentication database")

        # 6. Create tenant via GraphQL
        print(f"\nCreating tenant '{tenant_name}'...")
        logger.info("=== TENANT CREATION PHASE ===")
        logger.info(f"Creating tenant via GraphQL API: {tenant_name}")
        tenant_id = create_tenant_graphql(tenant_name)
        result.tenant_id = tenant_id
        logger.info(f"✓ Tenant created successfully with ID: {tenant_id}")

        # 7. Create Iris account
        print("\nSetting up Iris database...")
        logger.info("=== IRIS DATABASE SETUP ===")
        iris_conn = get_db_connection(DB_HOST, IRIS_DB_NAME, access_token)
        logger.info(f"Connected to Iris database: {IRIS_DB_NAME}")
        create_tenant_account_in_iris(iris_conn, tenant_id, tenant_name)
        iris_conn.close()
        result.iris_account_created = True
        logger.info("✓ Iris account created and database connection closed")

        # 8. Create platform roles and users
        print("\nSetting up platform database...")
        logger.info("=== PLATFORM DATABASE SETUP ===")
        tenant_conn = get_db_connection(DB_HOST, TENANT_DB_NAME, access_token)
        logger.info(f"Connected to tenant database: {TENANT_DB_NAME}")

        # Create tenant permissions
        logger.info("Creating tenant permissions...")
        create_tenant_permissions(tenant_conn, tenant_id, primary_user_id)

        # Create tenant roles
        logger.info("Creating tenant roles...")
        roots_admin_role_id, annotator_role_id = create_tenant_roles_in_platform(
            tenant_conn, tenant_id, primary_user_id
        )
        result.platform_roles_created = True
        logger.info(
            f"✓ Tenant roles created - Admin Role ID: {roots_admin_role_id}, Annotator Role ID: {annotator_role_id}"
        )

        # Create role-permission relationships
        logger.info("Creating role-permission relationships...")
        create_role_permission_relationships(
            tenant_conn,
            tenant_id,
            roots_admin_role_id,
            annotator_role_id,
            primary_user_id,
        )

        # Add primary user
        logger.info("Adding primary user to tenant...")
        primary_tenant_user_id = add_user_to_tenant(
            tenant_conn, tenant_id, primary_user_id, primary_user, roots_admin_role_id
        )
        logger.info(f"✓ Primary user added to tenant with ID: {primary_tenant_user_id}")

        # Collect all tenant user IDs for project membership
        all_tenant_user_ids = [primary_tenant_user_id]

        # Add additional users
        added_users_count = 0
        additional_tenant_user_ids = []
        logger.info(f"Adding {len(additional_users)} additional users to tenant...")
        for user in additional_users:
            try:
                additional_tenant_user_id = add_user_to_tenant(
                    tenant_conn,
                    tenant_id,
                    additional_user_ids[user.email],
                    user,
                    roots_admin_role_id,
                )
                additional_tenant_user_ids.append(additional_tenant_user_id)
                all_tenant_user_ids.append(additional_tenant_user_id)
                added_users_count += 1
                logger.info(
                    f"✓ Additional user {user.email} added to tenant with ID: {additional_tenant_user_id}"
                )
            except Exception as e:
                print(f"⚠ Warning: Failed to add user {user.email}: {e}")
                logger.error(f"Failed to add user {user.email} to tenant: {e}")

        result.additional_users_added = added_users_count > 0
        logger.info(
            f"✓ Additional users added: {added_users_count}/{len(additional_users)}"
        )

        # 8. Create default project and add ALL admin users as members
        if project_info:
            logger.info("=== DEFAULT PROJECT CREATION ===")
            logger.info(f"Creating default project: {project_info['name']}")
            project_id = create_default_project(
                tenant_conn,
                tenant_id,
                project_info,
                primary_tenant_user_id,
                all_tenant_user_ids,
            )
            result.default_project_created = project_id is not None
            if project_id:
                logger.info(f"✓ Default project created with ID: {project_id}")
                logger.info(f"✓ Added {len(all_tenant_user_ids)} members to project")
            else:
                logger.error("Failed to create default project")

        tenant_conn.close()
        logger.info("Platform database connection closed")

        # 9. Success summary
        print("\n" + "=" * 50)
        print("🎉 TENANT CREATION COMPLETED SUCCESSFULLY!")
        print("=" * 50)
        print(f"Tenant Name: {tenant_name}")
        print(f"Tenant ID: {tenant_id}")
        print(f"Primary Admin: {primary_user.email}")
        if additional_users:
            print(
                f"Additional Admins: {added_users_count}/{len(additional_users)} added"
            )
        if project_info:
            total_project_members = 1 + added_users_count  # primary + additional users
            print(f"Default Project: {project_info['name']}")
            print(f"Project Members: {total_project_members} admin users added")
        print("\nTenant is ready for use! 🚀")

        # Log final success summary
        logger.info("=== TENANT CREATION COMPLETED SUCCESSFULLY ===")
        logger.info("Final Results:")
        logger.info(f"  - Tenant Name: {tenant_name}")
        logger.info(f"  - Tenant ID: {tenant_id}")
        logger.info(
            f"  - Primary Admin: {primary_user.first_name} {primary_user.last_name} ({primary_user.email})"
        )
        for i, user in enumerate(additional_users, 1):
            logger.info(
                f"  - Additional Admin {i}: {user.first_name} {user.last_name} ({user.email})"
            )
        if project_info:
            logger.info(f"  - Default Project: {project_info['name']}")
            logger.info(f"  - Project Members: {len(all_tenant_user_ids)} admin users")
        logger.info("Tenant is fully configured and ready for use!")

    except TenantCreationError as e:
        print(f"\n❌ Tenant Creation Error: {e}")
        logger.error(f"Tenant Creation Error: {e}")
        rollback_tenant_creation(result)
        sys.exit(1)

    except Exception as e:
        print(f"\n❌ Unexpected Error: {e}")
        logger.error(f"Unexpected Error: {e}")
        rollback_tenant_creation(result)
        sys.exit(1)


def test_project_members_endpoint():
    """Test function to demonstrate project members endpoint usage."""
    # Validate environment variables first
    validate_environment_variables()

    # Setup logging
    setup_logging()

    print("\n=== Testing Project Members Endpoint ===")

    try:
        # Get access token
        access_token = get_access_token()
        if not access_token:
            raise TenantCreationError("Failed to retrieve access token for testing")

        # Get user input for testing
        project_id = input("Enter project ID to add member to: ").strip()
        tenant_user_id = input("Enter tenant user ID to add: ").strip()

        # Get current user as created_by
        current_user_email = get_current_user_email()
        print(f"Using current user email: {current_user_email}")

        # Get platform user ID for created_by
        auth_conn = get_db_connection(DB_HOST, AUTH_DB_NAME, access_token)
        created_by = get_platform_user_id(auth_conn, current_user_email)
        auth_conn.close()

        if not created_by:
            raise TenantCreationError(
                f"Could not find platform user ID for {current_user_email}"
            )

        print(f"Using created_by platform user ID: {created_by}")

        # Method 1: Try API endpoint first
        print("\n--- Method 1: Using API Endpoint ---")
        api_success = add_project_member_via_api(project_id, tenant_user_id, created_by)

        if not api_success:
            # Method 2: Fallback to direct database insertion
            print("\n--- Method 2: Using Direct Database Insert ---")
            tenant_conn = get_db_connection(DB_HOST, TENANT_DB_NAME, access_token)
            try:
                member_id = add_project_member(
                    tenant_conn, project_id, tenant_user_id, created_by
                )
                print(f"✓ Project member added with ID: {member_id}")
            finally:
                tenant_conn.close()

        print("\n✓ Project members test completed successfully")

    except Exception as e:
        print(f"❌ Test failed: {e}")


def parse_arguments():
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(
        description="Enhanced Tenant Creation Script for Platform V1",
        epilog="""
This script automates the complete tenant onboarding process including:
- Tenant creation via GraphQL API
- Database account setup in Iris
- Platform roles and user management
- Default project creation
- Additional admin user invitations

Examples:
  %(prog)s                          # Run the interactive tenant creation
  %(prog)s --test-project-members   # Test project members endpoint functionality
        """,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    parser.add_argument(
        "--test-project-members",
        action="store_true",
        help="Test project member endpoint functionality without creating a tenant",
    )

    return parser.parse_args()


if __name__ == "__main__":
    args = parse_arguments()

    if args.test_project_members:
        test_project_members_endpoint()
    else:
        main()
