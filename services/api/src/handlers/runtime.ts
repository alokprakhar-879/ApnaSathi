import { ProductionGoogleMapsClient, type GoogleMapsClient } from '../lib/google-maps.js';
import { AwsNotificationDispatcher, type NotificationDispatcher } from '../lib/notifications.js';
import { DynamoStore } from '../repo/dynamo-store.js';
import type { ApnoSaathStore } from '../repo/store.js';
import {
  DispatchService,
  StepFunctionsDispatchStarter,
  type DispatchWorkflowStarter,
} from '../services/dispatch-service.js';

export interface AppContainer {
  store: ApnoSaathStore;
  maps: GoogleMapsClient;
  notifications: NotificationDispatcher;
  workflowStarter: DispatchWorkflowStarter;
  dispatch: DispatchService;
}

let cachedContainer: AppContainer | null = null;

export function createAppContainer(overrides?: Partial<AppContainer>): AppContainer {
  const store = overrides?.store ?? new DynamoStore();
  const maps = overrides?.maps ?? new ProductionGoogleMapsClient();
  const notifications = overrides?.notifications ?? new AwsNotificationDispatcher();
  const workflowStarter = overrides?.workflowStarter ?? new StepFunctionsDispatchStarter();
  const dispatch =
    overrides?.dispatch ?? new DispatchService(store, maps, notifications, workflowStarter);
  return { store, maps, notifications, workflowStarter, dispatch };
}

export function getContainer(): AppContainer {
  if (!cachedContainer) {
    cachedContainer = createAppContainer();
  }
  return cachedContainer;
}
