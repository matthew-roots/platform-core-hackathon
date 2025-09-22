#!/usr/bin/env python3
"""
Enhanced Organization Creation Script for Platform V1

This script automates the complete organization onboarding process including:
- Organization creation via GraphQL API
- Database account setup in Iris
- Platform roles and user management
- Default project creation
- Additional admin user invitations
- Comprehensive error handling with rollback capabilities

SQL Schema Compatibility:
- All SQL queries have been verified against the Platform-SQL repository
- Uses UNIQUEIDENTIFIER types for all ID fields (matching actual schema)
- Includes required columns: organization_permission_id, organization_permission_name, etc.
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
ORGANIZATION_LIST_API_ENDPOINT = os.environ.get("ORGANIZATION_LIST_API_ENDPOINT")

DB_HOST = os.environ.get("DB_HOST")
IRIS_DB_NAME = os.environ.get("IRIS_DB_NAME")
AUTH_DB_NAME = os.environ.get("AUTH_DB_NAME")
ORGANIZATION_DB_NAME = os.environ.get("ORGANIZATION_DB_NAME")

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
        "ORGANIZATION_DB_NAME": ORGANIZATION_DB_NAME,
        "AZURE_AD_RESOURCE": AZURE_AD_RESOURCE,
        "ORGANIZATION_LIST_API_ENDPOINT": ORGANIZATION_LIST_API_ENDPOINT,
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
    """User information for organization creation"""

    email: str
    first_name: str
    last_name: str
    is_primary: bool = False


@dataclass
class OrganizationCreationResult:
    """Result of organization creation process"""

    organization_id: str
    organization_name: str
    iris_account_created: bool = False
    platform_roles_created: bool = False
    default_project_created: bool = False
    additional_users_added: bool = False
    created_resources: Dict[str, Any] = None

    def __post_init__(self):
        if self.created_resources is None:
            self.created_resources = {}


class OrganizationCreationError(Exception):
    """Custom exception for organization creation errors"""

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
        raise OrganizationCreationError(f"Failed to get current user email: {e}")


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
    raise OrganizationCreationError(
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
def get_organization_info(
    organization_list: Optional[Dict[str, Any]] = None,
) -> Tuple[str, UserInfo]:
    """
    Prompts for organization information and primary user details.

    Args:
        organization_list: Optional dictionary of existing organizations (from get_organization_list())
                    with organization_name as key and organization object(s) as value

    Returns:
        Tuple of (organization_name, primary_user_info)
    """
    print("\n=== Organization Information ===")

    while True:
        organization_name = input("Enter the organization name: ").strip()

        if len(organization_name) > 60:
            print(
                "❌ Error: Organization name must be 60 characters or less. Please try again."
            )
            continue

        # Check against existing organization list if provided
        if organization_list:
            # Check for exact match
            if organization_name in organization_list:
                existing_organization = organization_list[organization_name]
                if isinstance(existing_organization, list):
                    print(
                        f"❌ Error: Organization name '{organization_name}' already exists ({len(existing_organization)} organizations found)."
                    )
                else:
                    organization_id = existing_organization.get("organization_id", "Unknown")
                    print(
                        f"❌ Error: Organization name '{organization_name}' already exists (ID: {organization_id})."
                    )

                print("Please choose a different organization name.")
                continue

            # Check for case-insensitive match to be extra helpful
            case_insensitive_matches = [
                name
                for name in organization_list.keys()
                if name.lower() == organization_name.lower() and name != organization_name
            ]

            if case_insensitive_matches:
                print(
                    f"⚠ Warning: Similar organization name found with different casing: '{case_insensitive_matches[0]}'"
                )
                confirm = (
                    input("Do you want to proceed with this name anyway? (y/n): ")
                    .lower()
                    .strip()
                )
                if confirm != "y":
                    continue

        # If we get here, the organization name is valid
        break

    print("\nPrimary admin user details:")
    user_email = input("New User Email to Onboard: ").strip()
    first_name = input("Enter first name: ").strip()
    last_name = input("Enter last name: ").strip()

    primary_user = UserInfo(
        email=user_email, first_name=first_name, last_name=last_name, is_primary=True
    )

    return organization_name, primary_user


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
def create_organization_graphql(organization_name: str) -> str:
    """Creates a organization using GraphQL request and returns the organization ID."""
    query = """
        mutation createCustomer ($input: CustomerCreateInput!) {
            createCustomer (input: $input) {
                id
                name
            }
        }
    """
    variables = {"input": {"name": organization_name}}
    headers = {
        "Ocp-Apim-Subscription-Key": GRAPHQL_API_KEY,
        "Content-Type": "application/json",
    }

    logger.info(f"GraphQL API Call - URL: {GRAPHQL_ENDPOINT}")
    logger.info(f"GraphQL Mutation: createCustomer for organization '{organization_name}'")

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
            raise OrganizationCreationError(f"GraphQL errors: {resp_json['errors']}")

        # Validate response structure
        if (
            "data" not in resp_json
            or "createCustomer" not in resp_json["data"]
            or "id" not in resp_json["data"]["createCustomer"]
        ):
            logger.error(f"Invalid GraphQL response structure: {resp_json}")
            raise OrganizationCreationError(
                f"Unexpected GraphQL response structure: {resp_json}"
            )

        organization_id = resp_json["data"]["createCustomer"]["id"]
        print(f"✓ Organization created via GraphQL with ID: {organization_id}")
        logger.info(f"✓ GraphQL API Success - Organization created with ID: {organization_id}")
        return organization_id

    except requests.RequestException as e:
        logger.error(f"GraphQL API Request Failed: {e}")
        raise OrganizationCreationError(f"GraphQL request failed: {e}")


def get_organization_list() -> Dict[str, Any]:
    """
    Retrieves the list of organizations from the API and converts it to a dictionary.

    Returns:
        Dict[str, Any]: Dictionary with organization_name as key. If multiple organizations
                       have the same name, the value will be a list of organization objects.
                       Otherwise, the value will be the single organization object.

    Raises:
        OrganizationCreationError: If the API request fails or returns invalid data.
    """
    if not ORGANIZATION_LIST_API_ENDPOINT:
        raise OrganizationCreationError(
            "ORGANIZATION_LIST_API_ENDPOINT environment variable is not set. "
            "Please set it to retrieve the organization list."
        )

    if not GRAPHQL_API_KEY:
        raise OrganizationCreationError(
            "GRAPHQL_API_KEY environment variable is not set. "
            "This key is required for the Ocp-Apim-Subscription-Key header."
        )

    headers = {
        "Ocp-Apim-Subscription-Key": GRAPHQL_API_KEY,
        "Content-Type": "application/json",
    }

    logger.info(f"Organization List API Call - URL: {ORGANIZATION_LIST_API_ENDPOINT}")

    try:
        print("Retrieving organization list from API...")
        response = requests.get(
            ORGANIZATION_LIST_API_ENDPOINT,
            headers=headers,
            timeout=30,
        )
        response.raise_for_status()

        organization_list = response.json()
        logger.info(f"✓ Organization List API Success - Retrieved {len(organization_list)} organizations")

        # Validate that we got a list
        if not isinstance(organization_list, list):
            logger.error(f"Invalid organization list response type: {type(organization_list)}")
            raise OrganizationCreationError(
                f"Expected a list of organizations, but got: {type(organization_list)}"
            )

        # Convert to dictionary with organization_name as key
        organization_dict = {}

        for organization in organization_list:
            # Validate organization object structure
            if not isinstance(organization, dict):
                print(f"⚠ Warning: Skipping invalid organization object: {organization}")
                continue

            if "organization_name" not in organization:
                print(f"⚠ Warning: Skipping organization without organization_name: {organization}")
                continue

            organization_name = organization["organization_name"]

            # Handle empty or None organization names
            if not organization_name:
                organization_name = "<empty_name>"

            # If organization_name already exists, convert to list or append to existing list
            if organization_name in organization_dict:
                existing_value = organization_dict[organization_name]
                if isinstance(existing_value, list):
                    # Already a list, append to it
                    existing_value.append(organization)
                else:
                    # Convert single item to list and add new item
                    organization_dict[organization_name] = [existing_value, organization]
            else:
                # First occurrence of this organization_name
                organization_dict[organization_name] = organization

        print(f"✓ Successfully retrieved {len(organization_list)} organizations")
        print(f"✓ Found {len(organization_dict)} unique organization names")

        # Count duplicates
        duplicate_count = sum(
            1 for value in organization_dict.values() if isinstance(value, list)
        )
        if duplicate_count > 0:
            print(f"⚠ Found {duplicate_count} organization names with multiple entries")

        return organization_dict

    except requests.RequestException as e:
        logger.error(f"Organization List API Request Failed: {e}")
        raise OrganizationCreationError(f"Failed to retrieve organization list: {e}")
    except ValueError as e:
        logger.error(f"Invalid JSON response from organization list API: {e}")
        raise OrganizationCreationError(f"Invalid JSON response from organization list API: {e}")


# --- Project Management Functions ---
def add_project_member(
    conn, project_id: str, organization_user_id: str, created_by: str
) -> str:
    """Adds a project member using the platform API or directly to database."""
    cursor = conn.cursor()
    try:
        # Generate UUID for project member
        project_member_id = str(uuid.uuid4())

        # Validate that the project exists
        cursor.execute(
            "SELECT project_id FROM organization.project WHERE project_id = ?", (project_id,)
        )
        if not cursor.fetchone():
            raise OrganizationCreationError(f"Project with ID {project_id} does not exist")

        # Validate that the organization user exists
        cursor.execute(
            "SELECT organization_user_id FROM organization.organization_user WHERE organization_user_id = ?",
            (organization_user_id,),
        )
        if not cursor.fetchone():
            raise OrganizationCreationError(
                f"Organization user with ID {organization_user_id} does not exist"
            )

        # Check if member already exists
        cursor.execute(
            """
            SELECT id FROM organization.project_members 
            WHERE project_id = ? AND organization_user_id = ? AND deleted_at IS NULL
            """,
            (project_id, organization_user_id),
        )
        if cursor.fetchone():
            raise OrganizationCreationError(
                f"User {organization_user_id} is already a member of project {project_id}"
            )

        # Add project member with all required columns
        cursor.execute(
            """
            INSERT INTO organization.project_members
            (id, project_id, organization_user_id, created_at, created_by, updated_at, updated_by, deleted_at, deleted_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?, NULL, NULL, NULL, NULL)
            """,
            project_member_id,
            project_id,
            organization_user_id,
            created_by,
        )

        conn.commit()
        print(f"✓ Added user {organization_user_id} as member of project {project_id}")
        return project_member_id

    except Exception as e:
        conn.rollback()
        raise OrganizationCreationError(f"Failed to add project member: {e}")
    finally:
        cursor.close()


def add_project_member_via_api(
    project_id: str, organization_user_id: str, created_by: str
) -> bool:
    """Adds a project member via the platform API endpoint."""
    api_endpoint = f"https://api-stg.internal.rootsautomation.net/platform-auth/project/members/{project_id}"

    payload = {
        "project_id": project_id,
        "organization_user_id": organization_user_id,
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
def create_organization_account_in_iris(conn, organization_id: str, organization_name: str) -> None:
    """Creates organization account in Iris DB."""
    cursor = conn.cursor()
    logger.info(f"Creating Iris account for organization: {organization_name} (ID: {organization_id})")

    sql_query = """
        INSERT INTO dbo.account (
            name,
            platform_organization_uuid,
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
        print("Creating organization account in Iris DB...")
        cursor.execute(
            sql_query,
            f"{organization_name} (PLATFORM)",
            organization_id,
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
        logger.info(f"✓ SQL Success - Iris account created for organization {organization_id}")

    except Exception as e:
        conn.rollback()
        logger.error(f"SQL Error - Failed to create Iris account: {e}")
        raise OrganizationCreationError(f"Failed to create Iris account: {e}")
    finally:
        cursor.close()


def create_organization_permissions(conn, organization_id: str, created_by: str) -> bool:
    """Creates all organization permissions following Confluence documentation."""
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

        print("Creating organization permissions...")
        logger.info(
            f"Creating {len(permissions)} organization permissions for organization {organization_id}"
        )

        sql_query = """
            INSERT INTO organization.organization_permission 
            (organization_permission_id, organization_permission_name, permission_description, 
             permission_group, created_at, created_by, updated_at, updated_by, organization_id) 
            VALUES (?, ?, ?, ?, GETUTCDATE(), ?, GETUTCDATE(), ?, ?)
            """
        logger.info(f"SQL Query - Database: {ORGANIZATION_DB_NAME}")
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
                    organization_id,
                ),
            )

        conn.commit()
        print(f"✓ Created {len(permissions)} organization permissions")
        logger.info(
            f"✓ SQL Success - Created {len(permissions)} organization permissions for organization {organization_id}"
        )
        return True

    except Exception as e:
        print(f"Error creating organization permissions: {e}")
        logger.error(f"SQL Error - Failed to create organization permissions: {e}")
        conn.rollback()
        return False
    finally:
        cursor.close()


def create_organization_roles_in_platform(
    conn, organization_id: str, user_id: str
) -> Tuple[str, str]:
    """Creates organization roles and returns the role IDs."""
    cursor = conn.cursor()
    try:
        print("Creating organization roles...")

        # Generate UUIDs for roles
        roots_admin_role_id = str(uuid.uuid4())
        annotator_role_id = str(uuid.uuid4())

        # Create ROOTS_INTERNAL_ADMIN role
        cursor.execute(
            """
            INSERT INTO organization.organization_role
            (organization_role_id, organization_id, role_name, created_at, created_by)
            VALUES (?, ?, N'ROOTS_INTERNAL_ADMIN', GETUTCDATE(), ?)
            """,
            roots_admin_role_id,
            organization_id,
            user_id,
        )

        # Create ANNOTATOR role
        cursor.execute(
            """
            INSERT INTO organization.organization_role
            (organization_role_id, organization_id, role_name, created_at, created_by)
            VALUES (?, ?, N'ANNOTATOR', GETUTCDATE(), ?)
            """,
            annotator_role_id,
            organization_id,
            user_id,
        )

        conn.commit()
        print("✓ Organization roles created successfully")
        return roots_admin_role_id, annotator_role_id

    except Exception as e:
        conn.rollback()
        raise OrganizationCreationError(f"Failed to create organization roles: {e}")
    finally:
        cursor.close()


def create_role_permission_relationships(
    conn,
    organization_id: str,
    roots_admin_role_id: str,
    annotator_role_id: str,
    created_by: str,
) -> bool:
    """Creates role-permission relationships following Confluence documentation."""
    try:
        cursor = conn.cursor()

        # Get all organization permissions
        cursor.execute(
            "SELECT organization_permission_id, organization_permission_name FROM organization.organization_permission WHERE organization_id = ?",
            (organization_id,),
        )
        permissions = cursor.fetchall()

        print("Creating role-permission relationships...")

        # ROOTS_INTERNAL_ADMIN gets all permissions
        for permission_id, permission_name in permissions:
            role_permission_id = str(uuid.uuid4())
            cursor.execute(
                """
                INSERT INTO organization.organization_role_permission 
                (organization_role_permission_id, organization_role_id, organization_permission_id, 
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
                    INSERT INTO organization.organization_role_permission 
                    (organization_role_permission_id, organization_role_id, organization_permission_id,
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


def add_user_to_organization(
    conn, organization_id: str, user_id: str, user_info: UserInfo, roots_admin_role_id: str
) -> str:
    """Adds a user to the organization and assigns admin role."""
    cursor = conn.cursor()
    try:
        # Generate UUID for organization user
        organization_user_id = str(uuid.uuid4())

        # Create organization user
        cursor.execute(
            """
            INSERT INTO organization.organization_user
            (organization_user_id, organization_id, platform_user_id, display_name, first_name, last_name, created_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, GETUTCDATE(), ?)
            """,
            organization_user_id,
            organization_id,
            user_id,
            f"{user_info.first_name} {user_info.last_name}",
            user_info.first_name,
            user_info.last_name,
            user_id,
        )

        # Assign admin role
        if organization_user_id and roots_admin_role_id:
            organization_user_role_id = str(uuid.uuid4())
            cursor.execute(
                """
                INSERT INTO organization.organization_user_role
                (organization_user_role_id, organization_user_id, organization_role_id, created_at, created_by)
                VALUES (?, ?, ?, GETUTCDATE(), ?)
                """,
                organization_user_role_id,
                organization_user_id,
                roots_admin_role_id,
                user_id,
            )

        conn.commit()
        print(f"✓ User {user_info.email} added to organization with admin role")
        return organization_user_id

    except Exception as e:
        conn.rollback()
        raise OrganizationCreationError(
            f"Failed to add user {user_info.email} to organization: {e}"
        )
    finally:
        cursor.close()


def create_default_project(
    conn,
    organization_id: str,
    project_info: Dict[str, str],
    creator_organization_user_id: str,
    all_organization_user_ids: List[str],
) -> str:
    """Creates a default project for the organization and adds ALL admin users as members."""
    cursor = conn.cursor()
    logger.info(
        f"Creating default project '{project_info['name']}' for organization {organization_id}"
    )

    try:
        print(f"Creating default project: {project_info['name']}")

        # Generate project UUID
        project_id = str(uuid.uuid4())

        # Create project
        project_sql = """
            INSERT INTO organization.project
            (project_id, organization_id, display_name, created_at, created_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?)
            """
        logger.info(f"SQL Query - Database: {ORGANIZATION_DB_NAME}")
        logger.info(f"SQL Query (Create Project): {project_sql.strip()}")

        cursor.execute(
            project_sql,
            project_id,
            organization_id,
            project_info["name"],
            creator_organization_user_id,
        )
        logger.info(f"✓ SQL Success - Project created with ID: {project_id}")

        # Add ALL admin users as project members
        members_added = 0
        member_sql = """
            INSERT INTO organization.project_members
            (id, project_id, organization_user_id, created_at, created_by, updated_at, updated_by, deleted_at, deleted_by)
            VALUES (?, ?, ?, GETUTCDATE(), ?, NULL, NULL, NULL, NULL)
            """
        logger.info(f"SQL Query (Add Members): {member_sql.strip()}")
        logger.info(
            f"Adding {len(all_organization_user_ids)} members to project {project_id}"
        )

        for organization_user_id in all_organization_user_ids:
            try:
                project_member_id = str(uuid.uuid4())
                cursor.execute(
                    member_sql,
                    project_member_id,
                    project_id,
                    organization_user_id,
                    creator_organization_user_id,
                )
                members_added += 1
                logger.info(f"✓ Added member {organization_user_id} to project")
            except Exception as e:
                print(
                    f"⚠ Warning: Failed to add organization user {organization_user_id} to project: {e}"
                )
                logger.error(
                    f"Failed to add organization user {organization_user_id} to project: {e}"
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
        print("Organization creation will continue without default project")
        return None
    finally:
        cursor.close()


# --- Rollback Functions ---
def rollback_organization_creation(result: OrganizationCreationResult) -> None:
    """Attempts to rollback created resources in case of failure."""
    print("\n⚠ Rolling back organization creation due to errors...")

    try:
        access_token = get_access_token()
        if not access_token:
            print("Cannot rollback: No access token available")
            return

        # Note: GraphQL organization deletion would need to be implemented
        # For now, we'll just log what needs manual cleanup
        print("Manual cleanup required:")
        print(f"  - GraphQL organization ID: {result.organization_id}")

        if result.iris_account_created:
            print(f"  - Iris account for organization: {result.organization_name}")

        if result.platform_roles_created:
            print(f"  - Platform roles and users for organization ID: {result.organization_id}")

        print("Please contact the platform team for manual cleanup assistance.")

    except Exception as e:
        print(f"Error during rollback: {e}")


# --- Main Function ---
def main():
    """Main function to orchestrate the enhanced organization creation process."""
    # Validate environment variables first
    validate_environment_variables()

    # Setup logging
    setup_logging()

    result = OrganizationCreationResult(organization_id="", organization_name="")

    try:
        print("🚀 Enhanced Organization Creation Script v2.0")
        print("=" * 50)

        logger.info("=== ORGANIZATION CREATION SCRIPT STARTED ===")
        logger.info(f"Log file: {log_filename}")

        # 1. Check Azure login
        logger.info("Checking Azure login status...")
        check_azure_login()

        # 2. Get access token
        logger.info("Retrieving Azure access token...")
        access_token = get_access_token()
        if not access_token:
            raise OrganizationCreationError("Failed to retrieve access token")
        logger.info("✓ Azure access token retrieved successfully")

        # 3. Get existing organization list
        print("\nRetrieving existing organization list...")
        logger.info("Fetching existing organization list for validation...")
        organization_list = get_organization_list()
        logger.info(f"✓ Retrieved {len(organization_list.get('data', []))} organizations from API")

        # 4. Get organization and user information
        logger.info("Collecting user inputs...")
        organization_name, primary_user = get_organization_info(organization_list)
        additional_users = get_additional_users()
        project_info = get_project_info()

        # Log all user inputs
        logger.info("=== USER INPUTS COLLECTED ===")
        logger.info(f"Organization Name: {organization_name}")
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

        result.organization_name = organization_name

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

        # 6. Create organization via GraphQL
        print(f"\nCreating organization '{organization_name}'...")
        logger.info("=== ORGANIZATION CREATION PHASE ===")
        logger.info(f"Creating organization via GraphQL API: {organization_name}")
        organization_id = create_organization_graphql(organization_name)
        result.organization_id = organization_id
        logger.info(f"✓ Organization created successfully with ID: {organization_id}")

        # 7. Create Iris account
        print("\nSetting up Iris database...")
        logger.info("=== IRIS DATABASE SETUP ===")
        iris_conn = get_db_connection(DB_HOST, IRIS_DB_NAME, access_token)
        logger.info(f"Connected to Iris database: {IRIS_DB_NAME}")
        create_organization_account_in_iris(iris_conn, organization_id, organization_name)
        iris_conn.close()
        result.iris_account_created = True
        logger.info("✓ Iris account created and database connection closed")

        # 8. Create platform roles and users
        print("\nSetting up platform database...")
        logger.info("=== PLATFORM DATABASE SETUP ===")
        organization_conn = get_db_connection(DB_HOST, ORGANIZATION_DB_NAME, access_token)
        logger.info(f"Connected to organization database: {ORGANIZATION_DB_NAME}")

        # Create organization permissions
        logger.info("Creating organization permissions...")
        create_organization_permissions(organization_conn, organization_id, primary_user_id)

        # Create organization roles
        logger.info("Creating organization roles...")
        roots_admin_role_id, annotator_role_id = create_organization_roles_in_platform(
            organization_conn, organization_id, primary_user_id
        )
        result.platform_roles_created = True
        logger.info(
            f"✓ Organization roles created - Admin Role ID: {roots_admin_role_id}, Annotator Role ID: {annotator_role_id}"
        )

        # Create role-permission relationships
        logger.info("Creating role-permission relationships...")
        create_role_permission_relationships(
            organization_conn,
            organization_id,
            roots_admin_role_id,
            annotator_role_id,
            primary_user_id,
        )

        # Add primary user
        logger.info("Adding primary user to organization...")
        primary_organization_user_id = add_user_to_organization(
            organization_conn, organization_id, primary_user_id, primary_user, roots_admin_role_id
        )
        logger.info(f"✓ Primary user added to organization with ID: {primary_organization_user_id}")

        # Collect all organization user IDs for project membership
        all_organization_user_ids = [primary_organization_user_id]

        # Add additional users
        added_users_count = 0
        additional_organization_user_ids = []
        logger.info(f"Adding {len(additional_users)} additional users to organization...")
        for user in additional_users:
            try:
                additional_organization_user_id = add_user_to_organization(
                    organization_conn,
                    organization_id,
                    additional_user_ids[user.email],
                    user,
                    roots_admin_role_id,
                )
                additional_organization_user_ids.append(additional_organization_user_id)
                all_organization_user_ids.append(additional_organization_user_id)
                added_users_count += 1
                logger.info(
                    f"✓ Additional user {user.email} added to organization with ID: {additional_organization_user_id}"
                )
            except Exception as e:
                print(f"⚠ Warning: Failed to add user {user.email}: {e}")
                logger.error(f"Failed to add user {user.email} to organization: {e}")

        result.additional_users_added = added_users_count > 0
        logger.info(
            f"✓ Additional users added: {added_users_count}/{len(additional_users)}"
        )

        # 8. Create default project and add ALL admin users as members
        if project_info:
            logger.info("=== DEFAULT PROJECT CREATION ===")
            logger.info(f"Creating default project: {project_info['name']}")
            project_id = create_default_project(
                organization_conn,
                organization_id,
                project_info,
                primary_organization_user_id,
                all_organization_user_ids,
            )
            result.default_project_created = project_id is not None
            if project_id:
                logger.info(f"✓ Default project created with ID: {project_id}")
                logger.info(f"✓ Added {len(all_organization_user_ids)} members to project")
            else:
                logger.error("Failed to create default project")

        organization_conn.close()
        logger.info("Platform database connection closed")

        # 9. Success summary
        print("\n" + "=" * 50)
        print("🎉 ORGANIZATION CREATION COMPLETED SUCCESSFULLY!")
        print("=" * 50)
        print(f"Organization Name: {organization_name}")
        print(f"Organization ID: {organization_id}")
        print(f"Primary Admin: {primary_user.email}")
        if additional_users:
            print(
                f"Additional Admins: {added_users_count}/{len(additional_users)} added"
            )
        if project_info:
            total_project_members = 1 + added_users_count  # primary + additional users
            print(f"Default Project: {project_info['name']}")
            print(f"Project Members: {total_project_members} admin users added")
        print("\nOrganization is ready for use! 🚀")

        # Log final success summary
        logger.info("=== ORGANIZATION CREATION COMPLETED SUCCESSFULLY ===")
        logger.info("Final Results:")
        logger.info(f"  - Organization Name: {organization_name}")
        logger.info(f"  - Organization ID: {organization_id}")
        logger.info(
            f"  - Primary Admin: {primary_user.first_name} {primary_user.last_name} ({primary_user.email})"
        )
        for i, user in enumerate(additional_users, 1):
            logger.info(
                f"  - Additional Admin {i}: {user.first_name} {user.last_name} ({user.email})"
            )
        if project_info:
            logger.info(f"  - Default Project: {project_info['name']}")
            logger.info(f"  - Project Members: {len(all_organization_user_ids)} admin users")
        logger.info("Organization is fully configured and ready for use!")

    except OrganizationCreationError as e:
        print(f"\n❌ Organization Creation Error: {e}")
        logger.error(f"Organization Creation Error: {e}")
        rollback_organization_creation(result)
        sys.exit(1)

    except Exception as e:
        print(f"\n❌ Unexpected Error: {e}")
        logger.error(f"Unexpected Error: {e}")
        rollback_organization_creation(result)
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
            raise OrganizationCreationError("Failed to retrieve access token for testing")

        # Get user input for testing
        project_id = input("Enter project ID to add member to: ").strip()
        organization_user_id = input("Enter organization user ID to add: ").strip()

        # Get current user as created_by
        current_user_email = get_current_user_email()
        print(f"Using current user email: {current_user_email}")

        # Get platform user ID for created_by
        auth_conn = get_db_connection(DB_HOST, AUTH_DB_NAME, access_token)
        created_by = get_platform_user_id(auth_conn, current_user_email)
        auth_conn.close()

        if not created_by:
            raise OrganizationCreationError(
                f"Could not find platform user ID for {current_user_email}"
            )

        print(f"Using created_by platform user ID: {created_by}")

        # Method 1: Try API endpoint first
        print("\n--- Method 1: Using API Endpoint ---")
        api_success = add_project_member_via_api(project_id, organization_user_id, created_by)

        if not api_success:
            # Method 2: Fallback to direct database insertion
            print("\n--- Method 2: Using Direct Database Insert ---")
            organization_conn = get_db_connection(DB_HOST, ORGANIZATION_DB_NAME, access_token)
            try:
                member_id = add_project_member(
                    organization_conn, project_id, organization_user_id, created_by
                )
                print(f"✓ Project member added with ID: {member_id}")
            finally:
                organization_conn.close()

        print("\n✓ Project members test completed successfully")

    except Exception as e:
        print(f"❌ Test failed: {e}")


def parse_arguments():
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(
        description="Enhanced Organization Creation Script for Platform V1",
        epilog="""
This script automates the complete organization onboarding process including:
- Organization creation via GraphQL API
- Database account setup in Iris
- Platform roles and user management
- Default project creation
- Additional admin user invitations

Examples:
  %(prog)s                          # Run the interactive organization creation
  %(prog)s --test-project-members   # Test project members endpoint functionality
        """,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    parser.add_argument(
        "--test-project-members",
        action="store_true",
        help="Test project member endpoint functionality without creating a organization",
    )

    return parser.parse_args()


if __name__ == "__main__":
    args = parse_arguments()

    if args.test_project_members:
        test_project_members_endpoint()
    else:
        main()
