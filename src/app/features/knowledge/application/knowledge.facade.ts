import { computed, inject, Injectable } from '@angular/core';
import { followUps } from './follow-ups';
import { Store } from '@ngrx/store';
import { KnowledgeActions as A } from '../state/knowledge.actions';
import { knowledgeFeature as F } from '../state/knowledge.feature';

@Injectable()
export class KnowledgeFacade {
  private readonly store = inject(Store);
  readonly catalog = this.store.selectSignal(F.selectCatalog);
  readonly snapshotId = this.store.selectSignal(F.selectSnapshotId);
  readonly service = this.store.selectSignal(F.selectService);
  readonly question = this.store.selectSignal(F.selectQuestion);
  readonly askedQuestion = this.store.selectSignal(F.selectAskedQuestion);
  readonly loading = this.store.selectSignal(F.selectLoading);
  readonly error = this.store.selectSignal(F.selectError);
  readonly conversation = this.store.selectSignal(F.selectConversation);
  newConversation() {
    this.store.dispatch(A.newConversation());
  }
  readonly answer = this.store.selectSignal(F.selectAnswer);
  readonly suggestions = computed(() => {
    const answer = this.answer();
    const draft = this.question().trim();
    if (
      !answer ||
      this.loading() ||
      answer.service !== this.service() ||
      answer.snapshotId !== this.snapshotId() ||
      (draft && draft !== this.askedQuestion())
    )
      return null;
    return followUps(answer, this.askedQuestion());
  });
  askSuggested(question: string) {
    if (!this.suggestions()?.questions.includes(question)) return;
    this.setQuestion(question);
    this.ask();
  }
  readonly currentSnapshot = computed(() =>
    this.catalog()?.snapshots.find((s) => s.id === this.snapshotId()),
  );
  readonly canAsk = computed(
    () =>
      this.question().trim().length >= 3 &&
      this.question().trim().length <= 4000 &&
      !!this.currentSnapshot()?.services.some(
        (s) => this.service() === 'all' || s === this.service(),
      ) &&
      !this.loading(),
  );
  loadCatalog() {
    this.store.dispatch(A.loadCatalog());
  }
  changeService(service: string) {
    this.store.dispatch(A.serviceChanged({ service }));
  }
  changeSnapshot(snapshotId: string) {
    this.store.dispatch(A.snapshotChanged({ snapshotId }));
  }
  setQuestion(question: string) {
    this.store.dispatch(A.questionChanged({ question }));
  }
  chooseOperation(operationSourceId: string) {
    if (
      this.canAsk() &&
      this.askedQuestion() === this.question().trim() &&
      this.answer()?.clarificationOptions?.some((option) => option.sourceId === operationSourceId)
    ) {
      this.store.dispatch(A.chooseOperation({ operationSourceId }));
    }
  }
  ask() {
    if (this.canAsk()) this.store.dispatch(A.ask());
  }
}
