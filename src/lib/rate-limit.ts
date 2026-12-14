/**
 * Giới hạn tần suất đăng nhập sai trong bộ nhớ (phù hợp mô hình MVP chạy một tiến trình máy chủ).
 * Lưu ý: Khi triển khai đa tiến trình/nhiều nút máy chủ cần chuyển sang bộ lưu trữ dùng chung (ví dụ Redis).
 */

interface AttemptBucket {
  count: number;
  windowStart: number;
}

const WINDOW_MS = 5 * 60 * 1000; // 5 phút
const MAX_FAILED_ATTEMPTS = 5;

const globalForRateLimit = globalThis as unknown as {
  loginAttemptStore?: Map<string, AttemptBucket>;
};

const store =
  globalForRateLimit.loginAttemptStore ?? new Map<string, AttemptBucket>();
if (!globalForRateLimit.loginAttemptStore) {
  globalForRateLimit.loginAttemptStore = store;
}

function getBucket(key: string, now: number): AttemptBucket | null {
  const existing = store.get(key);
  if (!existing) return null;
  if (now - existing.windowStart >= WINDOW_MS) {
    store.delete(key);
    return null;
  }
  return existing;
}

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const bucket = getBucket(key, now);
  if (!bucket || bucket.count < MAX_FAILED_ATTEMPTS) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const remainingMs = WINDOW_MS - (now - bucket.windowStart);
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
  };
}

export function recordLoginFailure(key: string): number {
  const now = Date.now();
  const bucket = getBucket(key, now);
  if (!bucket) {
    store.set(key, { count: 1, windowStart: now });
    return 1;
  }
  bucket.count += 1;
  store.set(key, bucket);
  return bucket.count;
}

export function clearLoginFailures(key: string): void {
  store.delete(key);
}
