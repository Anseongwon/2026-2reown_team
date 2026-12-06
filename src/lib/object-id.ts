export function isObjectIdString(value: unknown): value is string {
  return typeof value === "string" && value.length === 24 && !/[^0-9a-f]/.test(value);
}
