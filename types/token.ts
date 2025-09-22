import type { Entity, organizationId } from "./base-models";
import type { Permission } from "./permission";
import type { Project } from "./project";
import type { Subject } from "./subject";

export interface Token {
  // TODO: this shouldn't be a union, but rather reflect environment and name of service issuing the token
  iss:
    | "https://platform.rootsautomation.com"
    | "https://development-platform.rootsautomation.net/"
    | "https://staging-platform.rootsautomation.net/";
  sub: `${Subject["type"]}:${Subject["id"]}`;
  aud: Entity["scope"];
  tid: organizationId;
  pids: Project["id"][];
  scp: Permission["key"][];
  iat: number;
  exp: number;
}
