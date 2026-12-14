import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  Bird,
  Beef,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileJson,
  FolderOpen,
  Import,
  PawPrint,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { projects } from '../data';
import {
  calculate,
  currencies,
  displayName,
  durationInMonths,
  emptyInput,
  formatInteger,
  formatMoney,
  formatNumber,
  validateInput,
  type CalculationInput,
  type ProjectType,
  type SavedCalculation,
} from '../lib/finance';

const icons = { poultry: Bird, cattle: Beef, smallRuminants: PawPrint };
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function downloadBlob(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: string | number | null) {
  const text = value === null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function recordsToCsv(records: SavedCalculation[]) {
  const headers = ['الاسم', 'النوع', 'التاريخ', 'العملة', 'العدد', 'سعر الشراء', 'التغذية والرعاية', 'المصاريف الإضافية', 'سعر البيع', 'النافع %', 'مدة الدورة', 'وحدة المدة', 'إجمالي التكلفة', 'الإيراد', 'صافي الربح', 'ROI %', 'سعر التعادل', 'عدد التعادل', 'الاسترداد بالشهور', 'الاسترداد بالسنوات'];
  const rows = records.map(({ input, result, createdAt }) => [
    displayName(input, projects[input.type].shortLabel), projects[input.type].shortLabel, createdAt, input.currency,
    input.quantity, input.unitPrice, input.feedCareCost, input.additionalCosts, input.salePrice, input.mortalityRate,
    input.duration, input.durationUnit === 'days' ? 'أيام' : 'أشهر', result.totalCost, result.expectedRevenue,
    result.netProfit, result.roi, result.breakEvenPrice, result.breakEvenQuantity, result.paybackMonths, result.paybackYears,
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

function parseImportedInput(value: unknown): CalculationInput | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!['poultry', 'cattle', 'smallRuminants'].includes(String(raw.type))) return null;
  if (!['days', 'months'].includes(String(raw.durationUnit))) return null;
  if (!Object.prototype.hasOwnProperty.call(currencies, String(raw.currency))) return null;
  const numericKeys = ['quantity', 'unitPrice', 'feedCareCost', 'salePrice', 'duration', 'additionalCosts', 'mortalityRate'] as const;
  if (numericKeys.some((key) => typeof raw[key] !== 'number' || !Number.isFinite(raw[key]))) return null;
  const input: CalculationInput = {
    ...emptyInput,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 70) : '',
    type: raw.type as ProjectType,
    currency: String(raw.currency),
    durationUnit: raw.durationUnit as 'days' | 'months',
  };
  numericKeys.forEach((key) => { input[key] = raw[key] as number; });
  return Object.keys(validateInput(input)).length === 0 ? input : null;
}

interface RecordsProps {
  records: SavedCalculation[];
  compareIds: string[];
  setCompareIds: (ids: string[]) => void;
  onLoad: (record: SavedCalculation) => void;
  onDelete: (record: SavedCalculation) => void;
  onDuplicate: (record: SavedCalculation) => void;
  onImported: (records: SavedCalculation[]) => boolean;
  onCompare: () => void;
  onStart: () => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function RecordsWorkspace({ records, compareIds, setCompareIds, onLoad, onDelete, onDuplicate, onImported, onCompare, onStart, notify }: RecordsProps) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | ProjectType>('all');
  const [sort, setSort] = useState<'newest' | 'profit' | 'roi'>('newest');
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('ar');
    return records
      .filter((record) => type === 'all' || record.input.type === type)
      .filter((record) => !normalizedQuery || displayName(record.input, projects[record.input.type].shortLabel).toLocaleLowerCase('ar').includes(normalizedQuery))
      .sort((a, b) => {
        if (sort === 'profit') return b.result.netProfit - a.result.netProfit;
        if (sort === 'roi') return (b.result.roi ?? -Infinity) - (a.result.roi ?? -Infinity);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [records, query, type, sort]);

  const toggleCompare = (id: string) => {
    if (compareIds.includes(id)) {
      setCompareIds(compareIds.filter((item) => item !== id));
      return;
    }
    if (compareIds.length >= 3) {
      notify('يمكن مقارنة ثلاثة حسابات كحد أقصى. أزل أحدها أولًا.', 'info');
      return;
    }
    setCompareIds([...compareIds, id]);
  };

  const exportJson = () => {
    const backup = JSON.stringify({ app: 'ميزان الماشية', version: 1, exportedAt: new Date().toISOString(), calculations: records }, null, 2);
    downloadBlob(backup, 'application/json;charset=utf-8', `mizan-backup-${new Date().toISOString().slice(0, 10)}.json`);
    notify(`تم تصدير ${formatInteger(records.length)} حسابًا في نسخة JSON.`, 'success');
  };

  const importJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      notify('حجم الملف أكبر من 5 ميجابايت.', 'error');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rawRecords = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { calculations?: unknown }).calculations)
          ? (parsed as { calculations: unknown[] }).calculations
          : null;
      if (!rawRecords) throw new Error('invalid-format');
      const imported: SavedCalculation[] = [];
      rawRecords.forEach((raw) => {
        if (!raw || typeof raw !== 'object') return;
        const candidate = raw as Record<string, unknown>;
        const input = parseImportedInput(candidate.input);
        if (!input) return;
        const timestamp = typeof candidate.createdAt === 'string' && !Number.isNaN(Date.parse(candidate.createdAt)) ? candidate.createdAt : new Date().toISOString();
        imported.push({ id: typeof candidate.id === 'string' ? candidate.id : makeId(), createdAt: timestamp, input, result: calculate(input) });
      });
      if (imported.length === 0) throw new Error('no-valid-records');
      const stored = onImported(imported);
      if (stored) {
        const skipped = rawRecords.length - imported.length;
        notify(`تم استيراد ${formatInteger(imported.length)} حسابًا وإعادة التحقق من نتائجها.${skipped > 0 ? ` تم تجاهل ${formatInteger(skipped)} سجل غير صالح.` : ''}`, 'success');
      }
    } catch {
      notify('تعذّر الاستيراد. اختر نسخة JSON صادرة من التطبيق وتحتوي حسابًا صالحًا.', 'error');
    }
  };

  return (
    <section className="records-workspace" aria-labelledby="records-title">
      <div className="workspace-title-row">
        <div><span className="eyebrow dark">دفتر المزرعة</span><h2 id="records-title">الحسابات المحفوظة <sup>{formatInteger(records.length)}</sup></h2><p>كل سجل يحتفظ بالمدخلات والنتائج والعملة وتاريخ الحفظ على هذا الجهاز.</p></div>
        <div className="record-tools">
          <button className="secondary-button" onClick={() => fileRef.current?.click()}><Import size={17} />استيراد</button>
          <input ref={fileRef} className="sr-only" type="file" accept="application/json,.json" onChange={importJson} />
          <button className="secondary-button" disabled={!records.length} onClick={() => { downloadBlob(recordsToCsv(records), 'text/csv;charset=utf-8', 'mizan-calculations.csv'); notify('تم إنشاء ملف CSV لكل الحسابات.', 'success'); }}><FileDown size={17} />CSV</button>
          <button className="primary-button small" disabled={!records.length} onClick={exportJson}><FileJson size={17} />نسخة احتياطية</button>
        </div>
      </div>

      {records.length > 0 && (
        <div className="filter-bar">
          <label className="search-box"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الحساب..." aria-label="البحث في الحسابات" />{query && <button onClick={() => setQuery('')} aria-label="مسح البحث"><X size={15} /></button>}</label>
          <label className="select-wrap"><span className="sr-only">تصفية بنوع المشروع</span><select value={type} onChange={(event) => setType(event.target.value as 'all' | ProjectType)}><option value="all">كل المشاريع</option>{Object.values(projects).map((project) => <option value={project.id} key={project.id}>{project.shortLabel}</option>)}</select><ChevronDown size={15} /></label>
          <label className="select-wrap"><span className="sr-only">ترتيب الحسابات</span><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="newest">الأحدث أولًا</option><option value="profit">الأعلى ربحًا</option><option value="roi">الأعلى عائدًا</option></select><ChevronDown size={15} /></label>
          <button className="compare-cta" disabled={compareIds.length < 2} onClick={onCompare}><BarChart3 size={17} />قارن المحدد ({formatInteger(compareIds.length)})</button>
        </div>
      )}

      {records.length === 0 ? (
        <div className="empty-records">
          <span><FolderOpen size={38} strokeWidth={1.3} /></span>
          <h3>دفترك بانتظار أول دورة</h3>
          <p>احسب مشروعًا ثم اضغط «حفظ الحساب». يمكنك بعدها تعديله أو مقارنته أو تصدير نسخة احتياطية.</p>
          <button className="primary-button small" onClick={onStart}><Plus size={17} />ابدأ حسابًا جديدًا</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-records compact"><Search size={30} /><h3>لا توجد نتائج مطابقة</h3><p>جرّب اسمًا آخر أو اختر «كل المشاريع».</p><button className="text-button" onClick={() => { setQuery(''); setType('all'); }}>مسح عوامل التصفية</button></div>
      ) : (
        <motion.div layout className="records-grid">
          <AnimatePresence mode="popLayout">
            {filtered.map((record) => {
              const project = projects[record.input.type];
              const Icon = icons[record.input.type];
              const selected = compareIds.includes(record.id);
              return (
                <motion.article layout key={record.id} className={`record-card ${selected ? 'record-selected' : ''}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.25 }}>
                  <div className="record-card-top">
                    <span className="record-type-icon"><Icon size={22} /></span>
                    <label className="compare-check" title="إضافة إلى المقارنة"><input type="checkbox" checked={selected} onChange={() => toggleCompare(record.id)} /><span>{selected && <Check size={14} />}</span><em>للمقارنة</em></label>
                  </div>
                  <span className="record-type">{project.shortLabel} · {formatInteger(record.input.quantity)} {project.unit}</span>
                  <h3>{displayName(record.input, project.shortLabel)}</h3>
                  <div className="record-profit"><span>صافي الربح</span><strong className={record.result.netProfit >= 0 ? 'text-profit' : 'text-loss'}>{formatMoney(record.result.netProfit, record.input.currency)}</strong></div>
                  <div className="record-stats"><div><span>ROI</span><b>{record.result.roi === null ? '—' : `${formatNumber(record.result.roi)}٪`}</b></div><div><span>المدة</span><b>{formatNumber(durationInMonths(record.input), 1)} شهر</b></div><div><span>التكلفة</span><b>{formatMoney(record.result.totalCost, record.input.currency)}</b></div></div>
                  <time dateTime={record.createdAt}>{new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(record.createdAt))}</time>
                  <div className="record-actions">
                    <button className="load-record" onClick={() => onLoad(record)}><Pencil size={16} />فتح وتعديل</button>
                    <button className="icon-button light-icon" onClick={() => onDuplicate(record)} title="حفظ نسخة مستقلة" aria-label="نسخ الحساب"><Copy size={17} /></button>
                    <button className="icon-button danger-icon" onClick={() => onDelete(record)} title="حذف الحساب" aria-label="حذف الحساب"><Trash2 size={17} /></button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </section>
  );
}

interface CompareProps {
  records: SavedCalculation[];
  compareIds: string[];
  setCompareIds: (ids: string[]) => void;
  onOpenRecords: () => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function CompareWorkspace({ records, compareIds, setCompareIds, onOpenRecords, notify }: CompareProps) {
  const selected = compareIds.map((id) => records.find((record) => record.id === id)).filter((record): record is SavedCalculation => Boolean(record));
  const available = records.filter((record) => !compareIds.includes(record.id));
  const maxProfit = Math.max(1, ...selected.map((record) => Math.abs(record.result.netProfit)));
  const mixedCurrencies = new Set(selected.map((record) => record.input.currency)).size > 1;

  if (selected.length === 0) {
    return (
      <section className="compare-workspace"><div className="empty-records"><span><BarChart3 size={38} strokeWidth={1.3} /></span><h2>اختر دورتين أو ثلاثًا للمقارنة</h2><p>من دفتر الحسابات، فعّل «للمقارنة» على السجلات التي تريدها. ستظهر الفروق في الربح والعائد والتعادل والاسترداد جنبًا إلى جنب.</p><button className="primary-button small" onClick={onOpenRecords}><FolderOpen size={17} />فتح الحسابات المحفوظة</button></div></section>
    );
  }

  const rows: { label: string; value: (record: SavedCalculation) => string }[] = [
    { label: 'العدد الأصلي', value: (record) => `${formatInteger(record.input.quantity)} ${projects[record.input.type].unit}` },
    { label: 'المتاح للبيع', value: (record) => formatNumber(record.result.soldQuantity) },
    { label: 'إجمالي التكلفة', value: (record) => formatMoney(record.result.totalCost, record.input.currency) },
    { label: 'الإيراد المتوقع', value: (record) => formatMoney(record.result.expectedRevenue, record.input.currency) },
    { label: 'صافي الربح', value: (record) => formatMoney(record.result.netProfit, record.input.currency) },
    { label: 'عائد الدورة ROI', value: (record) => record.result.roi === null ? 'غير متاح' : `${formatNumber(record.result.roi)}٪` },
    { label: 'العائد السنوي المبسّط', value: (record) => record.result.annualizedRoi === null ? 'غير متاح' : `${formatNumber(record.result.annualizedRoi)}٪` },
    { label: 'هامش الربح', value: (record) => record.result.profitMargin === null ? 'غير متاح' : `${formatNumber(record.result.profitMargin)}٪` },
    { label: 'سعر التعادل', value: (record) => formatMoney(record.result.breakEvenPrice, record.input.currency) },
    { label: 'مدة الدورة', value: (record) => `${formatNumber(record.result.durationMonths, 1)} شهر` },
    { label: 'الاسترداد بالشهور', value: (record) => record.result.paybackMonths === null ? 'لا يُسترد من الربح' : formatNumber(record.result.paybackMonths) },
    { label: 'الاسترداد بالسنوات', value: (record) => record.result.paybackYears === null ? 'لا يُسترد من الربح' : formatNumber(record.result.paybackYears) },
  ];

  return (
    <section className="compare-workspace" aria-labelledby="compare-title">
      <div className="workspace-title-row">
        <div><span className="eyebrow dark">مقارنة مباشرة</span><h2 id="compare-title">أي دورة تستحق رأس المال؟</h2><p>المقارنة حسابية فقط؛ الأفضل لك يعتمد أيضًا على السيولة والمخاطر وإمكانية تكرار الدورة.</p></div>
        <div className="record-tools"><button className="secondary-button" onClick={() => window.print()}><Printer size={17} />طباعة / PDF</button><button className="primary-button small" onClick={() => { downloadBlob(recordsToCsv(selected), 'text/csv;charset=utf-8', 'mizan-comparison.csv'); notify('تم تصدير الحسابات المعروضة في المقارنة.', 'success'); }}><Download size={17} />تصدير المقارنة</button></div>
      </div>

      <div className="comparison-chips">
        {selected.map((record) => <span key={record.id}>{displayName(record.input, projects[record.input.type].shortLabel)}<button onClick={() => setCompareIds(compareIds.filter((id) => id !== record.id))} aria-label={`إزالة ${displayName(record.input, projects[record.input.type].shortLabel)} من المقارنة`}><X size={14} /></button></span>)}
        {selected.length < 3 && available.length > 0 && <label className="add-compare"><Plus size={15} /><select value="" onChange={(event) => { if (event.target.value) setCompareIds([...compareIds, event.target.value]); }}><option value="">إضافة حساب</option>{available.map((record) => <option key={record.id} value={record.id}>{displayName(record.input, projects[record.input.type].shortLabel)}</option>)}</select></label>}
      </div>
      {selected.length === 1 && <div className="inline-alert warning">أضف حسابًا آخر لإظهار الفروق بوضوح. يمكنك متابعة مراجعة هذا الحساب الآن.</div>}
      {mixedCurrencies && <div className="inline-alert warning">السجلات تستخدم عملات مختلفة. القيم معروضة بعملة كل سجل؛ لا تعتمد على ترتيب القيم المطلقة دون تحويل العملات.</div>}

      <div className="profit-chart">
        <div className="chart-heading"><h3>حجم الربح أو الخسارة</h3><span>طول الشريط يقيس القيمة المطلقة داخل هذه المقارنة</span></div>
        {selected.map((record) => (
          <div className="chart-row" key={record.id}>
            <div className="chart-label"><span>{displayName(record.input, projects[record.input.type].shortLabel)}</span><b className={record.result.netProfit >= 0 ? 'text-profit' : 'text-loss'}>{formatMoney(record.result.netProfit, record.input.currency)}</b></div>
            <div className="chart-track"><motion.div className={record.result.netProfit >= 0 ? 'bar-profit' : 'bar-loss'} initial={{ width: 0 }} animate={{ width: `${(Math.abs(record.result.netProfit) / maxProfit) * 100}%` }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} /></div>
          </div>
        ))}
      </div>

      <div className="comparison-table-wrap">
        <table className="comparison-table">
          <thead><tr><th>المؤشر</th>{selected.map((record) => <th key={record.id}><span>{projects[record.input.type].shortLabel}</span>{displayName(record.input, projects[record.input.type].shortLabel)}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.label} className={row.label === 'صافي الربح' ? 'highlight-row' : ''}><th>{row.label}</th>{selected.map((record) => <td key={record.id}>{row.value(record)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <button className="text-button back-records" onClick={onOpenRecords}><ArrowLeft size={16} />إدارة الحسابات المختارة</button>
    </section>
  );
}
