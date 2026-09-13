import { Redis } from 'ioredis';
import { config } from './config.js';

export const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 3 });

const TASKS_LIST_KEY = 'cache:tasks:list';

export async function getCachedTasks(): Promise<string | null> {
  return redis.get(TASKS_LIST_KEY);
}

export async function setCachedTasks(payload: string): Promise<void> {
  await redis.set(TASKS_LIST_KEY, payload, 'EX', config.cacheTtlSeconds);
}

export async function invalidateTasksCache(): Promise<void> {
  await redis.del(TASKS_LIST_KEY);
}
