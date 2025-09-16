-- Move flow_executions from tenant schema to workflows schema
ALTER TABLE tenant.flow_executions SET SCHEMA workflows;

-- Move step_executions from tenant schema to workflows schema  
ALTER TABLE tenant.step_executions SET SCHEMA workflows;