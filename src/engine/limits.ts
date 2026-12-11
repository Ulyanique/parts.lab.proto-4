/** Runtime limits also apply to values computed by catalog expressions. */
export function boundedInteger(value: number, label: string, max: number, min = 1): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${label}: требуется целое число от ${min} до ${max}`);
  }
  return value;
}
