import { triggerEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import { triggerService } from "./trigger.service";
import { CreateTriggerRuleDto } from "./dto/create-trigger-rule.dto";
import { ListTriggerRulesDto } from "./dto/list-trigger-rules.dto";
import { UpdateTriggerRuleDto } from "./dto/update-trigger-rule.dto";
import { TriggerRuleResponseDto } from "./dto/trigger-rule-response.dto";
import { GetByEventTypeDto } from "./dto/get-by-event-type.dto";

export class TriggerController {
  @ApiPermission(triggerEntity, "list")
  static async listTriggerRules({ tenantId, page = 1, workflowId, eventSource, enabled }: ListTriggerRulesDto) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = tenantId || authData.tenantId;

    log.info("List trigger rules request", {
      tenantId: effectiveTenantId,
      providedTenantId: tenantId,
      authTenantId: authData.tenantId,
      page,
      workflowId,
      eventSource,
      enabled,
    });

    const { data, total } = await triggerService.findMany(effectiveTenantId, {
      page,
      workflowId,
      eventSource,
      enabled,
    });

    log.info("List trigger rules response", {
      dataCount: data.length,
      total,
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<TriggerRuleResponseDto>(response);
  }

  @ApiPermission(triggerEntity, "list")
  static async getTriggerRulesByEventType({
    tenantId,
    eventSource,
    eventType
  }: GetByEventTypeDto) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = tenantId || authData.tenantId;

    log.info("Get trigger rules by event type request", {
      tenantId: effectiveTenantId,
      providedTenantId: tenantId,
      authTenantId: authData.tenantId,
      eventSource,
      eventType,
    });

    const rules = await triggerService.findByEventType(
      effectiveTenantId,
      eventSource,
      eventType
    );

    log.info("Get trigger rules by event type response", {
      rulesCount: rules.length,
    });

    return singleResponse<TriggerRuleResponseDto[]>({ data: rules });
  }

  @ApiPermission(triggerEntity, "create")
  static async createTriggerRule(data: CreateTriggerRuleDto) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = data.tenantId || authData.tenantId;

    log.info("Create trigger rule request", {
      tenantId: effectiveTenantId,
      providedTenantId: data.tenantId,
      authTenantId: authData.tenantId,
      workflowId: data.workflowId,
      eventSource: data.eventSource,
    });

    const rule = await triggerService.create(effectiveTenantId, data);
    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "read")
  static async getTriggerRule({ tenantId, id }: { tenantId?: string; id: string }) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = tenantId || authData.tenantId;

    log.info("Get trigger rule request", {
      tenantId: effectiveTenantId,
      providedTenantId: tenantId,
      authTenantId: authData.tenantId,
      ruleId: id,
    });

    const rule = await triggerService.findById(effectiveTenantId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "update")
  static async updateTriggerRule({ id, ...data }: UpdateTriggerRuleDto & { id: string }) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = data.tenantId || authData.tenantId;

    log.info("Update trigger rule request", {
      tenantId: effectiveTenantId,
      providedTenantId: data.tenantId,
      authTenantId: authData.tenantId,
      ruleId: id,
    });

    const { tenantId: _, ...updateData } = data;
    const rule = await triggerService.update(effectiveTenantId, id, updateData);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "delete")
  static async deleteTriggerRule({ tenantId, id }: { tenantId?: string; id: string }) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = tenantId || authData.tenantId;

    log.info("Delete trigger rule request", {
      tenantId: effectiveTenantId,
      providedTenantId: tenantId,
      authTenantId: authData.tenantId,
      ruleId: id,
    });

    const rule = await triggerService.delete(effectiveTenantId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return noContentResponse();
  }

  @ApiPermission(triggerEntity, "update")
  static async toggleTriggerRuleStatus({
    tenantId,
    id,
    enabled
  }: {
    tenantId?: string;
    id: string;
    enabled: boolean;
  }) {
    const authData = getAuthDataOrThrow();
    const effectiveTenantId = tenantId || authData.tenantId;

    log.info("Toggle trigger rule status request", {
      tenantId: effectiveTenantId,
      providedTenantId: tenantId,
      authTenantId: authData.tenantId,
      ruleId: id,
      enabled,
    });

    const rule = await triggerService.toggleStatus(effectiveTenantId, id, enabled);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }
}