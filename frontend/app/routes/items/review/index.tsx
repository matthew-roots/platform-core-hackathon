import { Button } from "@/components/base/buttons/button";
import { Download01 } from "@untitledui/icons";
interface ItemReviewProps {
  itemId: string;
}

function ItemReview({ itemId }: ItemReviewProps) {
  return (
    <div className="flex flex-col w-full h-full border border-gray-300 rounded-xl bg-white">
      <div className="p-4 flex justify-between items-center border-b border-gray-300">
        <div>Tag/Submission Name</div>
        <div className="flex items-center">
          <Button
            className="mr-1 border border-gray-300"
            color="tertiary"
            size="sm"
            iconLeading={Download01}
          >
            Export
          </Button>
          <Button
            className="mr-1 border border-gray-300"
            color="tertiary"
            size="sm"
          >
            Manually Close
          </Button>
          <Button color="primary" size="sm">
            Send to QA
          </Button>
        </div>
      </div>
      <div
        id="item-review-content"
        className="flex justify-between w-full h-full"
      >
        {/* Thumbnails */}
        <div className="h-full flex-2 border-r border-gray-300"></div>
        {/* Current Image */}
        <div className="h-full flex-6 bg-[#F5F5F5]"></div>
        {/* Fields List */}
        <div className="h-full flex-3 border-l border-gray-300"></div>
      </div>
    </div>
  );
}

export default ItemReview;
