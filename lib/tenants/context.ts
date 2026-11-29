import 'server-only';
import { cache } from 'react';
import type { TenantBrand, TenantContext, TenantPerks, TenantStatus } from '@/lib/contracts';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const withRequestCache = <Args extends unknown[], Return>(
  fn: (...args: Args) => Return,
): ((...args: Args) => Return) => (process.env.VITEST ? fn : cache(fn));

/** Raw `tenant_settings` row as returned by PostgREST (snake_case columns). */
export interface TenantSettingsRow {
  cooldown_minutes: number;
  daily_cap: number;
  reward_threshold: number;
  tag_throttle_seconds: number;
  timezone: string;
  currency: string;
  reward_label: string;
  milestone_step?: number | null;
  milestone_reward_label?: string | null;
  brand: unknown;
  perks: unknown;
}

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  status: string;
  tenant_settings: TenantSettingsRow | null;
}

const TENANT_SELECT = 'id, slug, name, status, tenant_settings(*)';

/**
 * Pure mapper from a `tenants` row with embedded `tenant_settings` to the shared TenantContext.
 * Throws when settings are missing: every tenant is created with a settings row.
 */
export function mapTenantRow(row: TenantRow): TenantContext {
  const settings = row.tenant_settings;
  if (!settings) {
    throw new Error('tenant settings missing');
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status as TenantStatus,
    settings: {
      cooldownMinutes: settings.cooldown_minutes,
      dailyCap: settings.daily_cap,
      rewardThreshold: settings.reward_threshold,
      tagThrottleSeconds: settings.tag_throttle_seconds,
      timezone: settings.timezone,
      currency: settings.currency,
      rewardLabel: settings.reward_label,
      milestoneStep: settings.milestone_step ?? null,
      milestoneRewardLabel: settings.milestone_reward_label ?? null,
      brand: (settings.brand ?? {}) as TenantBrand,
      perks: (settings.perks ?? {}) as TenantPerks,
    },
  };
}

const TENANT_CACHE_TTL_MS = 5_000;
const tenantSlugCache = new Map<
  string,
  { value: TenantContext | null; expiresAt: number; inFlight?: Promise<TenantContext | null> }
>();
const tenantIdCache = new Map<
  string,
  { value: TenantContext | null; expiresAt: number; inFlight?: Promise<TenantContext | null> }
>();

export function invalidateTenantCache(): void {
  tenantSlugCache.clear();
  tenantIdCache.clear();
}

async function fetchTenantBySlugFromDb(normalizedSlug: string): Promise<TenantContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('tenants')
    .select(TENANT_SELECT)
    .eq('slug', normalizedSlug)
    .maybeSingle();

  if (error) {
    throw new Error(`tenant lookup failed: ${error.message}`);
  }
  return data ? mapTenantRow(data as unknown as TenantRow) : null;
}

async function fetchTenantByIdFromDb(id: string): Promise<TenantContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('tenants')
    .select(TENANT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`tenant lookup failed: ${error.message}`);
  }
  return data ? mapTenantRow(data as unknown as TenantRow) : null;
}

/** Public read (RLS allows anon/authenticated SELECT) of a tenant and its settings by slug. */
const loadTenantBySlugNormalized = withRequestCache(
  async (normalizedSlug: string): Promise<TenantContext | null> => {
    if (process.env.VITEST) {
      return fetchTenantBySlugFromDb(normalizedSlug);
    }
    const now = Date.now();
    const cached = tenantSlugCache.get(normalizedSlug);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    if (cached?.inFlight) {
      return cached.inFlight;
    }
    const promise = fetchTenantBySlugFromDb(normalizedSlug)
      .then((value) => {
        const expiresAt = Date.now() + TENANT_CACHE_TTL_MS;
        tenantSlugCache.set(normalizedSlug, { value, expiresAt });
        if (value) {
          tenantIdCache.set(value.id, { value, expiresAt });
        }
        return value;
      })
      .catch((err) => {
        tenantSlugCache.delete(normalizedSlug);
        throw err;
      });
    tenantSlugCache.set(normalizedSlug, {
      value: cached?.value ?? null,
      expiresAt: 0,
      inFlight: promise,
    });
    return promise;
  },
);

export async function getTenantBySlug(slug: string): Promise<TenantContext | null> {
  return loadTenantBySlugNormalized(slug.trim().toLowerCase());
}

/** Public read of a tenant and its settings by id. */
export const getTenantById = withRequestCache(
  async (id: string): Promise<TenantContext | null> => {
    if (process.env.VITEST) {
      return fetchTenantByIdFromDb(id);
    }
    const now = Date.now();
    const cached = tenantIdCache.get(id);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    if (cached?.inFlight) {
      return cached.inFlight;
    }
    const promise = fetchTenantByIdFromDb(id)
      .then((value) => {
        const expiresAt = Date.now() + TENANT_CACHE_TTL_MS;
        tenantIdCache.set(id, { value, expiresAt });
        if (value) {
          tenantSlugCache.set(value.slug, { value, expiresAt });
        }
        return value;
      })
      .catch((err) => {
        tenantIdCache.delete(id);
        throw err;
      });
    tenantIdCache.set(id, {
      value: cached?.value ?? null,
      expiresAt: 0,
      inFlight: promise,
    });
    return promise;
  },
);

/**
 * Normalizes a host string by stripping any port while safely preserving bracketed IPv6 addresses
 * (e.g. `[::1]:3000` -> `[::1]`, `127.0.0.1:3000` -> `127.0.0.1`, `example.com:443` -> `example.com`).
 */
export function normalizeHost(host: string | null): string | null {
  if (!host) {
    return null;
  }
  const trimmed = host.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(`http://${trimmed}`);
    return parsed.hostname.toLowerCase() || null;
  } catch {
    const bracketMatch = trimmed.match(/^(\[[^\]]+\])/);
    if (bracketMatch && bracketMatch[1]) {
      return bracketMatch[1].toLowerCase();
    }
    const hostPortMatch = trimmed.match(/^([^:]+)/);
    if (hostPortMatch && hostPortMatch[1]) {
      return hostPortMatch[1].trim().toLowerCase() || null;
    }
    return trimmed.toLowerCase();
  }
}

/** Resolves a custom domain (port ignored, case-insensitive) to its tenant slug, or null. */
export async function getTenantSlugForHost(host: string | null): Promise<string | null> {
  const normalizedHost = normalizeHost(host);
  if (!normalizedHost) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('tenant_domains')
    .select('tenants(slug)')
    .eq('host', normalizedHost)
    .maybeSingle();

  if (error) {
    throw new Error(`tenant domain lookup failed: ${error.message}`);
  }
  const row = data as unknown as { tenants: { slug: string } | null } | null;
  return row?.tenants?.slug ?? null;
}
