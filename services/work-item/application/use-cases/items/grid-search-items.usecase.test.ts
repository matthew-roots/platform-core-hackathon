import { describe, it, expect, beforeEach, vi } from "vitest";
import { GridSearchItemsUseCase } from "./grid-search-items.usecase";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import { GridSearchRequestDto } from "@/work-item/application/dtos/grid-search.dto";
import { ItemStatus } from "@/db/client/enums";

// Mock repository
const mockRepository: ItemRepository = {
  create: vi.fn(),
  findById: vi.fn(),
  findByDisplayId: vi.fn(),
  findAll: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  findByProjectId: vi.fn(),
  assignItem: vi.fn(),
  searchItemsForGrid: vi.fn(),
  findByIdWithFullData: vi.fn(),
  findByProjectIdWithFullData: vi.fn(),
};

describe("GridSearchItemsUseCase", () => {
  let useCase: GridSearchItemsUseCase;
  const mockOrganizationId = "org-123";
  const mockProjectId = "proj-456";

  beforeEach(() => {
    useCase = new GridSearchItemsUseCase(mockRepository);
    vi.clearAllMocks();
  });

  it("should execute basic grid search", async () => {
    // Arrange
    const request: GridSearchRequestDto = {
      projectId: mockProjectId as any,
      startRow: 0,
      endRow: 100,
    };

    const mockResult = {
      items: [],
      totalRows: 0,
      hasMore: false,
      startRow: 0,
      endRow: 100,
    };

    (mockRepository.searchItemsForGrid as any).mockResolvedValue(mockResult);

    // Act
    const result = await useCase.execute(request, mockOrganizationId);

    // Assert
    expect(mockRepository.searchItemsForGrid).toHaveBeenCalledWith({
      organizationId: mockOrganizationId,
      projectId: mockProjectId,
      startRow: 0,
      endRow: 100,
      searchText: undefined,
      globalFilter: undefined,
    });

    expect(result).toEqual({
      rowData: [],
      lastRow: 100, // Should be endRow since hasMore is false
    });
  });

  it("should handle sort model", async () => {
    // Arrange
    const request: GridSearchRequestDto = {
      projectId: mockProjectId as any,
      startRow: 0,
      endRow: 100,
      sortModel: [{ colId: "displayId", sort: "desc" }],
    };

    const mockResult = {
      items: [],
      totalRows: 50,
      hasMore: true,
      startRow: 0,
      endRow: 100,
    };

    (mockRepository.searchItemsForGrid as any).mockResolvedValue(mockResult);

    // Act
    const result = await useCase.execute(request, mockOrganizationId);

    // Assert
    expect(mockRepository.searchItemsForGrid).toHaveBeenCalledWith({
      organizationId: mockOrganizationId,
      projectId: mockProjectId,
      startRow: 0,
      endRow: 100,
      searchText: undefined,
      globalFilter: undefined,
      sortField: "displayId",
      sortDirection: "desc",
    });

    expect(result.lastRow).toBe(-1); // Should be -1 since hasMore is true
  });

  it("should handle filter model with status filter", async () => {
    // Arrange
    const request: GridSearchRequestDto = {
      projectId: mockProjectId as any,
      startRow: 0,
      endRow: 100,
      filterModel: {
        status: {
          filterType: "set",
          type: "equals",
          values: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        },
      },
    };

    (mockRepository.searchItemsForGrid as any).mockResolvedValue({
      items: [],
      totalRows: 0,
      hasMore: false,
      startRow: 0,
      endRow: 100,
    });

    // Act
    await useCase.execute(request, mockOrganizationId);

    // Assert
    expect(mockRepository.searchItemsForGrid).toHaveBeenCalledWith(
      expect.objectContaining({
        status: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
      })
    );
  });

  it("should handle search text", async () => {
    // Arrange
    const request: GridSearchRequestDto = {
      projectId: mockProjectId as any,
      startRow: 0,
      endRow: 100,
      searchText: "test search",
    };

    (mockRepository.searchItemsForGrid as any).mockResolvedValue({
      items: [],
      totalRows: 0,
      hasMore: false,
      startRow: 0,
      endRow: 100,
    });

    // Act
    await useCase.execute(request, mockOrganizationId);

    // Assert
    expect(mockRepository.searchItemsForGrid).toHaveBeenCalledWith(
      expect.objectContaining({
        searchText: "test search",
      })
    );
  });

  it("should handle number range filter", async () => {
    // Arrange
    const request: GridSearchRequestDto = {
      projectId: mockProjectId as any,
      startRow: 0,
      endRow: 100,
      filterModel: {
        displayId: {
          filterType: "number",
          type: "inRange",
          filter: 1,
          filterTo: 100,
        },
      },
    };

    (mockRepository.searchItemsForGrid as any).mockResolvedValue({
      items: [],
      totalRows: 0,
      hasMore: false,
      startRow: 0,
      endRow: 100,
    });

    // Act
    await useCase.execute(request, mockOrganizationId);

    // Assert
    expect(mockRepository.searchItemsForGrid).toHaveBeenCalledWith(
      expect.objectContaining({
        displayIdFrom: 1,
        displayIdTo: 100,
      })
    );
  });
});