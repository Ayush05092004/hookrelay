const rawApiUrl = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'
).replace(/\/+$/, '');
const API_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Metrics {
  totalDeliveries: number;
  counts: {
    PENDING: number;
    DELIVERED: number;
    RETRYING: number;
    DEAD_LETTER: number;
  };
  avgLatencyMs: number;
  activeEndpoints: number;
  queueCounts: Record<string, number>;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  description: string;
  signingSecret: string;
  eventTypes: string[];
  isActive: boolean;
  maxRetries: number;
  createdAt: string;
  _count?: { deliveries: number };
}

export interface DeliveryAttempt {
  id: string;
  status: 'PENDING' | 'DELIVERED' | 'RETRYING' | 'DEAD_LETTER';
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  latencyMs: number | null;
  createdAt: string;
  event: {
    id: string;
    eventType: string;
    payload: Record<string, unknown>;
    idempotencyKey: string | null;
    createdAt: string;
  };
  endpoint: {
    id: string;
    url: string;
    description: string;
  };
  logs?: Array<{
    id: string;
    attemptNumber: number;
    statusCode: number | null;
    latencyMs: number;
    errorMessage: string | null;
    responseSnippet: string | null;
    createdAt: string;
  }>;
}

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  rateLimitPerMin: number;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
  rawKey?: string;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}
