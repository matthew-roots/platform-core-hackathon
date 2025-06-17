// import { PrismaClient } from "../../../prisma/client";
// import { Item, CreateItemInput, UpdateItemInput } from "../../../domain/entities/item.entity";
// import { ItemRepository, ItemFilters, ItemPaginated } from "../../../domain/ports/repositories/item.repository";

// /**
//  * Prisma implementation of the ItemRepository
//  */
// export class PrismaItemRepository implements ItemRepository {
//   constructor(private prisma: PrismaClient) {}
  
//   /**
//    * Create a new item
//    */
//   async create(data: CreateItemInput): Promise<Item> {
//     const now = new Date();
    
//     const result = await this.prisma.item.create({
//       data: {
//         id: undefined,
//         tenantId: data.tenantId,
//         projectId: data.projectId,
//         automationId: undefined,
//         clientId: data.clientId,
//         data: data.data,
//         assignedTo: data.assignedTo || undefined,
//         assignedBy: data.assignedBy || undefined,
//         locked: false,
//         lockedBy: undefined,
//         priority: data.priority || 0,
//         lastUpdatedBy: data.assignedBy || undefined,
//         attempts: 0,
//         createdAt: now,
//         updatedAt: now,
//         status: {
//             connect: {
//               id: data.statusId
//             }
//           }
//       }
//     },


// );
    
//     return this.mapToItemEntity(result);
//   }
  
//   /**
//    * Find item by ID
//    */
//   async findById(id: string, tenantId?: string): Promise<Item | null> {
//     console.log(id)
//     if (!tenantId) {
//       // If no tenantId is provided, search across all tenants
//       const item = await this.prisma.item.findFirst({
//         where: { 
//           id, 
//           deletedAt: null 
//         },
//         include: {
//           status: true
//         }
//       });
//       console.log(item)
      
//       return item ? this.mapToItemEntity(item) : null;
//     }

//     // With tenantId, use the composite key for efficient lookup
//     const item = await this.prisma.item.findUnique({
//       where: { 
//         tenantId_id: {
//           tenantId,
//           id
//         },
//         deletedAt: null 
//       },
//       include: {
//         status: true
//       }
//     });
    
//     return item ? this.mapToItemEntity(item) : null;
//   }
  
//   /**
//    * Find item by project ID and display ID with tenant filtering
//    */
//   async findByDisplayId(projectId: string, displayId: number, tenantId: string): Promise<Item | null> {
//     const item = await this.prisma.item.findFirst({
//       where: {
//         projectId,
//         displayId,
//         tenantId,
//         deletedAt: null
//       },
//       include: {
//         status: true
//       }
//     });
    
//     return item ? this.mapToItemEntity(item) : null;
//   }

//   async findByAutomationId(projectId: string, automationId: string): Promise<Item | null> {
//     const item = await this.prisma.item.findFirst({
//       where: {
//         projectId,
//         automationId,
//         deletedAt: null
//       },
//       include: {
//         status: true
//       }
//     });
    
//     return item ? this.mapToItemEntity(item) : null;
//   }
  
//   /**
//    * Find all items with optional filtering
//    */
//   async findAll(filters?: ItemFilters): Promise<ItemPaginated> {
//     const page = filters?.page || 1;
//     const limit = filters?.limit || 20;
//     const skip = (page - 1) * limit;
    
//     const where: any = { deletedAt: null };
    
//     if (filters?.tenantId) {
//       where.tenantId = filters.tenantId;
//     }
    
//     if (filters?.projectId) {
//       where.projectId = filters.projectId;
//     }
    
//     if (filters?.statusId) {
//       where.statusId = filters.statusId;
//     }
    
//     if (filters?.assignedTo) {
//       where.assignedTo = filters.assignedTo;
//     }
    
//     if (filters?.locked !== undefined) {
//       where.locked = filters.locked;
//     }
    
//     const [items, total] = await Promise.all([
//       this.prisma.item.findMany({
//         where,
//         include: {
//           status: true
//         },
//         orderBy: { updatedAt: 'desc' },
//         skip,
//         take: limit
//       }),
//       this.prisma.item.count({ where })
//     ]);
    
//     return {
//       items: items.map(item => this.mapToItemEntity(item)),
//       total,
//       page,
//       limit,
//       hasMore: skip + items.length < total
//     };
//   }
  
//   /**
//    * Find items by project ID
//    */
//   async findByProjectId(projectId: string, filters?: ItemFilters): Promise<ItemPaginated> {
//     // Use the findAll method and add the projectId filter
//     return this.findAll({
//       ...filters,
//       projectId
//     });
//   }
  
//   /**
//    * Update an existing item
//    */
//   async update(id: string, data: UpdateItemInput, tenantId?: string): Promise<Item> {
//     const now = new Date();
//     let result;
    
//     if (!tenantId) {
//       // First, find the item to get its tenant ID
//       const item = await this.prisma.item.findFirst({
//         where: { id, deletedAt: null }
//       });
      
//       if (!item) {
//         throw new Error(`Item with ID ${id} not found`);
//       }
      
//       // Now update with the composite key
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId: item.tenantId,
//             id
//           }
//         },
//         data: {
//           ...data,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     } else {
//       // If tenant ID is provided, use it directly
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId,
//             id
//           }
//         },
//         data: {
//           ...data,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     }
    
//     return this.mapToItemEntity(result);
//   }
  
//   /**
//    * Delete an item (soft delete)
//    */
//   async delete(id: string, tenantId?: string): Promise<void> {
//     const now = new Date();
    
//     if (!tenantId) {
//       // First, find the item to get its tenant ID
//       const item = await this.prisma.item.findFirst({
//         where: { id, deletedAt: null }
//       });
      
//       if (!item) {
//         throw new Error(`Item with ID ${id} not found`);
//       }
      
//       // Now update with the composite key for soft delete
//       await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId: item.tenantId,
//             id
//           }
//         },
//         data: {
//           deletedAt: now
//         }
//       });
//     } else {
//       // If tenant ID is provided, use it directly
//       await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId,
//             id
//           }
//         },
//         data: {
//           deletedAt: now
//         }
//       });
//     }
//   }
  
//   /**
//    * Assign an item to a user
//    */
//   async assignItem(id: string, assignedTo: string, assignedBy: string, tenantId?: string): Promise<Item> {
//     const now = new Date();
//     let result;
    
//     if (!tenantId) {
//       // First, find the item to get its tenant ID
//       const item = await this.prisma.item.findFirst({
//         where: { id, deletedAt: null }
//       });
      
//       if (!item) {
//         throw new Error(`Item with ID ${id} not found`);
//       }
      
//       // Now update with the composite key
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId: item.tenantId,
//             id
//           }
//         },
//         data: {
//           assignedTo,
//           assignedBy,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     } else {
//       // If tenant ID is provided, use it directly
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId,
//             id
//           }
//         },
//         data: {
//           assignedTo,
//           assignedBy,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     }
    
//     return this.mapToItemEntity(result);
//   }
  
//   /**
//    * Lock an item
//    */
//   async lockItem(id: string, lockedBy: string, tenantId?: string): Promise<Item> {
//     const now = new Date();
//     let result;
    
//     if (!tenantId) {
//       // First, find the item to get its tenant ID
//       const item = await this.prisma.item.findFirst({
//         where: { id, deletedAt: null }
//       });
      
//       if (!item) {
//         throw new Error(`Item with ID ${id} not found`);
//       }
      
//       // Now update with the composite key
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId: item.tenantId,
//             id
//           }
//         },
//         data: {
//           locked: true,
//           lockedBy,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     } else {
//       // If tenant ID is provided, use it directly
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId,
//             id
//           } 
//         },
//         data: {
//           locked: true,
//           lockedBy,
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     }
    
//     return this.mapToItemEntity(result);
//   }
  
//   /**
//    * Unlock an item
//    */
//   async unlockItem(id: string, tenantId?: string): Promise<Item> {
//     const now = new Date();
//     let result;
    
//     if (!tenantId) {
//       // First, find the item to get its tenant ID
//       const item = await this.prisma.item.findFirst({
//         where: { id, deletedAt: null }
//       });
      
//       if (!item) {
//         throw new Error(`Item with ID ${id} not found`);
//       }
      
//       // Now update with the composite key
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId: item.tenantId,
//             id
//           }
//         },
//         data: {
//           locked: false,
//           lockedBy: '',
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     } else {
//       // If tenant ID is provided, use it directly
//       result = await this.prisma.item.update({
//         where: { 
//           tenantId_id: {
//             tenantId,
//             id
//           }
//         },
//         data: {
//           locked: false,
//           lockedBy: '',
//           updatedAt: now
//         },
//         include: {
//           status: true
//         }
//       });
//     }
    
//     return this.mapToItemEntity(result);
//   }
  
//   /**
//    * Map Prisma Item model to domain Item entity
//    */
  // private mapToItemEntity(prismaItem: any): Item {
//     return {
//       id: prismaItem.id,
//       tenantId: prismaItem.tenantId,
//       // Convert BigInt to number
//       displayId: prismaItem.displayId !== null ? Number(prismaItem.displayId) : undefined,
//       projectId: prismaItem.projectId,
//       automationId: prismaItem.automationId,
//       clientId: prismaItem.clientId,
//       data: prismaItem.data,
//       assignedTo: prismaItem.assignedTo,
//       assignedBy: prismaItem.assignedBy,
//       locked: prismaItem.locked,
//       lockedBy: prismaItem.lockedBy,
//       priority: prismaItem.priority,
//       lastUpdatedBy: prismaItem.lastUpdatedBy,
//       statusId: prismaItem.statusId,
//       attempts: prismaItem.attempts,
//       createdAt: prismaItem.createdAt,
//       updatedAt: prismaItem.updatedAt,
//       deletedAt: prismaItem.deletedAt,
//     };
//   }
// }