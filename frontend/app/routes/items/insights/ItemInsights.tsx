import {
  useGetItemById,
  useUpdateItem,
  type ItemStatus,
} from "../../../queries/items";
import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  File06,
} from "@untitledui/icons";

const projectId = import.meta.env.VITE_DEFAULT_PROJECT_ID;

interface ItemInsightsProps {
  itemId: string;
}

export const ItemInsights = ({ itemId }: ItemInsightsProps) => {
  const [isDocumentsExpanded, setIsDocumentsExpanded] = useState(true);

  const {
    data: response,
    isLoading,
    error,
  } = useGetItemById({
    id: itemId,
    projectId: projectId,
  });

  const updateItemMutation = useUpdateItem();

  const item = response?.data;

  const handleStatusUpdate = async (newStatus: ItemStatus) => {
    if (!item) return;

    console.log("🚀 Starting status update:", {
      itemId: item.id,
      currentStatus: item.status,
      newStatus,
      projectId,
    });

    try {
      const result = await updateItemMutation.mutateAsync({
        id: item.id,
        projectId: projectId,
        status: newStatus,
      });

      console.log("✅ Status update completed:", {
        itemId: item.id,
        updatedStatus: result.data.status,
      });
    } catch (error) {
      console.error("❌ Failed to update item status:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg text-gray-600">Loading item insights...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg text-red-600">
          Error loading item: {error.message}
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg text-gray-600">Item not found</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 h-full">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">
            {item.agentSummary || "No summary available"}
          </h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-red-700 bg-red-100 rounded">
              {item.status}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => handleStatusUpdate("REVIEW")}
                disabled={updateItemMutation.isPending}
                className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 disabled:opacity-50"
              >
                Mark for Review
              </button>
              <button
                onClick={() => handleStatusUpdate("COMPLETE")}
                disabled={updateItemMutation.isPending}
                className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200 disabled:opacity-50"
              >
                Mark as Complete
              </button>
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-600 mb-1">Work Item Completion</p>
          <div className="flex items-center gap-2">
            <div className="w-32 bg-gray-200 rounded-full h-2">
              <div
                className="bg-purple-600 h-2 rounded-full"
                style={{ width: "62.4%" }}
              ></div>
            </div>
            <span className="text-sm font-medium text-gray-900">62.4%</span>
          </div>
        </div>
      </div>

      {/* Item Metadata Row */}
      <div className="grid grid-cols-4 gap-6 py-4 border-b border-gray-200">
        <div>
          <p className="text-sm text-gray-500">Item ID</p>
          <p className="font-medium text-gray-900">{item.displayId}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Documents</p>
          <p className="font-medium text-gray-900">{item.documents.length}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Reviewer</p>
          <div className="flex items-center gap-2">
            <p className="font-medium text-gray-900">
              {item.assignedToUser.email}
            </p>
            <ChevronDown className="w-4 h-4 text-gray-400" />
          </div>
        </div>
        <div>
          <p className="text-sm text-gray-500">Created At</p>
          <p className="font-medium text-gray-900">
            {new Date(item.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      {/* Exception Alert */}
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <div className="w-5 h-5 rounded-full bg-red-500 flex items-center justify-center mt-0.5">
            <AlertTriangle className="w-3 h-3 text-white" />
          </div>
          <div className="flex-1">
            <h4 className="font-medium text-red-800">
              Exception Type: Business exception
            </h4>
            <p className="text-sm text-red-700 mt-1">
              Exception Message: There was a business_exception error in Doc
              Proc. Please annotate the document yourself.
            </p>
          </div>
        </div>
      </div>

      {/* Insights Section */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-medium text-gray-900">Insights</h3>
            <div className="w-4 h-4 bg-purple-100 rounded flex items-center justify-center">
              <div className="w-2 h-2 bg-purple-600 rounded"></div>
            </div>
          </div>
        </div>

        <div className="p-6">
          <p className="text-gray-700 leading-relaxed">{item.agentSummary}</p>
        </div>
      </div>

      {/* Details Section */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex items-center justify-between p-4 border-b border-gray-200 cursor-pointer">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-medium text-gray-900">Details</h3>
            <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-red-700 bg-red-100 rounded">
              6 Items to Review
            </span>
          </div>
          <ChevronDown className="w-5 h-5 text-gray-400" />
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 gap-x-12 gap-y-6">
            {/* Left Column */}
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Duplicate Claim Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value="AA123456"
                    className="w-full px-3 py-2 border border-red-300 rounded-md bg-red-50 text-gray-900"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Some Details Title
                </label>
                <div className="relative">
                  <textarea
                    value="Some long exception text goes here. Some long exception text goes here. Some long exception text goes here. Some long exception text goes here. Some long exception text goes here. Some long exception text goes here..."
                    className="w-full px-3 py-2 border border-green-300 rounded-md bg-green-50 text-gray-900 h-20 resize-none"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  </div>
                </div>
                <button className="text-blue-600 text-sm mt-1 hover:underline">
                  Read more
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Some Details Title
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value="Details here"
                    className="w-full px-3 py-2 border border-green-300 rounded-md bg-green-50 text-gray-900"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Other Details
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value="Need an answer"
                    className="w-full px-3 py-2 border border-red-300 rounded-md bg-red-50 text-gray-900"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Coverage Type
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value="Need an answer"
                    className="w-full px-3 py-2 border border-red-300 rounded-md bg-red-50 text-gray-900"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Some Other Details
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value="Wrong Answer Here"
                    className="w-full px-3 py-2 border border-red-300 rounded-md bg-red-50 text-gray-900"
                    readOnly
                  />
                  <div className="absolute right-3 top-2">
                    <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Attached Documents Section */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div
          className="flex items-center justify-between p-4 border-b border-gray-200 cursor-pointer"
          onClick={() => setIsDocumentsExpanded(!isDocumentsExpanded)}
        >
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-medium text-gray-900">
              Attached Documents
            </h3>
            <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-blue-700 bg-blue-100 rounded">
              4
            </span>
          </div>
          {isDocumentsExpanded ? (
            <ChevronUp className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          )}
        </div>

        {isDocumentsExpanded && (
          <div className="p-6">
            <div className="grid grid-cols-2 gap-6">
              {/* File List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                  <div className="flex items-center gap-3">
                    <File06 className="w-5 h-5 text-gray-400" />
                    <div>
                      <p className="font-medium text-gray-900">email.eml</p>
                      <p className="text-sm text-gray-500">3</p>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </div>

                <div className="ml-6 space-y-2">
                  <div className="flex items-center justify-between p-2 text-sm">
                    <span className="text-gray-700">Loss-run-5Years.pdf</span>
                    <span className="text-blue-600">4</span>
                  </div>
                  <div className="flex items-center justify-between p-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-700">
                        Statement of Values (SOV).xlsx
                      </span>
                      <span className="px-1.5 py-0.5 text-xs bg-green-100 text-green-700 rounded">
                        Completed
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-2 text-sm">
                    <span className="text-gray-700">
                      Underwriting Submission AcmeInd.doc
                    </span>
                    <span className="text-gray-500">12</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                  <div className="flex items-center gap-3">
                    <File06 className="w-5 h-5 text-gray-400" />
                    <div>
                      <p className="font-medium text-gray-900">
                        second_email.eml
                      </p>
                      <p className="text-sm text-gray-500">1</p>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </div>

                <div className="ml-6 space-y-2">
                  <div className="flex items-center justify-between p-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-700">
                        Another Underwriting Submission File.doc
                      </span>
                      <span className="px-1.5 py-0.5 text-xs bg-green-100 text-green-700 rounded">
                        Completed
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-700">
                        Another Underwriting Submission File.doc
                      </span>
                      <span className="px-1.5 py-0.5 text-xs bg-purple-100 text-purple-700 rounded">
                        AI Agent
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Document Preview */}
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                    <span className="text-sm font-medium text-blue-600">
                      JL
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Jordan Lee</p>
                    <p className="text-sm text-gray-500">jordan@example.com</p>
                  </div>
                  <button className="ml-auto px-3 py-1 text-sm bg-purple-600 text-white rounded hover:bg-purple-700">
                    Review Document
                  </button>
                </div>

                <div className="bg-gray-50 rounded p-4">
                  <h4 className="font-medium text-gray-900 mb-2">
                    Submission - Windstorm/Hail Coverage for Live Risk | Acme
                    Industries Ltd.
                  </h4>
                  <p className="text-sm text-gray-600 mb-2">Hi John,</p>
                  <p className="text-sm text-gray-700 mb-3">
                    Please find attached a submission for{" "}
                    <strong>Acme Industries Ltd.</strong> (Primary Risk Address:
                    3600 W Industrial Dr, Boulder, CO 80301).
                  </p>
                  <p className="text-sm text-gray-700 mb-3">
                    The client is currently engaged in major contract works
                    (USACE approx. $200M) in addition to their existing asset
                    base. They carry $500M in Windstorm coverage, including hot
                    and named storm.
                  </p>
                  <p className="text-sm text-gray-700 mb-3">
                    We've been asked to explore additional forms of $250M and
                    $500M.
                  </p>
                  <p className="text-sm text-gray-700">
                    Target roi ROL: 3% - 3.5%
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
