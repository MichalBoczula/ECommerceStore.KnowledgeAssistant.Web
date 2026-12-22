export interface Snapshot {
  id: string;
  version: string;
  isDemo: boolean;
  services: string[];
}
export interface Catalog {
  schemaVersion: 1;
  snapshots: Snapshot[];
  answerMode: 'evidence' | 'model';
  retrievalMode: 'local_keyword' | 'azure_hybrid';
}
export interface Conversation {
  snapshotId: string;
  service: string;
  topic: string;
  lastQuestion: string;
  operationSourceIds: string[];
}
export interface KnowledgeQuery {
  conversation?: Conversation;
  operationSourceId?: string;
  question: string;
  service: 'products' | 'users' | 'invoices' | 'payments' | 'all';
  snapshotId: string;
}

export function serviceLabel(value: string) {
  return (
    (
      {
        all: 'All services',
        products: 'Products',
        users: 'Users',
        invoices: 'Orders / Invoices',
        payments: 'Payments',
      } as Record<string, string>
    )[value] ?? value
  );
}
