import { permissionsSelect } from "@/permission/permission.constants";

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
