import { Action, Entity } from "../base-models";
import { AuthData } from "@/Auth/models";

export const entityServiceMap: Record<string | symbol, [Entity, Action]> = {};
