import type { PlacedBuilding, PlacementErrorCode } from '@/domain/world/types';

export type DomainEvent =
  | { type: 'BUILDING_PLACED'; building: PlacedBuilding; remainingCurrency: number }
  | { type: 'PLACEMENT_REJECTED'; error: PlacementErrorCode }
  | { type: 'CROP_PLANTED'; buildingInstanceId: string; cropId: string }
  | { type: 'CROP_HARVESTED'; buildingInstanceId: string; itemId: string; quantity: number }
  | { type: 'PRODUCTION_STARTED'; buildingInstanceId: string; recipeId: string }
  | { type: 'PRODUCTION_COLLECTED'; buildingInstanceId: string; collected: Record<string, number> }
  | { type: 'ORDER_COMPLETED'; orderId: string }
  | { type: 'TRAIN_SENT' }
  | { type: 'LEVEL_UP'; newLevel: number; rewardKoin: number; materials: Record<string, number>; unlocked: string[] };

export type EventListener = (event: DomainEvent) => void;

export class EventBus {
  private listeners = new Set<EventListener>();

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: DomainEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
