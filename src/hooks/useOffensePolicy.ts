import { useEffect, useState } from 'react';
import { apiService } from '../services/api';
import {
  DEFAULT_OFFENSE_POLICY,
  normalizeOffensePolicy,
  type OffensePolicy,
} from '../utils/offensePolicy';

const CACHE_TTL_MS = 60_000;
let cache: { policy: OffensePolicy; at: number } | null = null;

export function primeOffensePolicy(policy: OffensePolicy): void {
  cache = { policy, at: Date.now() };
}

export function invalidateOffensePolicyCache(): void {
  cache = null;
}

export function useOffensePolicy(): OffensePolicy {
  const [policy, setPolicy] = useState<OffensePolicy>(cache?.policy ?? DEFAULT_OFFENSE_POLICY);

  useEffect(() => {
    let cancelled = false;
    if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
      setPolicy(cache.policy);
      return () => {
        cancelled = true;
      };
    }

    apiService
      .getOffensePolicy()
      .then((raw) => {
        const normalized = normalizeOffensePolicy(raw);
        if (!normalized || cancelled) return;
        cache = { policy: normalized, at: Date.now() };
        setPolicy(normalized);
      })
      .catch(() => {
        if (!cancelled) setPolicy(cache?.policy ?? DEFAULT_OFFENSE_POLICY);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return policy;
}
