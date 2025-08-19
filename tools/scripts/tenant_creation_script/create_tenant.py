
import os
import subprocess
import requests
import pyodbc
import struct

# --- Configuration ---
GRAPHQL_ENDPOINT = "https://api-prd.internal.rootsautomation.net/decision-tree"
GRAPHQL_API_KEY = ""

DB_HOST = "e2pplfrmazsql-server.database.windows.net"
IRIS_DB_NAME = "pcapa-engine-db"
AUTH_DB_NAME = "pfrnd-auth-db"
TENANT_DB_NAME = "plfrm-tenant-db"

# --- Azure AD ---
AZURE_AD_RESOURCE = "https://database.windows.net/"

def check_azure_login():
    """Checks if the user is logged into Azure CLI."""
    try:
        subprocess.run(["az", "account", "show"], check=True, capture_output=True)
        print("Azure login successful.")
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("You are not logged into Azure. Please run 'az login'.")
        subprocess.run(["az", "login"], check=True)

def get_first_name():
    """Prompts the user for the first name."""
    return input("Enter your first name: ")

def get_last_name():
    """Prompts the user for the last name."""
    return input("Enter your last name: ")

def get_tenant_name():
    """Prompts the user for the tenant name."""
    return input("Enter the tenant name: ")

def get_access_token():
    """Retrieves an access token for Azure SQL Database using Managed Identity."""
    try:
        process = subprocess.run(
            ["az", "account", "get-access-token", "--resource", AZURE_AD_RESOURCE, "--query", "accessToken", "-o", "tsv"],
            check=True,
            capture_output=True,
            text=True
        )
        return process.stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        print(f"Error getting access token: {e}")
        return None

def get_platform_user_id(conn):
    """Retrieves the platform user ID by matching user email from Azure account to the database."""
    try:
        process = subprocess.run(
            ["az", "account", "show", "--query", "user.name", "-o", "tsv"],
            check=True,
            capture_output=True,
            text=True
        )
        user_email = process.stdout.strip()
        print(f"User email retrieved: {user_email}")

        cursor = conn.cursor()
        cursor.execute(
            """
                SELECT id
                FROM [pfrnd-auth-db].[platform-auth].[user]
                WHERE email = ?
            """,
            (user_email,)
        )
        user_id = cursor.fetchone()
        return user_id[0] if user_id else None
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        print(f"Error getting platform user ID: {e}")
        return None

def create_tenant_graphql(tenant_name):
    """Creates a tenant using a GraphQL request and returns the tenant ID."""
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
        "Ocp-Apim-Subscription-Key": f"{GRAPHQL_API_KEY}",
        "Content-Type": "application/json"
    }
    response = requests.post(
        GRAPHQL_ENDPOINT,
        json={"query": query, "variables": variables},
        headers=headers
    )
    response.raise_for_status()
    return response.json()["data"]["createCustomer"]["id"]

def get_db_connection(server, db_name, access_token):
    """Establishes a connection to the Azure SQL Database."""
    if not access_token:
        raise ValueError("Access token is not available.")

    conn_str = f"DRIVER={{ODBC Driver 17 for SQL Server}};SERVER={server};DATABASE={db_name}"
    
    # For Windows authentication, you might need to pack the token differently
    # This is a common approach for pyodbc on non-Windows platforms
    token_bytes = access_token.encode("UTF-16-LE")
    token_struct = struct.pack(f"<I{len(token_bytes)}s", len(token_bytes), token_bytes)

    print(f"Connecting to {db_name} on {server} with access token...")
    print(f"Connection string: {conn_str}")
    print(f"Token length: {len(token_bytes)} bytes")

    conn = pyodbc.connect(conn_str, attrs_before={1256: token_struct})
    print("Database connection established.")
    return conn

def create_tenant_account_in_iris(conn, tenant_id, tenant_name):
    """Creates tenant account in Iris DB."""
    cursor = conn.cursor()
    try:
        # --- Query 1: Insert into Tenants table ---
        print("Create tenant account in Iris DB...")
        cursor.execute(
            """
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
                VALUES (
                    ?,
                    ?,
                    10, 1, 1, 0, 0, 0, 1
                );
            """,
            f"{tenant_name} (PLATFORM)",
            tenant_id
        )

        conn.commit()
        print("Iris DB queries successful.")
    except Exception as e:
        conn.rollback()
        print(f"Error in Iris DB queries: {e}")
    finally:
        cursor.close()

def create_tenant_roles_in_platform(conn, tenant_id, user_id, user_first_name, user_last_name):
    """Runs the necessary queries in the Tenant DB."""
    cursor = conn.cursor()
    try:
        print("Create ROOTS_INTERNAL_ADMIN role in the Tenant DB...")
        cursor.execute(
            """
                INSERT INTO [plfrm-tenant-db].tenant.tenant_role
                (tenant_id, role_name, created_at, created_by)
                OUTPUT INSERTED.tenant_role_id
                VALUES (
                    ?,
                    N'ROOTS_INTERNAL_ADMIN',
                    getDate(),
                    ?
                );
            """,
            tenant_id,
            user_id
        )
        result = cursor.fetchone()
        roots_internal_admin_role_id = result[0] if result else None
        print(f"ROOTS_INTERNAL_ADMIN role ID: {roots_internal_admin_role_id}")

        print("Create ANNOTATOR role in tenant DB...")
        cursor.execute(
            """
                INSERT INTO [plfrm-tenant-db].tenant.tenant_role
                (tenant_id, role_name, created_at, created_by)
                OUTPUT INSERTED.tenant_role_id
                VALUES (
                    ?,
                    N'ANNOTATOR',
                    getDate(),
                    ?
                );
            """,
            tenant_id,
            user_id
        )
        result = cursor.fetchone()
        annotator_role_id = result[0] if result else None
        print(f"ANNOTATOR role ID: {annotator_role_id}")

        print("Associate me with the new tenant...")
        cursor.execute(
            """
                INSERT INTO [plfrm-tenant-db].tenant.tenant_user
                (tenant_id, platform_user_id, display_name, first_name, 
                last_name, created_at)
                OUTPUT INSERTED.tenant_user_id
                VALUES (
                    ?,
                    ?,
                    ?,
                    ?,
                    ?,
                    getDate()
                );
            """,
            tenant_id,
            user_id,
            f"{user_first_name} {user_last_name}",
            user_first_name,
            user_last_name
        )
        result = cursor.fetchone()
        tenant_user_id = result[0] if result else None
        print(f"Your tenant user ID: {tenant_user_id}")

        # --- Query 3: Insert into another table using the value from the previous query ---
        if tenant_user_id and roots_internal_admin_role_id:
            print("Associate me with ROOTS_INTERNAL_ADMIN role...")
            cursor.execute(
                """
                    INSERT INTO [plfrm-tenant-db].tenant.tenant_user_role
                    (tenant_user_id, tenant_role_id, created_at)
                    VALUES (
                        ?,
                        ?,
                        getDate()
                    )
                """,
                tenant_user_id,
                roots_internal_admin_role_id
            )

        conn.commit()
        print("Tenant DB queries successful.")
    except Exception as e:
        conn.rollback()
        print(f"Error in Tenant DB queries: {e}")
    finally:
        cursor.close()

def main():
    """Main function to orchestrate the tenant creation process."""
    try:
        # 1. Check Azure login
        check_azure_login()

        # 2. Get access token for databases
        access_token = get_access_token()
        if not access_token:
            raise ValueError("Failed to retrieve access token.")

        # 3. Get platform user ID
        conn = get_db_connection(DB_HOST, AUTH_DB_NAME, access_token)
        user_id = get_platform_user_id(conn)
        conn.close()

        if not user_id:
            raise ValueError("Failed to retrieve platform user ID.")
        print(f"Platform user ID: {user_id}")

        # 4. Get tenant name
        user_first_name = get_first_name()
        user_last_name = get_last_name()
        tenant_name = get_tenant_name()

        # 5. Create tenant via GraphQL
        print("Creating tenant via GraphQL...")
        tenant_id = create_tenant_graphql(tenant_name)
        print(f"Tenant created with ID: {tenant_id}")


        # 6. Connect to Iris DB and run queries
        print("Connecting to Iris DB...")
        conn1 = get_db_connection(DB_HOST, IRIS_DB_NAME, access_token)
        create_tenant_account_in_iris(conn1, tenant_id, tenant_name)
        conn1.close()

        # 7. Connect to Tenant DB and run queries
        print("Connecting to Tenant DB...")
        conn2 = get_db_connection(DB_HOST, TENANT_DB_NAME, access_token)
        create_tenant_roles_in_platform(conn2, tenant_id, user_id, user_first_name, user_last_name)
        conn2.close()

        print("Tenant creation process completed successfully!")

    except Exception as e:
        print(f"An error occurred: {e}")

if __name__ == "__main__":
    main()
