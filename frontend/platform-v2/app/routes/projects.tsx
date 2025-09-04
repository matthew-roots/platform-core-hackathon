import { useProjects } from "@/features/projects/hooks/useProjects";
import { ProjectsTable } from "@/features/projects/components/projects-table";

export default function ProjectsPage() {
  const { data: projects, isLoading, error } = useProjects();

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (error) {
    return <div>Error loading projects</div>;
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-primary">Projects</h1>
      <p className="text-secondary">
        Here are the projects you are a part of.
      </p>
      <div className="mt-8">
        <ProjectsTable projects={projects || []} />
      </div>
    </div>
  );
}
