import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { prisma } from "@/db/connection";
import type { TriggerService } from "./trigger.interfaces";
import { CreateTriggerRuleDto } from "./dto/create-trigger-rule.dto";
import { ListTriggerRulesDto } from "./dto/list-trigger-rules.dto";
import { UpdateTriggerRuleDto } from "./dto/update-trigger-rule.dto";
import { TriggerRuleResponseDto } from "./dto/trigger-rule-response.dto";
import {
  TriggerRuleWhereInput,
  TriggerRuleOrderByWithRelationInput,
} from "@/db/client/models";
import { EventSource } from "@/db/client/enums";

const mapToResponseDto = (rule: any): TriggerRuleResponseDto => {
  return {
    id: rule.id,
    organizationId: rule.organizationId,
    workflowId: rule.workflowId,
    configurationId: rule.configurationId,
    eventSource: rule.eventSource,
    eventType: rule.eventType,
    enabled: rule.enabled,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
    matchers:
      rule.matchers?.map((matcher: any) => ({
        id: matcher.id,
        field: matcher.field,
        operator: matcher.operator,
        value: matcher.value,
        caseSensitive: matcher.caseSensitive,
      })) || [],
  };
};

export const triggerService: TriggerService<TriggerRuleResponseDto> = {
  findMany: async (
    organizationId,
    { page = 1, workflowId, eventSource, enabled }: ListTriggerRulesDto,
  ) => {
    const where: TriggerRuleWhereInput = {
      organizationId,
    };

    if (workflowId) {
      where.workflowId = workflowId;
    }

    if (eventSource) {
      where.eventSource = eventSource;
    }

    if (enabled !== undefined) {
      where.enabled = enabled;
    }

    log.info("TriggerRule findMany query", {
      where,
      organizationId,
      page,
    });

    const [data, total] = await Promise.all([
      prisma.triggerRule.findMany({
        where,
        include: {
          matchers: true,
        },
        orderBy: {
          createdAt: "desc",
        } satisfies TriggerRuleOrderByWithRelationInput,
        ...getOffset(page),
      }),
      prisma.triggerRule.count({
        where,
      }),
    ]);

    return {
      data: data.map(mapToResponseDto),
      total,
    };
  },

  findById: async (organizationId, id) => {
    const rule = await prisma.triggerRule.findFirst({
      where: {
        id,
        organizationId,
      },
      include: {
        matchers: true,
      },
    });

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    return mapToResponseDto(rule);
  },

  findByEventType: async (
    organizationId,
    eventSource: EventSource,
    eventType?,
  ) => {
    const rules = await prisma.triggerRule.findMany({
      where: {
        organizationId,
        eventSource,
        eventType: eventType || null,
        enabled: true,
      },
      include: {
        matchers: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    log.info("TriggerRule findByEventType", {
      organizationId,
      eventSource,
      eventType,
      rulesFound: rules.length,
    });

    return rules.map(mapToResponseDto);
  },

  create: async (organizationId, data: CreateTriggerRuleDto) => {
    const rule = await prisma.triggerRule.create({
      data: {
        organizationId,
        workflowId: data.workflowId,
        configurationId: data.configurationId,
        eventSource: data.eventSource,
        eventType: data.eventType,
        enabled: data.enabled ?? true,
        matchers: {
          create: data.matchers.map((matcher) => ({
            field: matcher.field,
            operator: matcher.operator,
            value: matcher.value,
            caseSensitive: matcher.caseSensitive ?? false,
          })),
        },
      },
      include: {
        matchers: true,
      },
    });

    log.info("TriggerRule created", {
      ruleId: rule.id,
      organizationId,
      workflowId: rule.workflowId,
    });

    return mapToResponseDto(rule);
  },

  update: async (organizationId, id, data: UpdateTriggerRuleDto) => {
    const existingRule = await prisma.triggerRule.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!existingRule) {
      throw APIError.notFound("Trigger rule not found");
    }

    const updateData: any = {};

    if (data.eventSource !== undefined) {
      updateData.eventSource = data.eventSource;
    }

    if (data.eventType !== undefined) {
      updateData.eventType = data.eventType;
    }

    if (data.enabled !== undefined) {
      updateData.enabled = data.enabled;
    }

    if (data.configurationId !== undefined) {
      updateData.configurationId = data.configurationId;
    }

    // Handle matchers update if provided
    if (data.matchers !== undefined) {
      // Delete existing matchers and create new ones
      await prisma.triggerRuleMatcher.deleteMany({
        where: {
          triggerRuleId: id,
        },
      });

      updateData.matchers = {
        create: data.matchers.map((matcher) => ({
          field: matcher.field!,
          operator: matcher.operator!,
          value: matcher.value!,
          caseSensitive: matcher.caseSensitive ?? false,
        })),
      };
    }

    const updatedRule = await prisma.triggerRule.update({
      where: {
        id,
      },
      data: updateData,
      include: {
        matchers: true,
      },
    });

    log.info("TriggerRule updated", {
      ruleId: id,
      organizationId,
    });

    return mapToResponseDto(updatedRule);
  },

  delete: async (organizationId, id) => {
    const rule = await prisma.triggerRule.findFirst({
      where: {
        id,
        organizationId,
      },
      include: {
        matchers: true,
      },
    });

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    await prisma.triggerRule.delete({
      where: {
        id,
      },
    });

    log.info("TriggerRule deleted", {
      ruleId: id,
      organizationId,
    });

    return mapToResponseDto(rule);
  },

  toggleStatus: async (organizationId, id, enabled) => {
    const rule = await prisma.triggerRule.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!rule) {
      throw APIError.notFound("Trigger rule not found");
    }

    const updatedRule = await prisma.triggerRule.update({
      where: {
        id,
      },
      data: {
        enabled,
      },
      include: {
        matchers: true,
      },
    });

    log.info("TriggerRule status toggled", {
      ruleId: id,
      organizationId,
      enabled,
    });

    return mapToResponseDto(updatedRule);
  },
};
