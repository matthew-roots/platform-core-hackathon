import { api } from "encore.dev/api";
import { TriggerController } from "./trigger.controller";
import { CreateTriggerRuleDto } from "./dto/create-trigger-rule.dto";
import { ListTriggerRulesDto } from "./dto/list-trigger-rules.dto";
import { UpdateTriggerRuleDto } from "./dto/update-trigger-rule.dto";
import { TriggerRuleResponseDto } from "./dto/trigger-rule-response.dto";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";

/**
 * List trigger rules
 */
export const listTriggerRules = api<
  ListTriggerRulesDto,
  PaginatedListResponse<TriggerRuleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/trigger-rules",
  },
  TriggerController.listTriggerRules,
);

/**
 * Get trigger rules by event type
 */
export const getTriggerRulesByEventType = api<
  { eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT"; eventType?: string },
  SingleResponse<TriggerRuleResponseDto[]>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/trigger-rules/by-event",
  },
  TriggerController.getTriggerRulesByEventType,
);

/**
 * Get trigger rule by ID
 */
export const getTriggerRule = api<
  { id: string },
  SingleResponse<TriggerRuleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/trigger-rules/:id",
  },
  TriggerController.getTriggerRule,
);

/**
 * Create a new trigger rule
 */
export const createTriggerRule = api<
  CreateTriggerRuleDto,
  SingleResponse<TriggerRuleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/trigger-rules",
  },
  TriggerController.createTriggerRule,
);

/**
 * Update trigger rule by ID
 */
export const updateTriggerRule = api<
  UpdateTriggerRuleDto & { id: string },
  SingleResponse<TriggerRuleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/trigger-rules/:id",
  },
  TriggerController.updateTriggerRule,
);

/**
 * Delete trigger rule by ID
 */
export const deleteTriggerRule = api<{ id: string }, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/trigger-rules/:id",
  },
  TriggerController.deleteTriggerRule,
);

/**
 * Toggle trigger rule status
 */
export const toggleTriggerRuleStatus = api<
  { id: string; enabled: boolean },
  SingleResponse<TriggerRuleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/trigger-rules/:id/toggle",
  },
  TriggerController.toggleTriggerRuleStatus,
);