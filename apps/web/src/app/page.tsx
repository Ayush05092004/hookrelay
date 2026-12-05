'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import {
  apiFetch,
  ApiKeyItem,
  DeliveryAttempt,
  Metrics,
  User,
  WebhookEndpoint,
} from '@/lib/api';

type Tab = 'deliveries' | 'endpoints' | 'dispatch' | 'keys';

export default function HookRelayDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<Tab>('deliveries');
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryAttempt[]>([]);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryAttempt | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Forms
  const [epUrl, setEpUrl] = useState('https://httpbin.org/post');
  const [epDesc, setEpDesc] = useState('Order Service Receiver');
  const [epEvents, setEpEvents] = useState('order.created, payment.succeeded');
  const [epRetries, setEpRetries] = useState(5);

  const [keyName, setKeyName] = useState('Backend Production Key');
  const [keyRateLimit, setKeyRateLimit] = useState(60);

  const [eventType, setEventType] = useState('order.created');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [payloadText, setPayloadText] = useState(
    JSON.stringify({ orderId: 'ord_2026_101', amount: 1499, currency: 'INR' }, null, 2),
  );

  useEffect(() => {
    const saved = localStorage.getItem('hookrelay_token');
    const savedUser = localStorage.getItem('hookrelay_user');
    if (saved && savedUser) {
      setToken(saved);
      setUser(JSON.parse(savedUser));
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!token) return;
    try {
      const statusQuery = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const [m, d, e, k] = await Promise.all([
        apiFetch<Metrics>('/metrics', {}, token),
        apiFetch<DeliveryAttempt[]>(`/deliveries${statusQuery}`, {}, token),
        apiFetch<WebhookEndpoint[]>('/endpoints', {}, token),
        apiFetch<ApiKeyItem[]>('/api-keys', {}, token),
      ]);
      setMetrics(m);
      setDeliveries(d);
      setEndpoints(e);
      setApiKeys(k);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Failed to load data');
    }
  }, [token, statusFilter]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const saveSession = (data: { accessToken: string; user: User }) => {
    localStorage.setItem('hookrelay_token', data.accessToken);
    localStorage.setItem('hookrelay_user', JSON.stringify(data.user));
    setToken(data.accessToken);
    setUser(data.user);
    setAuthError(null);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);
    try {
      const path = authMode === 'login' ? '/auth/login' : '/auth/register';
      const body = authMode === 'login' ? { email, password } : { name, email, password };
      const res = await apiFetch<{ accessToken: string; user: User }>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      saveSession(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await apiFetch<{ accessToken: string; user: User }>('/auth/demo', {
        method: 'POST',
      });
      saveSession(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('hookrelay_token');
    localStorage.removeItem('hookrelay_user');
    setToken(null);
    setUser(null);
    setSelectedDelivery(null);
  };

  const handleCreateEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/endpoints',
        {
          method: 'POST',
          body: JSON.stringify({
            url: epUrl,
            description: epDesc,
            eventTypes: epEvents
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            maxRetries: Number(epRetries),
          }),
        },
        token,
      );
      setBanner('Webhook endpoint registered.');
      await refreshAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Failed to create endpoint');
    }
  };

  const handleDeleteEndpoint = async (id: string) => {
    await apiFetch(`/endpoints/${id}`, { method: 'DELETE' }, token);
    await refreshAll();
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiFetch<ApiKeyItem>(
        '/api-keys',
        {
          method: 'POST',
          body: JSON.stringify({
            name: keyName,
            rateLimitPerMin: Number(keyRateLimit),
          }),
        },
        token,
      );
      setNewRawKey(created.rawKey ?? null);
      setBanner('API key generated. Copy it now—it will not be shown again.');
      await refreshAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Failed to create API key');
    }
  };

  const handleRevokeKey = async (id: string) => {
    await apiFetch(`/api-keys/${id}`, { method: 'DELETE' }, token);
    await refreshAll();
  };

  const handleDispatchTest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(payloadText);
      const res = await apiFetch<{
        deduplicated: boolean;
        eventId: string;
        deliveriesQueued: number;
      }>(
        '/events/test-dispatch',
        {
          method: 'POST',
          body: JSON.stringify({
            eventType,
            payload: parsed,
            ...(idempotencyKey.trim() ? { idempotencyKey: idempotencyKey.trim() } : {}),
          }),
        },
        token,
      );
      setBanner(
        res.deduplicated
          ? `Idempotency hit: Event ${res.eventId} was already processed.`
          : `Dispatched event ${res.eventId} to ${res.deliveriesQueued} endpoint(s).`,
      );
      setActiveTab('deliveries');
      setTimeout(refreshAll, 900);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Invalid JSON or dispatch error');
    }
  };

  const handleInspectDelivery = async (id: string) => {
    const details = await apiFetch<DeliveryAttempt>(`/deliveries/${id}`, {}, token);
    setSelectedDelivery(details);
  };

  const handleReplay = async (id: string) => {
    await apiFetch(`/deliveries/${id}/replay`, { method: 'POST' }, token);
    setBanner('Delivery re-queued from Dead-Letter Queue.');
    setTimeout(refreshAll, 900);
    if (selectedDelivery?.id === id) {
      setTimeout(() => handleInspectDelivery(id), 900);
    }
  };

  if (!token || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
              <Webhook className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">HookRelay</h1>
              <p className="text-xs text-slate-400">
                Fault-Tolerant Webhook &amp; Async Queue Engine
              </p>
            </div>
          </div>

          <button
            onClick={handleDemoLogin}
            disabled={loading}
            className="mb-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <Zap className="h-4 w-4" />
            Try 1-Click Demo Workspace
          </button>

          <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
            <div className="h-px flex-1 bg-slate-800" />
            <span>or sign in with email</span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          <form onSubmit={handleAuth} className="space-y-3">
            {authMode === 'register' && (
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            )}
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="password"
              placeholder="Password (min 6 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />

            {authError && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
            >
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-400">
            {authMode === 'login' ? "Don't have an account? " : 'Already registered? '}
            <button
              onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
              className="text-indigo-400 hover:underline"
            >
              {authMode === 'login' ? 'Register' : 'Sign In'}
            </button>
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Webhook className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold">HookRelay</h1>
              <p className="text-xs text-slate-400">
                PostgreSQL + Redis BullMQ + HMAC-SHA256
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-400 sm:inline">
              {user.name} ({user.email})
            </span>
            <button
              onClick={refreshAll}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {banner && (
          <div className="flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">
            <span>{banner}</span>
            <button
              onClick={() => setBanner(null)}
              className="text-xs text-indigo-300 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Metrics */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <MetricCard
            label="Total Deliveries"
            value={metrics?.totalDeliveries ?? 0}
            icon={<Activity className="h-4 w-4 text-slate-400" />}
          />
          <MetricCard
            label="Delivered"
            value={metrics?.counts.DELIVERED ?? 0}
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            accent="text-emerald-400"
          />
          <MetricCard
            label="Retrying"
            value={metrics?.counts.RETRYING ?? 0}
            icon={<Clock className="h-4 w-4 text-amber-400" />}
            accent="text-amber-400"
          />
          <MetricCard
            label="Dead-Letter (DLQ)"
            value={metrics?.counts.DEAD_LETTER ?? 0}
            icon={<AlertTriangle className="h-4 w-4 text-rose-400" />}
            accent="text-rose-400"
          />
          <MetricCard
            label="Avg Latency"
            value={`${metrics?.avgLatencyMs ?? 0} ms`}
            icon={<ShieldCheck className="h-4 w-4 text-indigo-400" />}
          />
        </section>

        {/* Navigation Tabs */}
        <nav className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {(
            [
              ['deliveries', 'Deliveries & DLQ'],
              ['endpoints', 'Endpoints'],
              ['dispatch', 'Dispatch Test Event'],
              ['keys', 'API Keys & Rate Limits'],
            ] as Array<[Tab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Deliveries & DLQ Tab */}
        {activeTab === 'deliveries' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-200">
                  Recent Webhook Deliveries
                </h2>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="DELIVERED">DELIVERED</option>
                  <option value="RETRYING">RETRYING</option>
                  <option value="DEAD_LETTER">DEAD_LETTER</option>
                  <option value="PENDING">PENDING</option>
                </select>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900 text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Endpoint</th>
                      <th className="px-4 py-3">Attempts</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {deliveries.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          No deliveries yet. Use &ldquo;Dispatch Test Event&rdquo; to send one.
                        </td>
                      </tr>
                    ) : (
                      deliveries.map((d) => (
                        <tr
                          key={d.id}
                          onClick={() => handleInspectDelivery(d.id)}
                          className="cursor-pointer hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <StatusBadge status={d.status} />
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-200">
                            {d.event.eventType}
                          </td>
                          <td className="max-w-[200px] truncate px-4 py-3 text-slate-400">
                            {d.endpoint.url}
                          </td>
                          <td className="px-4 py-3 text-slate-300">
                            {d.attemptCount}/{d.maxAttempts}
                            {d.lastStatusCode ? ` (${d.lastStatusCode})` : ''}
                          </td>
                          <td
                            className="px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {(d.status === 'DEAD_LETTER' || d.status === 'RETRYING') && (
                              <button
                                onClick={() => handleReplay(d.id)}
                                className="inline-flex items-center gap-1 rounded bg-indigo-600/20 px-2.5 py-1 text-indigo-300 hover:bg-indigo-600/40"
                              >
                                <RotateCcw className="h-3 w-3" /> Replay
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Delivery Log Inspector */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-200">
                Attempt Inspector
              </h3>
              {!selectedDelivery ? (
                <p className="text-xs text-slate-500">
                  Click any delivery row to inspect its payload, HMAC status, and per-attempt retry logs.
                </p>
              ) : (
                <div className="space-y-4 text-xs">
                  <div>
                    <span className="text-slate-400">Delivery ID:</span>
                    <p className="font-mono text-slate-200">{selectedDelivery.id}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Payload:</span>
                    <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[11px] text-emerald-300">
                      {JSON.stringify(selectedDelivery.event.payload, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <span className="text-slate-400">Retry History:</span>
                    <div className="mt-2 space-y-2">
                      {selectedDelivery.logs?.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">
                              Attempt #{log.attemptNumber}
                            </span>
                            <span
                              className={
                                log.statusCode && log.statusCode < 300
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }
                            >
                              HTTP {log.statusCode ?? 'ERR'} · {log.latencyMs}ms
                            </span>
                          </div>
                          {log.errorMessage && (
                            <p className="mt-1 text-rose-300">{log.errorMessage}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Endpoints Tab */}
        {activeTab === 'endpoints' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateEndpoint}
              className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
            >
              <h2 className="text-sm font-semibold">Register Webhook Endpoint</h2>
              <input
                type="url"
                value={epUrl}
                onChange={(e) => setEpUrl(e.target.value)}
                placeholder="https://api.example.com/webhooks"
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={epDesc}
                onChange={(e) => setEpDesc(e.target.value)}
                placeholder="Description"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={epEvents}
                onChange={(e) => setEpEvents(e.target.value)}
                placeholder="Comma-separated event types or *"
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
              />
              <div>
                <label className="mb-1 block text-xs text-slate-400">Max Retries</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={epRetries}
                  onChange={(e) => setEpRetries(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold hover:bg-indigo-500"
              >
                Add Endpoint
              </button>
            </form>

            <div className="space-y-3 lg:col-span-2">
              {endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <p className="font-mono text-sm font-medium text-slate-100">{ep.url}</p>
                    <p className="text-xs text-slate-400">{ep.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ep.eventTypes.map((evt) => (
                        <span
                          key={evt}
                          className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-indigo-300"
                        >
                          {evt}
                        </span>
                      ))}
                    </div>
                    <p className="pt-1 font-mono text-[11px] text-slate-500">
                      Secret: {ep.signingSecret.slice(0, 18)}... · Max retries: {ep.maxRetries}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteEndpoint(ep.id)}
                    className="self-start rounded-lg border border-rose-500/30 p-2 text-rose-400 hover:bg-rose-500/10"
                    title="Delete endpoint"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dispatch Test Event Tab */}
        {activeTab === 'dispatch' && (
          <form
            onSubmit={handleDispatchTest}
            className="max-w-2xl space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6"
          >
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold">Dispatch Test Webhook Event</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Event Type</label>
                <input
                  type="text"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Idempotency Key (Optional)
                </label>
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  placeholder="idem_ord_101"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">JSON Payload</label>
              <textarea
                rows={6}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5" /> Enqueue &amp; Dispatch
            </button>
          </form>
        )}

        {/* API Keys Tab */}
        {activeTab === 'keys' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateKey}
              className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-indigo-400" />
                <h2 className="text-sm font-semibold">Generate API Key</h2>
              </div>
              <input
                type="text"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Key label"
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
              />
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Rate Limit (requests / min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={10000}
                  value={keyRateLimit}
                  onChange={(e) => setKeyRateLimit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold hover:bg-indigo-500"
              >
                Create Scoped Key
              </button>

              {newRawKey && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                  <p className="font-semibold text-emerald-300">Copy your new API key:</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-emerald-100">
                    {newRawKey}
                  </p>
                </div>
              )}
            </form>

            <div className="space-y-3 lg:col-span-2">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4"
                >
                  <div>
                    <p className="text-sm font-medium">{k.name}</p>
                    <p className="font-mono text-xs text-slate-400">
                      {k.keyPrefix}•••••••• · {k.rateLimitPerMin} req/min ·{' '}
                      {k.isActive ? 'Active' : 'Revoked'}
                    </p>
                  </div>
                  {k.isActive && (
                    <button
                      onClick={() => handleRevokeKey(k.id)}
                      className="rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  accent = 'text-slate-100',
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <p className={`mt-2 text-2xl font-bold ${accent}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: DeliveryAttempt['status'] }) {
  const styles: Record<DeliveryAttempt['status'], string> = {
    DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    RETRYING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    DEAD_LETTER: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    PENDING: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  };
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}
