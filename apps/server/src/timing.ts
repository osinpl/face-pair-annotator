export class OperationTimeoutError extends Error {
  readonly label: string;

  constructor(label: string, ms: number) {
    super(`Operacja przekroczyla limit czasu (${ms}ms): ${label}`);
    this.name = 'OperationTimeoutError';
    this.label = label;
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OperationTimeoutError(label, ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
