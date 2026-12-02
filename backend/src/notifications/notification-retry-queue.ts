export class NotificationRetryQueue {
  private readonly pendingIds: string[] = [];
  private readonly knownIds = new Set<string>();

  get pendingCount(): number {
    return this.pendingIds.length;
  }

  enqueue(id: string): void {
    if (!this.knownIds.has(id)) {
      this.knownIds.add(id);
      this.pendingIds.push(id);
    }
  }

  enqueueMany(ids: readonly string[]): void {
    ids.forEach((id) => this.enqueue(id));
  }

  peekBatch(limit = 50): string[] {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new RangeError("El tamaño del lote de reintentos debe estar entre 1 y 500.");
    }
    return this.pendingIds.slice(0, limit);
  }

  acknowledge(ids: readonly string[]): void {
    const acknowledgedIds = new Set(ids);
    for (let index = this.pendingIds.length - 1; index >= 0; index -= 1) {
      if (acknowledgedIds.has(this.pendingIds[index])) {
        this.knownIds.delete(this.pendingIds[index]);
        this.pendingIds.splice(index, 1);
      }
    }
  }
}
