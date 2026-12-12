import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brief, buildQuestionHelp, canShowQuestionHelp, parseExplanation} from '../lib/question-help.ts';
const bank = JSON.parse(readFileSync(new URL('../public/data/questions.json', import.meta.url)));
const get = id => bank.find(q => q.id === id);

test('all questions have a specific explanation and preserve the complete correct-answer set', () => {
  for (const q of bank) {
    const help = buildQuestionHelp(q);
    assert.ok(help.rationale.trim(), q.id);
    assert.notEqual(help.rationale, q.domain);
    assert.ok(help.rationale.length <= 2000, q.id);
    assert.deepEqual(help.answers.map(a => a.id).sort(), [...q.answerIds].sort(), q.id);
    assert.ok(help.answers.map(a => a.text).join('\n\n').length <= 2000, q.id);
    assert.doesNotMatch(help.rationale, /\(wrong\):|\*\*Option/);
    if (help.trap?.id) assert.ok(!q.answerIds.includes(help.trap.id));
  }
});
test('per-option source format selects D explanation, not the first wrong option A', () => {
  const q = get('alexio-cassani-d2-2.2-001');
  const parsed = parseExplanation(q);
  assert.match(parsed.rationale, /Both symptoms/);
  assert.doesNotMatch(parsed.rationale, /unfollowable/);
  const help = buildQuestionHelp(q, ['A']);
  assert.equal(help.trap.id, 'A');
  assert.equal(help.trap.selected, true);
  assert.match(help.trap.text, /unfollowable/);
  assert.equal(help.rationale, brief(parsed.rationale));
});
test('source intro is separated from option explanations; selected wrong answer stays distinct', () => {
  const q = get('team-json-CCDV-F-F1-Q013');
  const help = buildQuestionHelp(q, ['D']);
  assert.match(help.rationale, /assistant with tool_use/);
  assert.equal(help.trap.id, 'D');
  assert.match(help.trap.text, /inventing a new id/);
  assert.doesNotMatch(help.rationale, /inventing a new id/);
  assert.equal(help.rationale, brief(parseExplanation(q).rationale));
});
test('a concept mentioned only by a distractor or category cannot supply the principle', () => {
  const q = {id:'test', domain:'Prompt caching', stem:'Should we use MCP?', options:[{id:'A',text:'Ask the owner to clarify the missing requirement.'},{id:'B',text:'Use prompt caching and MCP.'}], answerIds:['A'], explanation:'Clarification resolves the missing requirement. Prompt caching (B) does not.'};
  const help = buildQuestionHelp(q, ['B']);
  assert.match(help.rationale, /Clarification resolves/);
  assert.equal(help.trap, null);
});
test('backoff explanations never add a separate Vietnamese principle or jitter absent from the source', () => {
  const q = get('amey-developer-foundations-practice-14');
  const help = buildQuestionHelp(q, ['A']);
  assert.deepEqual(help, {
    rationale: brief(q.explanation),
    answers: [{id: 'C', text: q.options.find(option => option.id === 'C').text}],
    trap: null,
  });
  assert.doesNotMatch(JSON.stringify(help), /jitter/i);
});
test('multi-answer reasoning and full sentences keep all constraints and negation', () => {
  const help = buildQuestionHelp(get('preporato-ccdv-p-004'), ['A','B']);
  assert.deepEqual(help.answers.map(a => a.id), ['A','B']);
  assert.match(help.rationale, /cached prefix/);
  assert.match(help.rationale, /deferred loading/);
  assert.equal(brief('Do not retry permission failures. Retry temporary errors with limits. Third sentence.'), 'Do not retry permission failures. Retry temporary errors with limits.');
});
test('help requires a complete selection and does not test whether the selection is correct', () => {
  assert.equal(canShowQuestionHelp(['A'], []), false);
  assert.equal(canShowQuestionHelp(['A'], ['D']), true);
  assert.equal(canShowQuestionHelp(['A','B'], ['A']), false);
  assert.equal(canShowQuestionHelp(['A','B'], ['A','D']), true);
  assert.equal(canShowQuestionHelp(['A','B'], ['A','A']), false);
  assert.equal(canShowQuestionHelp(['A','B'], ['A','B','C']), false);
});
