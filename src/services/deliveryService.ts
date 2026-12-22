import type { DeliveryAgent, DeliveryOrder, UserProfile } from '../types/models';

const STORAGE_KEYS = {
  deliveries: 'dieudonne_delivery_orders',
  agents: 'dieudonne_delivery_agents',
};

function getLocal<T>(key: string, fallback: T[] = []): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setLocal<T>(key: string, data: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

const STARTER_AGENTS: DeliveryAgent[] = [
  {
    id: 'agent_1',
    uid: 'agent_user_1',
    displayName: 'Jean-Paul N.',
    vehicleType: 'motorcycle',
    status: 'available',
    completedDeliveries: 142,
    rating: 4.9,
    phone: '+250 788 555 111',
  },
  {
    id: 'agent_2',
    uid: 'agent_user_2',
    displayName: 'Claude M.',
    vehicleType: 'van',
    status: 'available',
    completedDeliveries: 98,
    rating: 4.8,
    phone: '+250 788 555 222',
  },
];

const STARTER_DELIVERIES: DeliveryOrder[] = [
  {
    id: 'del_101',
    orderId: 'ord_901',
    customerName: 'Aline U.',
    dropoffArea: 'Nyarugenge District, Kigali',
    pickupLocation: 'DIEUDONNE Central Logistics Hub',
    status: 'in_transit',
    assignedAgentUid: 'agent_user_1',
    assignedAgentName: 'Jean-Paul N.',
    estimatedMinutes: 24,
    confirmationCode: '7429',
    feeUsd: 4.5,
  },
  {
    id: 'del_102',
    orderId: 'ord_902',
    customerName: 'Eric K.',
    dropoffArea: 'Gasabo District, Kigali',
    pickupLocation: 'CineGear Store, Downtown',
    status: 'delivered',
    assignedAgentUid: 'agent_user_2',
    assignedAgentName: 'Claude M.',
    estimatedMinutes: 0,
    confirmationCode: '3182',
    feeUsd: 6.0,
  },
];

export async function listDeliveryOrders(): Promise<DeliveryOrder[]> {
  return getLocal<DeliveryOrder>(STORAGE_KEYS.deliveries, STARTER_DELIVERIES);
}

export async function listDeliveryAgents(): Promise<DeliveryAgent[]> {
  return getLocal<DeliveryAgent>(STORAGE_KEYS.agents, STARTER_AGENTS);
}

export async function createDeliveryRequest(data: {
  orderId: string;
  customerName: string;
  dropoffArea: string;
  pickupLocation: string;
  feeUsd: number;
}): Promise<DeliveryOrder> {
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  const delivery: DeliveryOrder = {
    id: `del_${Date.now()}`,
    orderId: data.orderId,
    customerName: data.customerName,
    dropoffArea: data.dropoffArea,
    pickupLocation: data.pickupLocation,
    status: 'requested',
    estimatedMinutes: 35,
    confirmationCode: code,
    feeUsd: data.feeUsd,
  };

  const list = getLocal<DeliveryOrder>(STORAGE_KEYS.deliveries, STARTER_DELIVERIES);
  list.unshift(delivery);
  setLocal(STORAGE_KEYS.deliveries, list);
  return delivery;
}

export async function assignDelivery(deliveryId: string, agent: DeliveryAgent): Promise<void> {
  const list = getLocal<DeliveryOrder>(STORAGE_KEYS.deliveries, STARTER_DELIVERIES);
  const idx = list.findIndex((d) => d.id === deliveryId);
  if (idx !== -1) {
    list[idx].status = 'assigned';
    list[idx].assignedAgentUid = agent.uid;
    list[idx].assignedAgentName = agent.displayName;
    setLocal(STORAGE_KEYS.deliveries, list);
  }
}

export async function updateDeliveryStatus(
  deliveryId: string,
  status: 'requested' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed',
): Promise<void> {
  const list = getLocal<DeliveryOrder>(STORAGE_KEYS.deliveries, STARTER_DELIVERIES);
  const idx = list.findIndex((d) => d.id === deliveryId);
  if (idx !== -1) {
    list[idx].status = status;
    if (status === 'delivered') list[idx].estimatedMinutes = 0;
    setLocal(STORAGE_KEYS.deliveries, list);
  }
}

export async function registerAsDeliveryAgent(
  profile: UserProfile,
  vehicleType: 'bicycle' | 'motorcycle' | 'car' | 'van',
  phone: string,
): Promise<DeliveryAgent> {
  const agent: DeliveryAgent = {
    id: `agent_${Date.now()}`,
    uid: profile.uid,
    displayName: profile.displayName,
    vehicleType,
    status: 'available',
    completedDeliveries: 0,
    rating: 5.0,
    phone,
  };

  const list = getLocal<DeliveryAgent>(STORAGE_KEYS.agents, STARTER_AGENTS);
  list.unshift(agent);
  setLocal(STORAGE_KEYS.agents, list);
  return agent;
}
