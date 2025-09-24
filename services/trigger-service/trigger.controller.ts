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
  static async listTriggerRules({
    organizationId,
    page = 1,
    workflowId,
    eventSource,
    enabled,
  }: ListTriggerRulesDto) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId = organizationId || authData.organizationId;

    log.info("List trigger rules request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: organizationId,
      authOrganizationId: authData.organizationId,
      page,
      workflowId,
      eventSource,
      enabled,
    });

    const { data, total } = await triggerService.findMany(
      effectiveOrganizationId,
      {
        page,
        workflowId,
        eventSource,
        enabled,
      },
    );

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
    organizationId,
    eventSource,
    eventType,
  }: GetByEventTypeDto) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId = organizationId || authData.organizationId;

    log.info("Get trigger rules by event type request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: organizationId,
      authOrganizationId: authData.organizationId,
      eventSource,
      eventType,
    });

    const rules = await triggerService.findByEventType(
      effectiveOrganizationId,
      eventSource,
      eventType,
    );

    log.info("Get trigger rules by event type response", {
      rulesCount: rules.length,
    });

    return singleResponse<TriggerRuleResponseDto[]>({ data: rules });
  }

  @ApiPermission(triggerEntity, "create")
  static async createTriggerRule(data: CreateTriggerRuleDto) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId =
      data.organizationId || authData.organizationId;

    log.info("Create trigger rule request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: data.organizationId,
      authOrganizationId: authData.organizationId,
      workflowId: data.workflowId,
      eventSource: data.eventSource,
    });

    const rule = await triggerService.create(effectiveOrganizationId, data);
    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "read")
  static async getTriggerRule({
    organizationId,
    id,
  }: {
    organizationId?: string;
    id: string;
  }) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId = organizationId || authData.organizationId;

    log.info("Get trigger rule request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: organizationId,
      authOrganizationId: authData.organizationId,
      ruleId: id,
    });

    const rule = await triggerService.findById(effectiveOrganizationId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "update")
  static async updateTriggerRule({
    id,
    ...data
  }: UpdateTriggerRuleDto & { id: string }) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId =
      data.organizationId || authData.organizationId;

    log.info("Update trigger rule request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: data.organizationId,
      authOrganizationId: authData.organizationId,
      ruleId: id,
    });

    const { organizationId: _, ...updateData } = data;
    const rule = await triggerService.update(
      effectiveOrganizationId,
      id,
      updateData,
    );

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "delete")
  static async deleteTriggerRule({
    organizationId,
    id,
  }: {
    organizationId?: string;
    id: string;
  }) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId = organizationId || authData.organizationId;

    log.info("Delete trigger rule request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: organizationId,
      authOrganizationId: authData.organizationId,
      ruleId: id,
    });

    const rule = await triggerService.delete(effectiveOrganizationId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return noContentResponse();
  }

  @ApiPermission(triggerEntity, "update")
  static async toggleTriggerRuleStatus({
    organizationId,
    id,
    enabled,
  }: {
    organizationId?: string;
    id: string;
    enabled: boolean;
  }) {
    const authData = getAuthDataOrThrow();
    const effectiveOrganizationId = organizationId || authData.organizationId;

    log.info("Toggle trigger rule status request", {
      organizationId: effectiveOrganizationId,
      providedOrganizationId: organizationId,
      authOrganizationId: authData.organizationId,
      ruleId: id,
      enabled,
    });

    const rule = await triggerService.toggleStatus(
      effectiveOrganizationId,
      id,
      enabled,
    );

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }
}
