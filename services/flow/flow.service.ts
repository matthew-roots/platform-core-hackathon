import { prisma } from "@/db/connection";
import type { CreateFlowDto } from "./dto/create-flow.dto";
import type { FlowResponseDto } from "./dto/flow-response.dto";
import { APIError, ErrCode } from "encore.dev/api";

export const flowService = {
  async create(data: CreateFlowDto): Promise<FlowResponseDto> {
    const flow = await prisma.flow.create({
      data: {
        name: data.name,
        description: data.description,
        category: data.category,
        configuration: data.configuration,
        createdBy: "system",
      },
    });

    return {
      id: flow.id,
      name: flow.name,
      description: flow.description ?? undefined,
      category: flow.category ?? undefined,
      configuration: flow.configuration ?? undefined,
      isActive: flow.isActive,
      createdBy: flow.createdBy,
      createdAt: flow.createdAt,
    };
  },

  async getById(id: string): Promise<FlowResponseDto> {
    const flow = await prisma.flow.findUnique({
      where: { id },
    });

    if (!flow) {
      throw new APIError(ErrCode.NotFound, `Flow with id ${id} not found`);
    }

    return {
      id: flow.id,
      name: flow.name,
      description: flow.description ?? undefined,
      category: flow.category ?? undefined,
      configuration: flow.configuration ?? undefined,
      isActive: flow.isActive,
      createdBy: flow.createdBy,
      createdAt: flow.createdAt,
    };
  },
};
