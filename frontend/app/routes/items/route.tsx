import { Outlet } from "react-router";
// import WorkItem from "./components/item";

export default function ItemsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Items</h1>
      <a href="/items/123" className="text-blue-600 underline">
        Go to Work Item 123
      </a>
      <Outlet />
    </div>
  );
}
