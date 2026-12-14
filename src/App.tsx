import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calculator as CalculatorIcon,
  CheckCircle2,
  FolderOpen,
  Info,
  Menu,
  Plus,
  Scale,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import Calculator from './components/Calculator';
import { CompareWorkspace, RecordsWorkspace } from './components/Records';
import { FlowScene, GuideSection, Hero, SectionReveal } from './components/Scenes';
import { projects } from './data';
import {
  calculate,
  displayName,
  emptyInput,
  formatMoney,
  formatNumber,
  inputFingerprint,
  type CalculationInput,
  type CalculationResult,
  type SavedCalculation,
} from './lib/finance';

const DRAFT_KEY = 'mizan-livestock-draft-v1';
const RECORDS_KEY = 'mizan-livestock-records-v1';
type View = 'calculator' | 'records' | 'compare';
type Toast = { id: number; message: string; tone: 'success' | 'error' | 'info' };
type Confirmation = { type: 'reset' } | { type: 'delete'; record: SavedCalculation } | null;

function loadDraft(): CalculationInput {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (parsed && typeof parsed === 'object') return { ...emptyInput, ...parsed };
  } catch { /* Use a clean draft if browser storage is unavailable or corrupt. */ }
  return { ...emptyInput };
}

function loadRecords(): SavedCalculation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((record): record is SavedCalculation => Boolean(
      record && typeof record.id === 'string' && record.input && record.result &&
      Object.prototype.hasOwnProperty.call(projects, record.input.type),
    ));
  } catch { return []; }
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function App() {
  const [input, setInput] = useState<CalculationInput>(loadDraft);
  const [records, setRecords] = useState<SavedCalculation[]>(loadRecords);
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [calculatedInput, setCalculatedInput] = useState<CalculationInput | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [view, setView] = useState<View>('calculator');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toastId = useRef(0);
  const draftWarningShown = useRef(false);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 130, damping: 25, restDelta: 0.001 });
  const dirty = Boolean(result && calculatedInput && inputFingerprint(input) !== inputFingerprint(calculatedInput));

  const notify = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastId.current;
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(input));
    } catch {
      if (!draftWarningShown.current) {
        notify('المتصفح منع تخزين المسودة محليًا. ستبقى المدخلات حتى إغلاق الصفحة فقط.', 'error');
        draftWarningShown.current = true;
      }
    }
  }, [input, notify]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!confirmation) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setConfirmation(null); };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [confirmation]);

  const commitRecords = useCallback((next: SavedCalculation[]) => {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
      setRecords(next);
      return true;
    } catch {
      notify('تعذّر الحفظ على الجهاز. تأكد من السماح بالتخزين المحلي وتوفر مساحة كافية.', 'error');
      return false;
    }
  }, [notify]);

  const scrollToWorkspace = useCallback(() => {
    window.setTimeout(() => document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  }, []);

  const navigate = (next: View) => {
    setView(next);
    setMobileMenu(false);
    scrollToWorkspace();
  };

  const goToGuide = () => {
    setMobileMenu(false);
    document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCalculated = (nextInput: CalculationInput, nextResult: CalculationResult) => {
    setCalculatedInput(nextInput);
    setResult(nextResult);
  };

  const saveCalculation = () => {
    if (!result || !calculatedInput || dirty) return;
    const timestamp = new Date().toISOString();
    let next: SavedCalculation[];
    let message: string;
    if (activeId && records.some((record) => record.id === activeId)) {
      next = records.map((record) => record.id === activeId ? { ...record, createdAt: timestamp, input: { ...calculatedInput }, result } : record);
      message = 'تم حفظ تعديلات الحساب على الجهاز.';
    } else {
      const record: SavedCalculation = { id: newId(), createdAt: timestamp, input: { ...calculatedInput }, result };
      next = [record, ...records];
      setActiveId(record.id);
      message = 'تم حفظ الحساب على الجهاز. ستجده في دفتر الحسابات.';
    }
    if (commitRecords(next)) notify(message, 'success');
  };

  const resetCalculation = () => {
    setInput({ ...emptyInput });
    setResult(null);
    setCalculatedInput(null);
    setActiveId(null);
    setConfirmation(null);
    notify('تم مسح المسودة وبدء حساب جديد.', 'info');
  };

  const loadRecord = (record: SavedCalculation) => {
    const loadedInput = { ...record.input };
    setInput(loadedInput);
    setCalculatedInput(loadedInput);
    setResult(calculate(loadedInput));
    setActiveId(record.id);
    navigate('calculator');
    notify(`تم فتح «${displayName(record.input, projects[record.input.type].shortLabel)}» للتعديل.`, 'info');
  };

  const duplicateRecord = (record: SavedCalculation) => {
    const copy: SavedCalculation = {
      ...record,
      id: newId(),
      createdAt: new Date().toISOString(),
      input: { ...record.input, name: `نسخة من ${displayName(record.input, projects[record.input.type].shortLabel)}`.slice(0, 70) },
      result: calculate(record.input),
    };
    if (commitRecords([copy, ...records])) notify('تم إنشاء نسخة مستقلة يمكنك تعديلها.', 'success');
  };

  const deleteRecord = () => {
    if (confirmation?.type !== 'delete') return;
    const id = confirmation.record.id;
    if (commitRecords(records.filter((record) => record.id !== id))) {
      setCompareIds((current) => current.filter((item) => item !== id));
      if (activeId === id) setActiveId(null);
      notify('تم حذف الحساب نهائيًا من هذا الجهاز.', 'info');
    }
    setConfirmation(null);
  };

  const importRecords = (imported: SavedCalculation[]) => {
    const existingIds = new Set(records.map((record) => record.id));
    const normalized = imported.map((record) => {
      if (!existingIds.has(record.id)) { existingIds.add(record.id); return record; }
      const id = newId();
      existingIds.add(id);
      return { ...record, id };
    });
    return commitRecords([...normalized, ...records]);
  };

  const shareResult = async () => {
    if (!result || !calculatedInput) return;
    const name = displayName(calculatedInput, projects[calculatedInput.type].shortLabel);
    const text = [
      `ملخص جدوى: ${name}`,
      `صافي الربح: ${formatMoney(result.netProfit, calculatedInput.currency)}`,
      `العائد ROI: ${result.roi === null ? 'غير متاح' : `${formatNumber(result.roi)}٪`}`,
      `سعر التعادل: ${formatMoney(result.breakEvenPrice, calculatedInput.currency)}`,
      `استرداد رأس المال: ${result.paybackMonths === null ? 'لا يُسترد من الربح بهذه المدخلات' : `${formatNumber(result.paybackMonths)} شهر (${formatNumber(result.paybackYears)} سنة)`}`,
      'محسوب بواسطة ميزان الماشية من المدخلات اليدوية؛ النتائج تقديرية وليست ضمانًا للربح.',
    ].join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: `جدوى ${name}`, text });
        notify('تم فتح خيارات مشاركة الملخص.', 'success');
        return;
      }
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('copy-failed');
      }
      notify('تم نسخ ملخص النتيجة؛ يمكنك لصقه ومشاركته.', 'success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      notify('تعذّرت المشاركة أو النسخ على هذا المتصفح.', 'error');
    }
  };

  const navItems: { id: View; label: string; icon: typeof CalculatorIcon }[] = [
    { id: 'calculator', label: 'الحاسبة', icon: CalculatorIcon },
    { id: 'records', label: 'المحفوظات', icon: FolderOpen },
    { id: 'compare', label: 'المقارنة', icon: BarChart3 },
  ];

  return (
    <div className="app-shell" dir="rtl">
      <a href="#workspace" className="skip-link">انتقل إلى الحاسبة</a>
      <motion.div className="global-progress" style={{ scaleX: progress }} />
      <header className={`site-header ${scrolled || view !== 'calculator' ? 'header-solid' : ''}`}>
        <button className="brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="ميزان الماشية — العودة للبداية"><span><Scale size={23} /></span><b>ميزان<em>الماشية</em></b></button>
        <nav className="desktop-nav" aria-label="التنقل الرئيسي">{navItems.map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => navigate(item.id)}>{item.label}{item.id === 'records' && records.length > 0 && <i>{formatNumber(records.length, 0)}</i>}</button>)}<button onClick={goToGuide}>الدليل</button></nav>
        <div className="header-actions"><button className="share-button" disabled={!result} onClick={shareResult}><Share2 size={17} /><span>شارك النتيجة</span></button><button className="new-button" onClick={() => { navigate('calculator'); setConfirmation({ type: 'reset' }); }}><Plus size={18} /><span>حساب جديد</span></button><button className="mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="فتح قائمة التنقل" aria-expanded={mobileMenu}>{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button></div>
        <AnimatePresence>{mobileMenu && <motion.nav className="mobile-nav" initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.98 }} aria-label="قائمة الهاتف">{navItems.map((item) => <button key={item.id} onClick={() => navigate(item.id)}><item.icon size={18} />{item.label}</button>)}<button onClick={goToGuide}><BookOpen size={18} />الدليل</button></motion.nav>}</AnimatePresence>
      </header>

      <main>
        <Hero onStart={() => navigate('calculator')} onRecords={() => navigate('records')} savedCount={records.length} result={result} calculatedInput={calculatedInput} />

        <section className="workspace-section" id="workspace">
          <SectionReveal className="workspace-heading">
            <div><span className="eyebrow dark">مساحة العمل</span><h2>{view === 'calculator' ? 'حاسبة الجدوى والعائد' : view === 'records' ? 'دوراتك، في مكان واحد' : 'قارن قبل أن تختار'}</h2></div>
            <div className="workspace-tabs" role="tablist" aria-label="أقسام مساحة العمل">{navItems.map((item) => <button key={item.id} role="tab" aria-selected={view === item.id} className={view === item.id ? 'active' : ''} onClick={() => setView(item.id)}><item.icon size={17} />{item.label}{item.id === 'compare' && compareIds.length > 0 && <i>{formatNumber(compareIds.length, 0)}</i>}</button>)}</div>
          </SectionReveal>
          <AnimatePresence mode="wait">
            <motion.div key={view} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              {view === 'calculator' && <Calculator input={input} setInput={setInput} result={result} calculatedInput={calculatedInput} onCalculated={handleCalculated} onSave={saveCalculation} onReset={() => setConfirmation({ type: 'reset' })} saveLabel={activeId && records.some((record) => record.id === activeId) ? 'حفظ التعديلات' : 'حفظ الحساب'} notify={notify} />}
              {view === 'records' && <RecordsWorkspace records={records} compareIds={compareIds} setCompareIds={setCompareIds} onLoad={loadRecord} onDelete={(record) => setConfirmation({ type: 'delete', record })} onDuplicate={duplicateRecord} onImported={importRecords} onCompare={() => setView('compare')} onStart={() => setView('calculator')} notify={notify} />}
              {view === 'compare' && <CompareWorkspace records={records} compareIds={compareIds} setCompareIds={setCompareIds} onOpenRecords={() => setView('records')} notify={notify} />}
            </motion.div>
          </AnimatePresence>
        </section>

        <FlowScene />
        <GuideSection />
      </main>

      <footer className="site-footer"><div className="footer-brand"><span><Scale size={26} /></span><div><b>ميزان الماشية</b><p>حساب صريح قبل قرار مكلف.</p></div></div><p className="footer-disclaimer">الأداة للحساب والتخطيط فقط، ولا تقدم استشارة بيطرية أو ضمانًا للربح. راجع أسعار السوق والتكاليف الفعلية والمخاطر الصحية قبل التنفيذ.</p><div className="footer-meta"><span>حفظ محلي</span><i /> <span>دعم عربي RTL</span><i /><span>الإصدار ١٫٠</span></div></footer>

      <div className="toast-region" aria-live="polite" aria-atomic="false"><AnimatePresence>{toasts.map((toast) => <motion.div key={toast.id} className={`toast toast-${toast.tone}`} initial={{ opacity: 0, y: 25, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: -30, scale: 0.96 }} layout><span>{toast.tone === 'success' ? <CheckCircle2 size={20} /> : toast.tone === 'error' ? <AlertCircle size={20} /> : <Info size={20} />}</span><p>{toast.message}</p><button onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))} aria-label="إغلاق التنبيه"><X size={16} /></button></motion.div>)}</AnimatePresence></div>

      <AnimatePresence>{confirmation && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmation(null); }}><motion.div className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" initial={{ opacity: 0, scale: 0.9, y: 25 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }}><span className="modal-icon"><Trash2 size={25} /></span><h2 id="confirm-title">{confirmation.type === 'reset' ? 'بدء حساب جديد؟' : 'حذف هذا الحساب؟'}</h2><p>{confirmation.type === 'reset' ? 'سيتم مسح المدخلات والنتيجة الحالية من المسودة. الحسابات المحفوظة في الدفتر لن تتأثر.' : `سيُحذف «${displayName(confirmation.record.input, projects[confirmation.record.input.type].shortLabel)}» نهائيًا من هذا الجهاز. لا يمكن التراجع دون نسخة احتياطية.`}</p><div><button className="secondary-button" onClick={() => setConfirmation(null)} autoFocus>إلغاء</button><button className="danger-button" onClick={confirmation.type === 'reset' ? resetCalculation : deleteRecord}>{confirmation.type === 'reset' ? 'مسح وبدء حساب' : 'حذف نهائيًا'}</button></div></motion.div></motion.div>}</AnimatePresence>
    </div>
  );
}
