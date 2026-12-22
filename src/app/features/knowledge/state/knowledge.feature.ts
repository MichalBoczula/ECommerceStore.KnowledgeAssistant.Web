import { createFeature, createReducer, on } from '@ngrx/store';
import { Answer } from '../domain/model/answer';
import { Catalog, Conversation } from '../domain/model/catalog';
import { KnowledgeActions as A } from './knowledge.actions';

export interface KnowledgeState {
  catalog: Catalog | null;
  snapshotId: string;
  service: string;
  question: string;
  askedQuestion: string;
  loading: boolean;
  error: string;
  answer: Answer | null;
  conversation: Conversation | null;
}
const initialState: KnowledgeState = {
  catalog: null,
  snapshotId: '',
  service: 'products',
  question: '',
  askedQuestion: '',
  loading: false,
  error: '',
  answer: null,
  conversation: null,
};
export const knowledgeFeature = createFeature({
  name: 'knowledge',
  reducer: createReducer(
    initialState,
    on(A.loadCatalog, (s) => ({
      ...s,
      catalog: null,
      answer: null,
      conversation: null,
      loading: false,
      error: '',
    })),
    on(A.catalogLoaded, (s, { catalog }) => ({
      ...s,
      catalog,
      snapshotId: catalog.snapshots[0].id,
      service: catalog.snapshots[0].services[0] ?? 'products',
    })),
    on(A.catalogFailed, A.queryFailed, (s, { error }) => ({ ...s, error, loading: false })),
    on(A.serviceChanged, (s, { service }) => ({
      ...s,
      service,
      answer: null,
      conversation: null,
      loading: false,
      error: '',
    })),
    on(A.snapshotChanged, (s, { snapshotId }) => {
      const services = s.catalog?.snapshots.find((v) => v.id === snapshotId)?.services ?? [];
      return {
        ...s,
        snapshotId,
        service:
          services.includes(s.service) || (s.service === 'all' && services.length > 0)
            ? s.service
            : (services[0] ?? 'products'),
        answer: null,
        conversation: null,
        loading: false,
        error: '',
      };
    }),
    on(A.questionChanged, (s, { question }) => ({ ...s, question })),
    on(A.newConversation, (s) => ({
      ...s,
      question: '',
      askedQuestion: '',
      answer: null,
      conversation: null,
      error: '',
      loading: false,
    })),
    on(A.ask, A.chooseOperation, (s) => ({
      ...s,
      answer: null,
      loading: true,
      error: '',
      askedQuestion: s.question.trim(),
    })),
    on(A.answered, (s, { answer }) => ({
      ...s,
      answer,
      conversation: answer.conversation ?? null,
      loading: false,
    })),
  ),
});
