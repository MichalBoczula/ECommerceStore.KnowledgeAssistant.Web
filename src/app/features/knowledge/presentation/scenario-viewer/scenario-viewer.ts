import { Component, Input } from '@angular/core';
import { JsonViewer } from '../../../../shared/presentation/json-viewer/json-viewer';
import { ScenarioSection } from '../../domain/model/answer';

@Component({
  selector: 'ka-scenario-viewer',
  imports: [JsonViewer],
  templateUrl: './scenario-viewer.html',
  styleUrl: './scenario-viewer.scss',
})
export class ScenarioViewer {
  @Input({ required: true }) section!: ScenarioSection;

  indent(depth = 0) {
    return Math.max(0, Math.min(4, depth)) * 14;
  }

  duration(ms: number) {
    return ms < 1000 ? ms + ' ms' : Number((ms / 1000).toFixed(3)) + ' s';
  }
}
