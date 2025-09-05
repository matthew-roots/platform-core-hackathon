import { useQuery } from "@tanstack/react-query";
import { Project } from "../types";

// Mock data
const mockProjects: Project[] = [
  {
    id: "1",
    name: "Roots Automation",
    memberCount: 10,
    role: "Admin",
    createdAt: "2023-01-15",
  },
  {
    id: "2",
    name: "Microsoft",
    memberCount: 5,
    role: "Member",
    createdAt: "2023-02-20",
  },
  {
    id: "3",
    name: "Google",
    memberCount: 25,
    role: "Member",
    createdAt: "2023-03-10",
  },
];

// Mock fetch function
const fetchProjects = async (): Promise<Project[]> => {
  console.log("Fetching projects...");
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 500));
  return mockProjects;
};

export function useProjects() {
  return useQuery<Project[], Error>({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });
}
