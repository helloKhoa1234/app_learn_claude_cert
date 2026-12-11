import { readFile, writeFile, mkdir, copyFile, rm, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join, basename } from 'node:path';
import {createHash} from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {additionalSources,loadAdditionalQuestions} from './additional-sources.mjs';
import {deduplicateQuestions} from './deduplicate.mjs';
import {USER_SOURCE_ID,normalizeUserQuestions,loadUserQuestions} from './user-question-source.mjs';

// Import checked-in public snapshots and explicitly supplied user files as data.
// Upstream code is never executed. --user-file validates and snapshots local JSON.
// Default: normalize the checked-in source snapshots, without network access.
// --refresh: fetch a new snapshot before normalizing; review catalog.warnings afterwards.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const content = join(root, 'content');
const sourceData = join(content, 'source-data');
const sources = [
  { id: 'preporato', name: 'Preporato', repository: 'https://github.com/preporato/claude-certification-guide', files: ['README.md', 'practice/cca-f.json', 'practice/ccao-f.json', 'practice/ccdv-f.json', 'practice/ccdv-p.json', 'practice/ccar-p.json'] },
  { id: 'amey-thakur', name: 'Amey Thakur', repository: 'https://github.com/Amey-Thakur/CLAUDE-CERTIFICATIONS', files: ['README.md', 'question-bank.json', 'guide/quiz.md', 'associate-foundations/README.md', 'developer-foundations/README.md', 'developer-professional/README.md', 'architect-foundations/README.md', 'architect-professional/README.md', 'associate-foundations/practice-questions.md'] },
];
sources.push(...additionalSources);
const certs = [
  { code: 'CCAO-F', slug: 'ccao-f', ameySlug: 'associate-foundations', title: 'Associate · Foundations', examQuestionCount: 70, effectiveFrom: '2026-12-07', version: '1.1', guide: '1794946609/Claude_Certified_Associate_-_Foundations_Exam_Guide_Updated_Dec_7.pdf' },
  { code: 'CCDV-F', slug: 'ccdv-f', ameySlug: 'developer-foundations', title: 'Developer · Foundations', examQuestionCount: 70, effectiveFrom: '2026-12-07', version: '1.1', guide: '1794946771/Claude_Certified_Developer_-_Foundations_Exam_Guide_Updated_Dec_7.pdf' },
  { code: 'CCDV-P', slug: 'ccdv-p', ameySlug: 'developer-professional', title: 'Developer · Professional', examQuestionCount: 70, effectiveFrom: '2026-11', version: '1.0', guide: '1794947325/Claude_Certified_Developer-Professional_Exam_Guide.pdf' },
  { code: 'CCAR-F', slug: 'cca-f', ameySlug: 'architect-foundations', title: 'Architect · Foundations', examQuestionCount: 60, effectiveFrom: '2026-11', version: '1.1', guide: '1794946250/Claude_Certified_Architect_-_Foundations_Exam_Guide.pdf' },
  { code: 'CCAR-P', slug: 'ccar-p', ameySlug: 'architect-professional', title: 'Architect · Professional', examQuestionCount: 70, effectiveFrom: '2026-12-07', version: '1.1', guide: '1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf' },
];
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const saveJSON = async (path, data) => { await mkdir(dirname(path), { recursive: true }); await writeFile(path, JSON.stringify(data, null, 2) + '\n'); };
const exists = async path => { try { await access(path); return true; } catch { return false; } };
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const warnings = [];
const corrections = [];

async function snapshotSource(source, existingCheckout) {
  const checkout = existingCheckout || join(content, '.fetch', source.id);
  if (!existingCheckout) {
    await rm(checkout, { recursive: true, force: true });
    await mkdir(dirname(checkout), { recursive: true });
    execFileSync('git', ['clone', '--depth', '1', source.repository + '.git', checkout], { stdio: 'inherit' });
  }
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: checkout, encoding: 'utf8' }).trim();
  const target = join(sourceData, source.id);
  for (const file of source.files) {
    await mkdir(dirname(join(target, file)), { recursive: true });
    await copyFile(join(checkout, file), join(target, file));
  }
  await mkdir(join(content, 'source-notices'), { recursive: true });
  await copyFile(join(checkout, source.noticeFile || 'LICENSE'), join(content, 'source-notices', source.id + '-LICENSE.txt'));
  await saveJSON(join(target, 'snapshot.json'), { repository: source.repository, revision, fetchedAt: new Date().toISOString() });
  if (!existingCheckout) await rm(checkout, { recursive: true, force: true });
}

for (const source of sources) {
  const bootstrap = join(content, 'upstream', source.id);
  if (process.argv.includes('--refresh')) await snapshotSource(source);
  else if (!(await exists(join(sourceData, source.id, 'snapshot.json')))) {
    if (!(await exists(join(bootstrap, '.git')))) throw new Error('Missing source snapshot for ' + source.id + '; run with --refresh.');
    await snapshotSource(source, bootstrap);
  }
  Object.assign(source, await json(join(sourceData, source.id, 'snapshot.json')));
  source.license ||= 'MIT';
}

const questions = [];
const certBanks = new Map();
const rawCounts = {};
const perSourceCounts = {};
const sourceSets = [];
const convertOptions = options => Object.entries(options).map(([id, text]) => ({ id: id.toUpperCase(), text: String(text).trim() }));
const declaredVersion = cert => 'v' + cert.version + ' · ' + cert.effectiveFrom;
const versionStatus = (cert, domain, declaredCurrent) => {
  const known = certBanks.get(cert.code).domains.some(item => normalize(item.name) === normalize(domain));
  return !known ? 'unverified' : declaredCurrent ? 'current-source' : 'unverified';
};

const preporato = sources[0];
const prepReadme = await readFile(join(sourceData, preporato.id, 'README.md'), 'utf8');
const prepCurrent = /practice questions in this repo follow the new versions/i.test(prepReadme);
for (const cert of certs) {
  const bank = await json(join(sourceData, preporato.id, 'practice', cert.slug + '.json'));
  certBanks.set(cert.code, bank);
  const domainMap = Object.fromEntries(bank.domains.map(domain => [domain.id, domain.name]));
  const scenarioMap = Object.fromEntries((bank.scenarios || []).map(scenario => [scenario.id, scenario]));
  const sourceSet = 'preporato-' + cert.slug + '-practice';
  bank.questions.forEach((question, index) => {
    let stem = question.stem.trim();
    const scenario = scenarioMap[question.scenario];
    if (scenario) stem = scenario.title + '\n\n' + scenario.text + '\n\n' + stem;
    if (question.code) stem += '\n\n```' + question.code.lang + '\n' + question.code.text.replace(/\\n/g, '\n') + '\n```';
    const explanation = question.explanation.replace(/\{([a-z])\}/g, (_, option) => option.toUpperCase());
    questions.push({
      id: 'preporato-' + cert.slug + '-' + String(index + 1).padStart(3, '0'),
      cert: cert.code, domain: domainMap[question.domain] || question.domain,
      stem, options: convertOptions(question.options), answerIds: question.answer.map(answer => answer.toUpperCase()),
      explanation, source: { id: preporato.id, name: preporato.name, url: preporato.repository + '/blob/' + preporato.revision + '/' + cert.slug + '/practice-questions.md', revision: preporato.revision, license: preporato.license },
      sourceSet, examVersion: declaredVersion(cert), status: versionStatus(cert, domainMap[question.domain] || question.domain, prepCurrent),
      reviewStatus: 'source-only',
      ...(scenario ? { scenario: { id: scenario.id, title: scenario.title, text: scenario.text } } : {}),
      referenceUrls: [...explanation.matchAll(/https?:\/\/[^\s)]+/g)].map(match => match[0]),
    });
  });
  sourceSets.push({ id: sourceSet, cert: cert.code, sourceId: preporato.id, title: 'Preporato · 30 câu luyện tập', kind: 'practice', questionCount: bank.questions.length, durationMinutes: bank.minutes || 60 });
}
rawCounts[preporato.id] = questions.length;

const amey = sources[1];
const ameyBank = await json(join(sourceData, amey.id, 'question-bank.json'));
for (const cert of certs) {
  const readme = await readFile(join(sourceData, amey.id, cert.ameySlug, 'README.md'), 'utf8');
  const declaredCurrent = readme.includes(cert.effectiveFrom === '2026-12-07' ? 'effective 7 December 2026' : 'effective November 2026');
  const certQuestions = ameyBank.questions.filter(question => question.exam === cert.ameySlug);
  if (certQuestions.length !== ameyBank.exams[cert.ameySlug].count) warnings.push('Số câu khai báo không khớp dữ liệu: Amey Thakur / ' + cert.code);
  for (const question of certQuestions) {
    const file = question.source === 'practice' ? 'practice-questions.md' : 'mock-exam-' + question.source.split('-')[1] + '.md';
    const url = amey.repository + '/blob/' + amey.revision + '/' + cert.ameySlug + '/' + file;
    const stem = question.scenario ? question.scenario + '\n\n' + question.question : question.question;
    const result = {
      id: 'amey-' + question.id, cert: cert.code, domain: question.domain,
      stem, options: convertOptions(question.options), answerIds: [question.answer.toUpperCase()],
      explanation: question.rationale,
      source: { id: amey.id, name: amey.name, url, revision: amey.revision, license: amey.license },
      sourceSet: amey.id + '-' + cert.ameySlug + '-' + question.source,
      examVersion: declaredVersion(cert), status: versionStatus(cert, question.domain, declaredCurrent),
      reviewStatus: 'source-only', referenceUrls: [...question.rationale.matchAll(/https?:\/\/[^\s)]+/g)].map(match => match[0]),
    };
    // The upstream JSON parser takes the first bold option as the answer. This
    // question's prose starts by rejecting A and explicitly endorses B at the end.
    // Preserve both the original and the source-based correction for auditability.
    if (question.id === 'associate-foundations-practice-5' && question.answer === 'A' && /\*\*B\*\* aligns model choice/.test(question.rationale)) {
      const sourceMarkdown = await readFile(join(sourceData, amey.id, 'associate-foundations', 'practice-questions.md'), 'utf8');
      if (!sourceMarkdown.includes('**B** aligns model choice with task requirements in both directions')) throw new Error('Cannot verify answer correction against source Markdown.');
      result.answerIds = ['B'];
      result.explanation = 'A ' + question.rationale.replace(/\*\*([A-D])\*\*/g, '$1');
      result.answerCorrection = { originalAnswerIds: ['A'], correctedAnswerIds: ['B'], reason: 'JSON nguồn lấy nhầm chữ A ở đầu lời giải. Lời giải Markdown gốc nêu rõ B phù hợp với yêu cầu; A lãng phí chi phí và độ trễ.', evidenceUrl: url };
      corrections.push({ questionId: result.id, ...result.answerCorrection });
    }
    questions.push(result);
  }
  for (const kind of ['practice', 'mock-1', 'mock-2', 'mock-3']) {
    const items = certQuestions.filter(question => question.source === kind);
    if (items.length) sourceSets.push({ id: amey.id + '-' + cert.ameySlug + '-' + kind, cert: cert.code, sourceId: amey.id, title: kind === 'practice' ? 'Amey Thakur · Câu luyện tập' : 'Amey Thakur · Đề ngắn ' + kind.split('-')[1], kind: kind === 'practice' ? 'practice' : 'short-mock', questionCount: items.length, durationMinutes: kind === 'practice' ? null : 30 });
  }
}
rawCounts[amey.id] = ameyBank.questions.length;

const additional=await loadAdditionalQuestions(sourceData,sources,certBanks);
questions.push(...additional.questions);
sourceSets.push(...additional.sets);
for(const source of additionalSources)rawCounts[source.id]=additional.questions.filter(q=>q.source.id===source.id).length;
const userFileIndex=process.argv.indexOf('--user-file');
if(userFileIndex>=0){
  const argument=process.argv[userFileIndex+1];
  if(!argument||argument.startsWith('--'))throw new Error('--user-file requires a local JSON path.');
  const filePath=resolve(argument),raw=await readFile(filePath,'utf8');
  const sha256=createHash('sha256').update(raw).digest('hex');
  normalizeUserQuestions(JSON.parse(raw),{revision:sha256,fileName:basename(filePath),certBanks});
  const directory=join(sourceData,USER_SOURCE_ID);
  await mkdir(directory,{recursive:true});
  await writeFile(join(directory,'question-bank.json'),raw);
  await saveJSON(join(directory,'snapshot.json'),{inputFileName:basename(filePath),sha256,importedAt:new Date().toISOString()});
}
const supplied=await loadUserQuestions(sourceData,certBanks);
if(supplied){
  questions.push(...supplied.questions);sourceSets.push(...supplied.sets);sources.push(supplied.source);
  rawCounts[supplied.source.id]=supplied.questions.length;
  await mkdir(join(content,'source-notices'),{recursive:true});
  await writeFile(join(content,'source-notices',supplied.source.id+'-LICENSE.txt'),[
    'USER-PROVIDED QUESTION FILE',
    'Source named in the supplied file: AI Certificates (https://aicertificates.study/).',
    'Input file: '+supplied.source.inputFileName,
    'SHA-256: '+supplied.source.revision,
    'Imported from the local file supplied by the user for this internal study project.',
    'No open-source license is asserted for this material.',
    'Changes: normalized certificate/domain labels; combined scenario and question; preserved answer keys and every option explanation.',
    'The capture date is not an exam-version declaration. Technical answers have not been independently reviewed.',
  ].join('\n')+'\n');
}
const decisionsPath=join(content,'duplicate-decisions.json');
const decisions=await exists(decisionsPath)?await json(decisionsPath):[];
const {questions:unique,report:deduplication}=deduplicateQuestions(questions,decisions);
const {duplicates}=deduplication;
await saveJSON(join(content,'deduplication-report.json'),deduplication);
const quarantinedIds=new Set(deduplication.quarantined.map(q=>q.id));
await saveJSON(join(content,'quarantined-questions.json'),questions.filter(q=>quarantinedIds.has(q.id)));
// Private maintainer artifact: full context for reviewing candidate pairs.
const rawMap=new Map(questions.map(q=>[q.id,q]));
await saveJSON(join(content,'duplicate-review.json'),deduplication.candidates.map(pair=>({...pair,questions:[rawMap.get(pair.left),rawMap.get(pair.right)]})));
const ids = new Set();
for (const question of unique) {
  if (ids.has(question.id)) throw new Error('Duplicate ID: ' + question.id);
  ids.add(question.id);
  if (!question.stem || !question.explanation || !question.domain || question.options.length < 2 || !question.answerIds.length) throw new Error('Incomplete question: ' + question.id);
  if (new Set(question.options.map(option => option.id)).size !== question.options.length) throw new Error('Duplicate option ID: ' + question.id);
  if (question.answerIds.some(answer => !question.options.some(option => option.id === answer))) throw new Error('Invalid answer reference: ' + question.id);
  if (question.options.some(option => !option.text)) throw new Error('Empty option: ' + question.id);
}
for (const source of sources) perSourceCounts[source.id] = unique.filter(question => question.source.id === source.id).length;
if(supplied){
  const suppliedIds=new Set(supplied.questions.map(q=>q.id));
  await saveJSON(join(content,'user-import-report.json'),{...supplied.report,
    importedQuestionCount:perSourceCounts[supplied.source.id],
    importedCountsByCert:Object.fromEntries(certs.map(cert=>[cert.code,unique.filter(q=>q.source.id===supplied.source.id&&q.cert===cert.code).length])),
    duplicates:duplicates.filter(pair=>suppliedIds.has(pair.removed)),
    nearDuplicateCandidates:deduplication.candidates.filter(pair=>suppliedIds.has(pair.left)||suppliedIds.has(pair.right)),
    quarantined:deduplication.quarantined.filter(q=>suppliedIds.has(q.id)),
    conflicts:deduplication.conflicts.filter(pair=>suppliedIds.has(pair.withheld)),
  });
}
for (const set of sourceSets) {set.rawQuestionCount=questions.filter(q=>q.sourceSet===set.id).length;set.questionIds = unique.filter(question => question.sourceSet === set.id || question.alternateSources?.some(source => source.sourceSet === set.id)).map(question => question.id);set.questionCount=set.questionIds.length;}

warnings.push('current-source chỉ có nghĩa là tác giả khai báo bám blueprint hiện hành; từng câu chưa được đội ngũ kiểm chứng độc lập với docs.');
warnings.push('Các đề mock gốc của Amey Thakur là đề ngắn 15 câu, không phải đề thi đủ 60/70 câu. Có thể tạo đề dài bằng cách chọn câu độc lập từ ngân hàng.');
warnings.push('Số câu được tính trực tiếp từ snapshot Git, không dùng số liệu cũ trong kết quả tìm kiếm: Preporato 150; Amey Thakur ' + ameyBank.questions.length + '.');
warnings.push('Khử trùng bỏ qua thứ tự đáp án và định dạng; các cặp gần giống chưa được duyệt được giữ ngoài ngân hàng. Đổi số, phủ định và toán tử không được tự gộp. Xem deduplication-report.json.');
warnings.push('Hai nguồn bổ sung dùng Exam Guide v1.0 tháng 7/2026 nên được gắn legacy; không coi ngày tải mới là ngày cập nhật nội dung.');
warnings.push('CCA-F trong nguồn Preporato được ánh xạ sang mã CCAR-F. Ngày hiệu lực không có ngày cụ thể trong nguồn được giữ dạng YYYY-MM.');
if(supplied)warnings.push(supplied.questions.length+' câu từ JSON người dùng cung cấp đã kiểm tra cấu trúc, đáp án tham chiếu và giải thích từng lựa chọn; chưa kiểm chứng kỹ thuật độc lập. Tệp không khai báo phiên bản đề, nên gắn unverified dù có ngày thu thập.');
if (corrections.length) warnings.push('Đã sửa ' + corrections.length + ' lỗi đáp án khi trích xuất bằng cách đối chiếu lời giải gốc; xem corrections.');

const certificates = certs.map(cert => {
  const bank = certBanks.get(cert.code);
  const items = unique.filter(question => question.cert === cert.code);
  if (bank.domains.reduce((sum, domain) => sum + domain.weight, 0) !== 100) throw new Error('Domain weights do not total 100: ' + cert.code);
  return {
    code: cert.code, title: cert.title, count: items.length,
    examQuestionCount: cert.examQuestionCount, durationMinutes: 120,
    scoredQuestionCount: 60, unscoredQuestionCount: cert.examQuestionCount - 60,
    examVersion: declaredVersion(cert), effectiveFrom: cert.effectiveFrom,
    guideUrl: 'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/' + cert.guide,
    domains: bank.domains.map(domain => ({ id: domain.id, name: domain.name, weight: domain.weight, questionCount: items.filter(question => normalize(question.domain) === normalize(domain.name)).length })),
    studyUrls: [preporato.repository + '/blob/' + preporato.revision + '/' + cert.slug + '/guide.md', amey.repository + '/blob/' + amey.revision + '/' + cert.ameySlug + '/notes.md'],
  };
});
const catalog = {
  schemaVersion: 2, importedAt: new Date().toISOString(), totalQuestions: unique.length,
  rawQuestionCount: questions.length, rawCounts, perSourceCounts,
  countsByCert: Object.fromEntries(certificates.map(cert => [cert.code, cert.count])),
  countsByStatus: Object.fromEntries(['current-source', 'legacy', 'unverified'].map(status => [status, unique.filter(question => question.status === status).length])),
  sources: sources.map(({ files, ...source }) => ({ ...source, rawQuestionCount: rawCounts[source.id], importedQuestionCount: perSourceCounts[source.id], noticePath: 'source-notices/' + source.id + '-LICENSE.txt' })),
  certificates, sourceSets, corrections, duplicates, warnings,
  deduplication:{algorithm:deduplication.algorithm,duplicatesRemoved:duplicates.length,quarantinedCount:deduplication.quarantined.length,reviewedPairs:deduplication.candidates.filter(p=>p.decision!=='pending').length,pendingPairs:deduplication.candidates.filter(p=>p.decision==='pending').length,conflictCount:deduplication.conflicts.length},
  questionAliases:deduplication.aliases,
  retiredQuestions:questions.filter(q=>deduplication.aliases[q.id]),
  externalResources:await json(join(content,'external-resources.json')),
  statusLabels: { 'current-source': 'Theo phiên bản nguồn hiện hành · Chưa kiểm chứng độc lập', legacy: 'Nội dung phiên bản cũ', unverified: 'Chưa xác minh phiên bản hoặc đáp án' },
};
await saveJSON(join(content, 'questions.json'), unique);
await saveJSON(join(content, 'catalog.json'), catalog);
console.log(JSON.stringify({ totalQuestions: catalog.totalQuestions, countsByCert: catalog.countsByCert, countsByStatus: catalog.countsByStatus, duplicates: duplicates.length, quarantined: deduplication.quarantined.length, candidatePairs: deduplication.candidates.length, corrections: corrections.length }, null, 2));
