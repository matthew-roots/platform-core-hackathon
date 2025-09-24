# Integration Tests TODO

## Current State (PR #147)

- Basic integration test framework established
- DSL Structures for http_activities and email_workflows established
- Using a placeholder for endpoints (JSONPlaceholder → real endpoints)
- SecretsServiceHelper simplified for real environment variable fetching

## Post-Merge Improvements

### 1. Organization & Structure

- [ ] **Generic DSL Test Framework**: Create tests that work with any YAML in `tests/data/`
- [ ] **File Naming Convention**: Consider renaming files to indicate workflow association if needed

### 2. Real Service Integration

- [ ] **Email Workflows**: Replace JSONPlaceholder with real Microsoft Graph endpoints
  - Update `test_email_workflows.py` endpoint from `jsonplaceholder.typicode.com` to `login.microsoftonline.com`
  - Add real Microsoft Graph OAuth credentials to environment
- [ ] **Guidewire Integration**: Replace JSONPlaceholder with real Guidewire API endpoints
  - Update `test_http_activities.py` endpoint URL when Guidewire API details available
- [ ] **Additional Activities**: Add support for more DSL activities (upload, file processing, etc.)
