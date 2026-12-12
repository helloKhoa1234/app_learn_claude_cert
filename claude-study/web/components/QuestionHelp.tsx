'use client';

import {useEffect, useId, useMemo, useState} from 'react';
import {Lightbulb, LoaderCircle, RotateCcw} from 'lucide-react';
import type {Question} from '../lib/study';
import {buildQuestionHelp} from '../lib/question-help';
import './question-help.css';

const CACHE_KEY = 'claude-study-question-help-translations-v1';
const translations = new Map<string, string>();
let cacheLoaded = false;
function loadCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
    if (Array.isArray(entries)) for (const entry of entries.slice(-200)) {
      if (Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string' && typeof entry[1] === 'string' && entry[0].length <= 2000 && entry[1].length <= 6000) translations.set(entry[0], entry[1]);
    }
  } catch { /* A blocked cache must not prevent studying. */ }
}
function remember(text: string, translation: string) {
  translations.set(text, translation);
  while (translations.size > 200) translations.delete(translations.keys().next().value!);
  try {localStorage.setItem(CACHE_KEY, JSON.stringify([...translations]));} catch { /* Memory cache still works. */ }
}

export default function QuestionHelp({question, chosen = [], enabled = true, exam = false, onReveal}: {
  question: Question; chosen?: string[]; enabled?: boolean; exam?: boolean; onReveal?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [translated, setTranslated] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const id = useId();
  const chosenKey = chosen.join(',');
  const help = useMemo(() => buildQuestionHelp(question, chosenKey.split(',').filter(Boolean)), [question, chosenKey]);
  const answersText = help.answers.map(answer => answer.text).join('\n\n');
  const partsKey = JSON.stringify([...new Set([help.rationale, answersText, ...(help.trap ? [help.trap.text] : [])].filter(Boolean))]);

  useEffect(() => {
    if (!open || !enabled || language !== 'vi') return;
    loadCache();
    const texts = JSON.parse(partsKey) as string[];
    const hits = Object.fromEntries(texts.filter(text => translations.has(text)).map(text => [text, translations.get(text)!]));
    setTranslated(hits); setError('');
    const missing = texts.filter(text => !translations.has(text));
    setLoading(missing.length > 0);
    if (!missing.length) return;
    const controller = new AbortController();
    let cancelled = false;
    void Promise.allSettled(missing.map(async text => {
      const response = await fetch('/api/translate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text}), signal: controller.signal});
      const data = await response.json() as {translation?: string; error?: string};
      if (!response.ok || typeof data.translation !== 'string' || !data.translation.trim()) throw new Error(data.error || 'Chưa dịch được phần này.');
      if (cancelled) return;
      const decoder = document.createElement('textarea'); decoder.innerHTML = data.translation;
      const value = decoder.value;
      remember(text, value); setTranslated(previous => ({...previous, [text]: value}));
    })).then(results => {
      if (cancelled) return;
      setLoading(false);
      const failed = results.find(result => result.status === 'rejected');
      if (failed?.status === 'rejected') setError(failed.reason instanceof Error ? failed.reason.message : 'Chưa tải được bản tiếng Việt.');
    });
    return () => {cancelled = true; controller.abort();};
  }, [open, enabled, language, partsKey, retry]);

  function renderText(text: string) {
    const vi = language === 'vi' ? translated[text] : undefined;
    return <p className="selectable" lang={vi ? 'vi' : 'en'}>{vi || text}</p>;
  }
  return <div className="question-help">
    <button className="btn help-trigger" disabled={!enabled} aria-expanded={open && enabled} aria-controls={id} onClick={() => {if (!open) onReveal?.(); setOpen(!open);}}><Lightbulb size={18}/>{open && enabled ? 'Đóng giải thích' : 'Giúp tôi hiểu câu này'}</button>
    {!enabled ? <span className="help-hint">Chọn đủ đáp án để mở giải thích.</span> : exam && !open ? <span className="help-hint">Xem sẽ ghi nhận bài thi có hỗ trợ.</span> : null}
    {open && enabled && <section id={id} className="help-card" aria-label="Giải thích để hiểu câu hỏi">
      <div className="help-heading"><h3><Lightbulb size={19}/> Hiểu để áp dụng</h3><div className="help-language" role="group" aria-label="Ngôn ngữ giải thích"><button aria-pressed={language === 'vi'} onClick={() => setLanguage('vi')}>Tiếng Việt</button><button aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button></div></div>
      {loading && language === 'vi' && <p className="help-loading" role="status"><LoaderCircle size={14} className="spin"/> Đang tải tiếng Việt; bản gốc vẫn có bên dưới.</p>}
      {error && language === 'vi' && <div className="help-error" role="status"><span>{error} Phần chưa dịch giữ bản gốc tiếng Anh.</span><button className="text-button" onClick={() => setRetry(value => value + 1)}><RotateCcw size={14}/> Thử lại</button></div>}
      <div className="help-section help-principle"><h4>Nguyên lý cần nhớ</h4>{renderText(help.rationale)}</div>
      <div className="help-section"><h4>Áp dụng vào câu này <span>Đáp án {help.answers.map(answer => answer.id).join(', ')}</span></h4>{renderText(answersText)}</div>
      {help.trap && <div className="help-section help-trap"><h4>Vì sao {help.trap.selected ? `lựa chọn của bạn (${help.trap.id})` : `phương án ${help.trap.id}`} chưa phù hợp?</h4>{renderText(help.trap.text)}</div>}
      <p className="help-provenance">Trích từ đáp án và lời giải nguồn. Tiếng Việt được dịch tự động từ cùng nội dung tiếng Anh.{question.status !== 'current-source' ? ' Nội dung nguồn cũ hoặc chưa xác minh phiên bản; cần đối chiếu docs.' : ''}</p>
    </section>}
  </div>;
}
