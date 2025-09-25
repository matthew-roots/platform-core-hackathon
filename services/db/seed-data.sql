-- Create basic test data for integration tests

-- Create organization
INSERT INTO organization.organizations (id, name, created_at, updated_at, created_by, updated_by) 
VALUES ('11111111-1111-4111-8111-111111111111', 'Test Organization', NOW(), NOW(), '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create project
INSERT INTO organization.projects (id, organization_id, name, created_at, updated_at, created_by, updated_by)
VALUES ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Test Project', NOW(), NOW(), '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create flow
INSERT INTO workflow.flows (id, organization_id, project_id, name, description, version, status, specification, created_at, updated_at, created_by, updated_by)
VALUES ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'Test Flow', 'Test flow description', '1.0.0', 'active', '{"steps": []}', NOW(), NOW(), '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create flow execution
INSERT INTO workflow.flow_executions (id, organization_id, flow_id, status, input, output, error, temporal_workflow_id, temporal_run_id, started_at, completed_at, created_at, created_by, updated_at, updated_by)
VALUES ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444', 'completed', '{"test": true}', '{"result": "success"}', NULL, 'wf-test-123', 'run-test-123', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '1 hour', '22222222-2222-4222-8222-222222222222', NOW(), '22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create work items (using correct item table structure)
INSERT INTO item.items (id, organization_id, flow_execution_id, display_id, project_id, status, assigned_to, assigned_by, last_updated_by, created_at, updated_at)
VALUES 
('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555', 1, '33333333-3333-4333-8333-333333333333', 'COMPLETE', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', NOW() - INTERVAL '1 hour', NOW()),
('77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555', 2, '33333333-3333-4333-8333-333333333333', 'COMPLETE', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', NOW() - INTERVAL '1 hour', NOW())
ON CONFLICT (organization_id, id) DO UPDATE SET updated_at = NOW();

-- Create documents
INSERT INTO workflows.documents (id, item_id, organization_id, flow_execution_id, external_id, type, name, mime_type, size, storage_uri, status, page_count, language, created_at, updated_at, processed_at)
VALUES 
('88888888-8888-4888-8888-888888888888', '66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555', 'doc-invoice-001-1', 'pdf', 'invoice_001.pdf', 'application/pdf', '1024000', 'blob://test/invoice.pdf', 'completed', 2, 'en', NOW() - INTERVAL '1 hour', NOW(), NOW()),
('99999999-9999-4999-8999-999999999999', '66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555', 'doc-invoice-001-2', 'image', 'invoice_001_page2.jpg', 'image/jpeg', '512000', 'blob://test/invoice_page2.jpg', 'completed', 1, 'en', NOW() - INTERVAL '1 hour', NOW(), NOW()),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555', 'doc-order-001-1', 'pdf', 'order_001.pdf', 'application/pdf', '2048000', 'blob://test/order.pdf', 'completed', 3, 'en', NOW() - INTERVAL '1 hour', NOW(), NOW())
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create fields
INSERT INTO workflows.fields (id, document_id, item_id, organization_id, key, type, value, confidence, page_number, is_valid, created_at, updated_at, extracted_at, validated_at)
VALUES 
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '88888888-8888-4888-8888-888888888888', '66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', 'amount', 'number', '1000.50', 0.95, 1, true, NOW() - INTERVAL '1 hour', NOW(), NOW(), NOW()),
('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '88888888-8888-4888-8888-888888888888', '66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', 'vendor', 'string', 'Test Company', 0.98, 1, true, NOW() - INTERVAL '1 hour', NOW(), NOW(), NOW()),
('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '99999999-9999-4999-8999-999999999999', '66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', 'invoice_number', 'string', 'INV-12345', 0.99, 1, true, NOW() - INTERVAL '1 hour', NOW(), NOW(), NOW()),
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', 'amount', 'number', '500.25', 0.92, 2, true, NOW() - INTERVAL '1 hour', NOW(), NOW(), NOW()),
('ffffffff-ffff-4fff-8fff-ffffffffffff', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', 'vendor', 'string', 'Test Supplier', 0.97, 1, true, NOW() - INTERVAL '1 hour', NOW(), NOW(), NOW())
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Create permissions
INSERT INTO permissions.permissions (id, scope, action, created_at, created_by)
VALUES 
('perm1111-1111-4111-8111-111111111111', 'work-item', 'read', NOW(), '22222222-2222-4222-8222-222222222222'),
('perm2222-2222-4222-8222-222222222222', 'work-item', 'list', NOW(), '22222222-2222-4222-8222-222222222222')
ON CONFLICT (scope, action) DO UPDATE SET created_at = permissions.permissions.created_at;

-- Create API key (bcrypt hash of "test-api-key-123456789012345")
INSERT INTO identity.api_keys (id, organization_id, api_key_prefix, api_key_hash, project_ids, created_at, created_by)
VALUES ('apikey11-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'test-api', '$2y$12$LQv3c1yqBwlVHpPLuEyub.aJnQ1Tj6y5CyEAhkTJvQjrQz6t2sKDe', ARRAY['33333333-3333-4333-8333-333333333333'], NOW(), '22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO UPDATE SET updated_at = NOW();

-- Assign permissions to API key
INSERT INTO permissions.api_key_permissions (api_key_id, permission_id, organization_id, created_at, created_by)
VALUES 
('apikey11-1111-4111-8111-111111111111', 'perm1111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', NOW(), '22222222-2222-4222-8222-222222222222'),
('apikey11-1111-4111-8111-111111111111', 'perm2222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', NOW(), '22222222-2222-4222-8222-222222222222')
ON CONFLICT (api_key_id, permission_id) DO NOTHING;