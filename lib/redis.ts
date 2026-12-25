// Modified for CyntrolX Docs (2026-11-14): self-hosted Redis via ioredis, and
// a first-party rate limiter. This file keeps the import path core uses.
import { redis } from "@/cx/redis";

export { redis };
export const lockerRedisClient = redis;
export { ratelimit } from "@/cx/ratelimit";
