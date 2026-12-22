import { isUntypedNode } from '@microsoft/kiota-abstractions';
import type * as Api from '../../../../shared/infrastructure/api-clients/knowledge/models';
import { Answer, JsonValue, Section } from '../../domain/model/answer';
import { Catalog } from '../../domain/model/catalog';
import { KnowledgeError } from '../../domain/model/knowledge-error';

function invalid(): never {
  throw new KnowledgeError('invalid_response');
}
function text(value: unknown): string {
  return typeof value === 'string' ? value : invalid();
}
function bool(value: unknown): boolean {
  return typeof value === 'boolean' ? value : invalid();
}
function strings(value: unknown): string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : invalid();
}
function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  return allowed.includes(value as T) ? (value as T) : invalid();
}
function json(value: unknown): JsonValue {
  if (isUntypedNode(value)) return json(value.getValue());
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(json);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, json(child)]));
  }
  return invalid();
}
function milliseconds(value: unknown): number | null {
  if (value == null) return null;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : invalid();
}
function section(dto: Api.AnswerSection): Section {
  const common = { title: text(dto.title), sourceIds: strings(dto.sourceIds) };
  switch (dto.type) {
    case 'explanation':
      return {
        ...common,
        type: 'explanation',
        content: text((dto as Api.ExplanationSection).content),
      };
    case 'scenario': {
      const s = dto as Api.ScenarioSection;
      // Kiota materializes a JSON null object as an empty parsable.
      const response =
        s.observedResponse && Object.keys(s.observedResponse).length
          ? s.observedResponse
          : undefined;
      if (
        response &&
        (!s.executionStatus ||
          typeof response.statusCode !== 'number' ||
          !Number.isInteger(response.statusCode) ||
          response.statusCode < 100 ||
          response.statusCode > 599)
      )
        invalid();
      return {
        ...common,
        type: 'scenario',
        content: text(s.content),
        executionStatus: s.executionStatus ?? null,
        ...(s.executionStatus &&
          s.durationMs != null && { durationMs: milliseconds(s.durationMs) }),
        ...(s.steps && {
          steps: s.steps.map((step) => ({
            text: text(step.text),
            keyword: step.keyword ?? null,
            status: s.executionStatus ? (step.status ?? null) : null,
            durationMs: s.executionStatus ? milliseconds(step.durationMs) : null,
            depth: step.depth ?? 0,
            rows: (step.rows ?? []).map((row) => strings(row.cells)),
            docString: step.docString ?? null,
          })),
        }),
        ...(response && {
          observedResponse: {
            operationId: text(response.operationId),
            executionId: text(response.executionId),
            attachment: text(response.attachment),
            sha256: text(response.sha256),
            statusCode: response.statusCode!,
            mediaType: text(response.mediaType),
            redacted: bool(response.redacted),
            body: response.body == null ? null : json(response.body),
          },
        }),
      };
    }
    case 'validation': {
      const s = dto as Api.ValidationSection;
      if (!s.rules) return invalid();
      return {
        ...common,
        type: 'validation',
        rules: s.rules.map((r) => ({
          field: text(r.field),
          description: text(r.description),
          sourceIds: strings(r.sourceIds),
        })),
      };
    }
    case 'api_contract': {
      const s = dto as Api.ContractSection;
      return {
        ...common,
        type: 'api_contract',
        method: text(s.method),
        path: text(s.path),
        operationId: text(s.operationId),
        mediaType: text(s.mediaType),
        ...(s.description != null && { description: text(s.description) }),
        ...(s.responses != null && {
          responses: json(s.responses.additionalData ?? {}) as Record<string, JsonValue>,
        }),
        ...(s.parameters != null && {
          parameters: s.parameters.map((p) => json(p.additionalData ?? {})),
        }),
        requestSchema: json(s.requestSchema?.additionalData ?? {}) as Record<string, JsonValue>,
        referenceSchemas: json(s.referenceSchemas?.additionalData ?? {}) as Record<
          string,
          JsonValue
        >,
        exampleRequest: s.exampleRequest == null ? null : json(s.exampleRequest),
        exampleOrigin: choice(s.exampleOrigin, ['openapi', 'generated', 'unavailable']),
        exampleSchemaValid: s.exampleSchemaValid == null ? null : bool(s.exampleSchemaValid),
      };
    }
    default:
      return invalid();
  }
}
export function mapAnswer(dto: Api.Answer | undefined): Answer {
  if (!dto || dto.schemaVersion !== 1 || !dto.sections || !dto.sources) return invalid();
  return {
    schemaVersion: 1,
    requestId: text(dto.requestId),
    snapshotId: text(dto.snapshotId),
    service: text(dto.service),
    ...(dto.conversation
      ? {
          conversation: {
            service: dto.conversation.service === dto.service ? text(dto.service) : invalid(),
            snapshotId:
              dto.conversation.snapshotId === dto.snapshotId ? text(dto.snapshotId) : invalid(),
            topic: text(dto.conversation.topic),
            lastQuestion: text(dto.conversation.lastQuestion),
            operationSourceIds: strings(dto.conversation.operationSourceIds),
          },
        }
      : {}),
    status: choice(dto.status, ['answered', 'partial', 'not_found']),
    answerMode: choice(dto.answerMode, ['evidence', 'model']),
    retrievalMode: choice(dto.retrievalMode, ['local_keyword', 'azure_hybrid', 'dependency_graph']),
    ...(dto.subquestions?.length
      ? {
          subquestions: dto.subquestions.map((part) => ({
            service: text(part.service),
            question: text(part.question),
          })),
        }
      : {}),
    ...(dto.clarificationOptions?.length
      ? {
          clarificationOptions: dto.clarificationOptions.map((option) => {
            if (!dto.sources?.some((s) => s.id === option.sourceId && s.service === option.service))
              return invalid();
            return {
              service: text(option.service),
              sourceId: text(option.sourceId),
              method: text(option.method),
              path: text(option.path),
              operationId: text(option.operationId),
            };
          }),
        }
      : {}),
    ...(dto.dependencyEdges?.length
      ? {
          dependencyEdges: dto.dependencyEdges.map((edge) => ({
            caller: text(edge.caller),
            provider: text(edge.provider),
            method: text(edge.method),
            path: text(edge.path),
            operationId: text(edge.operationId),
            sourceIds: strings(edge.sourceIds),
          })),
        }
      : {}),
    isDemo: bool(dto.isDemo),
    sections: dto.sections.map(section),
    sources: dto.sources.map((s) => ({
      id: text(s.id),
      service: text(s.service),
      snapshotId: text(s.snapshotId),
      path: text(s.path),
      commitSha: text(s.commitSha),
      bundleSha256: text(s.bundleSha256),
      title: text(s.title),
      url: s.url ?? null,
    })),
    limitations: strings(dto.limitations),
  };
}
export function mapCatalog(dto: Api.Catalog | undefined): Catalog {
  if (!dto || dto.schemaVersion !== 1 || !dto.snapshots?.length) return invalid();
  return {
    schemaVersion: 1,
    answerMode: choice(dto.answerMode, ['evidence', 'model']),
    retrievalMode: choice(dto.retrievalMode, ['local_keyword', 'azure_hybrid']),
    snapshots: dto.snapshots.map((s) => ({
      id: text(s.id),
      version: text(s.version),
      isDemo: bool(s.isDemo),
      services: strings(s.services),
    })),
  };
}
export function mapKnowledgeError(error: unknown): KnowledgeError {
  if (error instanceof KnowledgeError) return error;
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const p = error as Api.ApiProblemDetails;
    if (typeof p.code === 'string') return new KnowledgeError(p.code, p.traceId ?? undefined);
  }
  return new KnowledgeError('unavailable');
}
