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

export class TriggerController {
  @ApiPermission(triggerEntity, "list")
  static async listTriggerRules({ page = 1, workflowId, eventSource, enabled }: ListTriggerRulesDto) {
    const authData = getAuthDataOrThrow();

    log.info("List trigger rules request", {
      tenantId: authData.tenantId,
      page,
      workflowId,
      eventSource,
      enabled,
    });

    const { data, total } = await triggerService.findMany(authData.tenantId, {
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
    eventSource,
    eventType
  }: {
    eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
    eventType?: string;
  }) {
    const authData = getAuthDataOrThrow();

    log.info("Get trigger rules by event type request", {
      tenantId: authData.tenantId,
      eventSource,
      eventType,
    });

    const rules = await triggerService.findByEventType(
      authData.tenantId,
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

    log.info("Create trigger rule request", {
      tenantId: authData.tenantId,
      workflowId: data.workflowId,
      eventSource: data.eventSource,
    });

    const rule = await triggerService.create(authData.tenantId, data);
    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "read")
  static async getTriggerRule({ id }: { id: string }) {
    const authData = getAuthDataOrThrow();

    log.info("Get trigger rule request", {
      tenantId: authData.tenantId,
      ruleId: id,
    });

    const rule = await triggerService.findById(authData.tenantId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "update")
  static async updateTriggerRule({ id, ...data }: UpdateTriggerRuleDto & { id: string }) {
    const authData = getAuthDataOrThrow();

    log.info("Update trigger rule request", {
      tenantId: authData.tenantId,
      ruleId: id,
    });

    const rule = await triggerService.update(authData.tenantId, id, data);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }

  @ApiPermission(triggerEntity, "delete")
  static async deleteTriggerRule({ id }: { id: string }) {
    const authData = getAuthDataOrThrow();

    log.info("Delete trigger rule request", {
      tenantId: authData.tenantId,
      ruleId: id,
    });

    const rule = await triggerService.delete(authData.tenantId, id);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return noContentResponse();
  }

  @ApiPermission(triggerEntity, "update")
  static async toggleTriggerRuleStatus({
    id,
    enabled
  }: {
    id: string;
    enabled: boolean;
  }) {
    const authData = getAuthDataOrThrow();

    log.info("Toggle trigger rule status request", {
      tenantId: authData.tenantId,
      ruleId: id,
      enabled,
    });

    const rule = await triggerService.toggleStatus(authData.tenantId, id, enabled);

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return singleResponse<TriggerRuleResponseDto>({ data: rule });
  }
}