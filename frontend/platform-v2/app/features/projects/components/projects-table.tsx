"use client";
import { Table } from "@/components/application/table/table";
import { Project } from "../types";

interface ProjectsTableProps {
  projects: Project[];
}

export function ProjectsTable({ projects }: ProjectsTableProps) {
  return (
    <div className="space-y-4">
      <Table aria-label="Projects">
        <Table.Header>
          <Table.Head>Project Name</Table.Head>
          <Table.Head>Members</Table.Head>
          <Table.Head>Your Role</Table.Head>
          <Table.Head>Created At</Table.Head>
        </Table.Header>
        <Table.Body items={projects}>
          {(item) => (
            <Table.Row id={item.id}>
              <Table.Cell>{item.name}</Table.Cell>
              <Table.Cell>{item.memberCount}</Table.Cell>
              <Table.Cell>{item.role}</Table.Cell>
              <Table.Cell>{item.createdAt}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table>
    </div>
  );
}
