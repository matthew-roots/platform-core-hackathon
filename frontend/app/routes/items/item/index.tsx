import { Breadcrumbs } from "@/components/application/breadcrumbs/breadcrumbs";
import { Tabs } from "@/components/application/tabs/tabs";
import { useState } from "react";
import type { Key } from "react-aria-components";
import ItemReview from "../review";
import { ItemInsights } from "../insights/ItemInsights";
import { List, File06, ClockRewind, MagicWand02 } from "@untitledui/icons";
import { getItemByIdQuery } from "../../../queries/items";
import { queryClient } from "@frontend/app-shell";
import { useLoaderData } from "react-router";

export async function loader({ params }: { params: { itemId: string } }) {
  const projectId = import.meta.env.VITE_DEFAULT_PROJECT_ID;

  try {
    await queryClient.ensureQueryData(
      getItemByIdQuery({
        id: params.itemId!,
        projectId: projectId,
      }),
    );

    return {
      itemId: params.itemId!,
      projectId: projectId,
    };
  } catch (error) {
    throw new Response("Item not found", { status: 404 });
  }
}

const tabs = [
  {
    id: "insights",
    label: (
      <span className="flex items-center">
        Insights <List size={16} color="#A4A7AE" className="ml-1" />
      </span>
    ),
  },
  {
    id: "review",
    label: (
      <span className="flex items-center">
        Review <File06 size={16} color="#A4A7AE" className="ml-1" />
      </span>
    ),
  },
  {
    id: "revision-history",
    label: (
      <span className="flex items-center">
        Revision History{" "}
        <ClockRewind size={16} color="#A4A7AE" className="ml-1" />
      </span>
    ),
  },
  {
    id: "progress",
    label: (
      <span className="flex items-center">
        Progress <MagicWand02 size={16} color="#A4A7AE" className="ml-1" />
      </span>
    ),
  },
];

function WorkItem() {
  const [activeTab, setActiveTab] = useState<Key>("insights");
  const { itemId, projectId } = useLoaderData<typeof loader>();

  return (
    <div className="px-6 py-4 flex flex-col w-full h-full space-between bg-white">
      <div className="w-full mb-2">
        <Breadcrumbs>
          <Breadcrumbs.Item href="/">Home</Breadcrumbs.Item>
          <Breadcrumbs.Item href="/items">Work Items</Breadcrumbs.Item>
          <Breadcrumbs.Item href={`/items/${itemId}`}>
            Work Item {itemId}
          </Breadcrumbs.Item>
        </Breadcrumbs>
      </div>
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={setActiveTab}
        className="flex flex-col w-full px-12 h-full"
      >
        <div className="flex justify-center items-center w-full">
          <hr className="border-t border-gray-300 w-full" />
          <Tabs.List
            type="button-brand"
            fullWidth={false}
            orientation="horizontal"
            items={tabs}
            size="sm"
            className="p-1 border border-gray-300 rounded-md"
          >
            {(tab) => <Tabs.Item {...tab} className="text-sm" />}
          </Tabs.List>
          <hr className="border-t border-gray-300 w-full" />
        </div>
        <div className="w-full flex-1 p-4 overflow-hidden">
          <Tabs.Panel id="insights" className="h-full w-full overflow-y-auto">
            <ItemInsights itemId={itemId} />
          </Tabs.Panel>
          <Tabs.Panel id="review" className="h-full w-full overflow-y-auto">
            <ItemReview itemId={itemId} />
          </Tabs.Panel>
          <Tabs.Panel
            id="revision-history"
            className="h-full w-full overflow-y-auto"
          >
            Revision History Content
          </Tabs.Panel>
          <Tabs.Panel id="progress" className="h-full w-full overflow-y-auto">
            Progress Content
          </Tabs.Panel>
        </div>
      </Tabs>
    </div>
  );
}

export default WorkItem;
