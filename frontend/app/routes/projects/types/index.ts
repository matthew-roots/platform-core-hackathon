export interface Project {
  id: string;
  name: string;
  memberCount: number;
  role: "Admin" | "Member";
  createdAt: string;
}
