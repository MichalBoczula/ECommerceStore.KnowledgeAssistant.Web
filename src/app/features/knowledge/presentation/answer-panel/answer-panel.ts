import { answerParts, AnswerPart, requestedPart } from './answer-parts';
import { serviceLabel } from '../../domain/model/catalog';
import { ScenarioViewer } from '../scenario-viewer/scenario-viewer';
import {
  Component,
  ElementRef,
  Input,
  output,
  OnChanges,
  SimpleChanges,
  QueryList,
  signal,
  ViewChild,
  ViewChildren,
} from '@angular/core';
import { Answer, Section } from '../../domain/model/answer';
import { ContractViewer } from '../contract-viewer/contract-viewer';
import { CitationSelection, SourceCitations } from '../source-citations/source-citations';

let nextPanel = 0;

export function liveDocsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

@Component({
  selector: 'ka-answer-panel',
  imports: [ContractViewer, SourceCitations, ScenarioViewer],
  templateUrl: './answer-panel.html',
  styleUrl: './answer-panel.scss',
})
export class AnswerPanel implements OnChanges {
  @Input({ required: true }) answer!: Answer;
  @Input() question = '';
  @Input() questionChanged = false;
  readonly operationChosen = output<string>();
  readonly serviceLabel = serviceLabel;
  @ViewChild('sourcePanel') private sourcePanel?: ElementRef<HTMLDetailsElement>;
  @ViewChildren('sourceCard') private cards!: QueryList<ElementRef<HTMLElement>>;
  @ViewChildren('answerSection') private sections!: QueryList<ElementRef<HTMLDetailsElement>>;
  readonly id = `answer-${++nextPanel}`;
  readonly selectedSource = signal<string | null>(null);
  readonly liveDocsUrl = liveDocsUrl;
  private citationTrigger?: HTMLElement;

  edgesFor(section: Section) {
    return (
      this.answer.dependencyEdges?.filter(
        (edge) =>
          edge.sourceIds.length > 0 && edge.sourceIds.every((id) => section.sourceIds.includes(id)),
      ) ?? []
    );
  }
  serviceFor(section: Section) {
    const names = this.answer.sources
      .filter((source) => section.sourceIds.includes(source.id))
      .map((source) => serviceLabel(source.service));
    return [...new Set(names)].join(' · ');
  }
  @ViewChild('partStatus') private partStatus?: ElementRef<HTMLElement>;
  parts: AnswerPart[] = [];
  readonly page = signal(1);
  readonly pageError = signal('');
  ngOnChanges(changes: SimpleChanges) {
    if (!changes['answer']) return;
    this.parts = answerParts(this.answer.sections);
    this.page.set(1);
    this.pageError.set('');
    this.resetSelection();
  }
  navigate(text: string): boolean {
    if (this.parts.length < 2) return false;
    const target = requestedPart(text, this.page());
    if (target === undefined) return false;
    this.showPart(target);
    return true;
  }
  showPart(target: number) {
    const valid = Number.isInteger(target) && target >= 1 && target <= this.parts.length;
    this.pageError.set(valid ? '' : 'Choose a part from 1 to ' + this.parts.length + '.');
    if (valid && target !== this.page()) {
      this.page.set(target);
      this.resetSelection();
    }
    this.partStatus?.nativeElement.focus({ preventScroll: true });
    this.partStatus?.nativeElement.scrollIntoView?.({ block: 'start' });
  }
  private resetSelection() {
    this.selectedSource.set(null);
    this.citationTrigger = undefined;
    if (this.sourcePanel) this.sourcePanel.nativeElement.open = false;
    this.setSectionsOpen(true);
  }
  setSectionsOpen(open: boolean) {
    this.sections?.forEach((section) => (section.nativeElement.open = open));
  }
  showSource(selection: CitationSelection) {
    const card = this.cards.find(
      (item) => item.nativeElement.dataset['sourceId'] === selection.id,
    )?.nativeElement;
    if (!card || !this.sourcePanel) return;
    this.citationTrigger = selection.trigger;
    this.sourcePanel.nativeElement.open = true;
    this.selectedSource.set(selection.id);
    card.focus({ preventScroll: true });
    card.scrollIntoView?.({ block: 'start' });
  }
  returnToCitation() {
    if (this.citationTrigger?.isConnected) {
      this.citationTrigger.focus({ preventScroll: true });
      this.citationTrigger.scrollIntoView?.({ block: 'center' });
    }
  }
  statusLabel() {
    if (this.answer.clarificationOptions?.length) return 'Choose an operation';
    return this.answer.status === 'answered'
      ? 'Answer ready'
      : this.answer.status === 'partial'
        ? 'Partial answer'
        : 'No matching evidence';
  }
  sectionLabel(section: Section) {
    if (section.type === 'scenario')
      return section.executionStatus ? 'Observed execution' : 'Expected behavior';
    return {
      explanation: 'Explanation',
      validation: 'Validation rules',
      api_contract: 'API contract',
    }[section.type];
  }
}
