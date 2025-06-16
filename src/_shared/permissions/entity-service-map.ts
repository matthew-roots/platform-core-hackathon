import { Action, Entity } from "../base-models";
import { AuthData } from "@/Identity/models";

export const entityServiceMap: Record<string | symbol, [Entity, Action]> = {};
