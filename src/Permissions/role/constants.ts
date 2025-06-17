import { permissionsSelect } from "@/Permissions/permission/constants";

// 🙉 See no evil
export const rolesSelect = {
  select: {
    role: {
      select: {
        id: true,
        name: true,
        permissions: permissionsSelect,
      },
    },
  },
};
