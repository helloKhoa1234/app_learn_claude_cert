import type {Question} from './study';

export function plainText(value: string) {
  return value.replace(/\r\n/g, '\n').replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1').replace(/\*\*|`/g, '').trim();
}
export function brief(value: string, limit = 2) {
  const clean = plainText(value).replace(/^\s*(?:Correct[.!:]\s*|(?:The )?correct answer is [A-H][.:]?\s*)/i, '').replace(/\s*\([A-H](?:\s*(?:,|and|or)\s*[A-H])*\)/g, '').replace(/\s+/g, ' ').trim();
  // Keep complete sentences, including qualifiers/negations; do not slice text mid-rule.
  return [...new Intl.Segmenter('en', {granularity: 'sentence'}).segment(clean)].slice(0, limit).map(part => part.segment.trim()).join(' ');
}
export function parseExplanation(q: Question) {
  const text = plainText(q.explanation);
  const headers = [...text.matchAll(/^(?:Option\s+([A-H])(?:\s*\([^)]*\))?\s*:?|([A-H])\s*\((?:correct|wrong|incorrect)\)\s*:|([A-H]):)[ \t]*/gm)];
  const options: Record<string, string> = {};
  headers.forEach((header, index) => {options[header[1] || header[2] || header[3]] = text.slice(header.index! + header[0].length, headers[index + 1]?.index ?? text.length).trim();});
  const intro = text.slice(0, headers[0]?.index ?? text.length).trim();
  const rationale = intro || q.answerIds.map(id => options[id]).filter(Boolean).join('\n\n');
  return {rationale: rationale || q.answerIds.map(id => q.options.find(option => option.id === id)?.text || '').join(' '), options};
}
export function buildQuestionHelp(q: Question, chosen: string[] = []) {
  const parsed = parseExplanation(q);
  const correct = q.options.filter(option => q.answerIds.includes(option.id));
  const summary = brief(parsed.rationale, q.answerIds.length > 1 ? 3 : 2);
  const wrongSelected = q.options.filter(option => chosen.includes(option.id) && !q.answerIds.includes(option.id));
  const wrongExplained = wrongSelected.filter(option => parsed.options[option.id]);
  const distractor = wrongExplained[0] || q.options.find(option => !q.answerIds.includes(option.id) && parsed.options[option.id]);
  return {
    // Both languages render these same source-derived blocks; translate only at display time.
    rationale: summary,
    answers: correct.map(option => ({id: option.id, text: plainText(option.text)})),
    trap: distractor ? {id: distractor.id, text: brief(parsed.options[distractor.id], 2), selected: chosen.includes(distractor.id)} : null,
  };
}

export function canShowQuestionHelp(answerIds: string[], chosen: string[]) {
  return chosen.length === answerIds.length && new Set(chosen).size === chosen.length;
}
