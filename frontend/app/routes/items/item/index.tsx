import { Route } from ".react-router/types/app/routes/items/components/item/+types";
import { Breadcrumbs } from "@/components/application/breadcrumbs/breadcrumbs";
import { Tabs } from "@/components/application/tabs/tabs";
import { useState } from "react";
import type { Key } from "react-aria-components";
import ItemReview from "../review";
import { List, File06, ClockRewind, MagicWand02 } from "@untitledui/icons";
interface WorkItemProps {
  itemId: string;
}

export async function loader({ params }: { params: { itemId: string } }) {
  // can load item related data here using the params.itemId from the url
  return { itemId: params.itemId! };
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

function WorkItem({ params }: Route.ComponentProps) {
  const [activeTab, setActiveTab] = useState<Key>("insights");

  return (
    <div className="px-6 py-4 flex flex-col w-full h-full space-between bg-white">
      <div className="w-full mb-2">
        <Breadcrumbs>
          <Breadcrumbs.Item href="/">Home</Breadcrumbs.Item>
          <Breadcrumbs.Item href="/items">Work Items</Breadcrumbs.Item>
          <Breadcrumbs.Item href={`/items/${params.itemId}`}>
            Work Item {params.itemId}
          </Breadcrumbs.Item>
        </Breadcrumbs>
      </div>
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={setActiveTab}
        className="flex justify-center items-center w-full px-12 h-full"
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
        <div className="w-full h-full p-4">
          <Tabs.Panel id="insights">Insights Content</Tabs.Panel>
          <Tabs.Panel id="review" className="h-full w-full">
            <ItemReview itemId={params.itemId!} />
          </Tabs.Panel>
          <Tabs.Panel id="revision-history">
            Revision History Content
          </Tabs.Panel>
          <Tabs.Panel id="progress">Progress Content</Tabs.Panel>
        </div>
      </Tabs>
    </div>
  );
}

export default WorkItem;
