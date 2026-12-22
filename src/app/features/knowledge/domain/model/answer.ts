export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export interface Source {
  id: string;
  service: string;
  snapshotId: string;
  path: string;
  commitSha: string;
  bundleSha256: string;
  title: string;
  url?: string | null;
}
export interface Rule {
  field: string;
  description: string;
  sourceIds: string[];
}
interface SectionBase {
  title: string;
  sourceIds: string[];
}
export interface ExplanationSection extends SectionBase {
  type: 'explanation';
  content: string;
}
export interface ValidationSection extends SectionBase {
  type: 'validation';
  rules: Rule[];
}
export interface ContractSection extends SectionBase {
  type: 'api_contract';
  method: string;
  path: string;
  operationId: string;
  mediaType: string;
  description?: string;
  responses?: Record<string, JsonValue>;
  parameters?: JsonValue[];
  requestSchema: Record<string, JsonValue>;
  referenceSchemas: Record<string, JsonValue>;
  exampleRequest: JsonValue;
  exampleOrigin: 'openapi' | 'generated' | 'unavailable';
  exampleSchemaValid: boolean | null;
}
export interface ObservedResponse {
  operationId: string;
  executionId: string;
  attachment: string;
  sha256: string;
  statusCode: number;
  mediaType: string;
  redacted: boolean;
  body: JsonValue;
}
export interface ScenarioStep {
  text: string;
  keyword?: string | null;
  status?: string | null;
  durationMs?: number | null;
  depth?: number;
  rows?: string[][];
  docString?: string | null;
}
export interface ScenarioSection extends SectionBase {
  type: 'scenario';
  content: string;
  executionStatus?: string | null;
  durationMs?: number | null;
  steps?: ScenarioStep[];
  observedResponse?: ObservedResponse;
}
export type Section = ExplanationSection | ValidationSection | ContractSection | ScenarioSection;
export interface DependencyEdge {
  caller: string;
  provider: string;
  method: string;
  path: string;
  operationId: string;
  sourceIds: string[];
}
export interface Answer {
  conversation?: import('./catalog').Conversation;
  subquestions?: { service: string; question: string }[];
  clarificationOptions?: {
    service: string;
    sourceId: string;
    method: string;
    path: string;
    operationId: string;
  }[];
  dependencyEdges?: DependencyEdge[];
  schemaVersion: 1;
  requestId: string;
  snapshotId: string;
  service: string;
  status: 'answered' | 'partial' | 'not_found';
  answerMode: 'evidence' | 'model';
  retrievalMode: 'local_keyword' | 'azure_hybrid' | 'dependency_graph';
  isDemo: boolean;
  sections: Section[];
  sources: Source[];
  limitations: string[];
}
