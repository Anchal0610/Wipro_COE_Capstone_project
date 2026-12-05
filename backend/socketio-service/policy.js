import { timingSafeEqual } from "node:crypto";

export const userRoom = (id) => `user:${id}`;

export function validUserId(value) {
  return /^[1-9]\d{0,18}$/.test(String(value));
}

export function trusted(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
