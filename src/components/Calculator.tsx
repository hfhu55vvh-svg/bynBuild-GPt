import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpLeft,
  Beef,
  Bird,
  Calculator as CalculatorIcon,
  Check,
  CircleAlert,
  Coins,
  Equal,
  Gauge,
  Info,
  PawPrint,
  RotateCcw,
  Save,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from 'lucide-react';
import { projects } from '../data';
import {
  calculate,
  currencies,
  formatInteger,
  formatMoney,
  formatNumber,
  inputFingerprint,
  resultHeadline,
  scenarioInput,
  validateInput,
  type CalculationInput,
  type CalculationResult,
  type ProjectType,
} from '../lib/finance';

const projectIcons = { poultry: Bird, cattle: Beef, smallRuminants: PawPrint };

interface CalculatorProps {
  input: CalculationInput;
  setInput: Dispatch<SetStateAction<CalculationInput>>;
  result: CalculationResult | null;
  calculatedInput: CalculationInput | null;
  onCalculated: (input: CalculationInput, result: CalculationResult) => void;
  onSave: () => void;
  onReset: () => void;
  saveLabel: string;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface NumberFieldProps {
  id: keyof CalculationInput;
  label: string;
  value: number;
  onChange: (value: number) => void;
  error?: string;
  hint?: string;
  suffix?: string;
  step?: string;
  min?: number;
  max?: number;
}

function NumberField({ id, label, value, onChange, error, hint, suffix, step = '0.01', min = 0, max }: NumberFieldProps) {
  return (
    <label className={`field-shell ${error ? 'field-error' : ''}`} htmlFor={id}>
      <span className="field-label">{label}</span>
      <span className="number-wrap">
        <input
          id={id}
          className="numeric-input"
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          placeholder="0"
          value={value === 0 ? '' : value}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        />
        {suffix && <span className="field-suffix">{suffix}</span>}
      </span>
      {error ? <span id={`${id}-error`} className="error-copy">{error}</span> : hint ? <span id={`${id}-hint`} className="field-hint">{hint}</span> : null}
    </label>
  );
}

function Metric({ label, value, note, icon: Icon, tone = 'neutral', large = false }: {
  label: string;
  value: string;
  note?: string;
  icon: typeof Coins;
  tone?: 'positive' | 'negative' | 'neutral' | 'amber';
  large?: boolean;
}) {
  return (
    <div className={`metric-card metric-${tone} ${large ? 'metric-large' : ''}`}>
      <div className="metric-top">
        <span>{label}</span>
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export default function Calculator({
  input,
  setInput,
  result,
  calculatedInput,
  onCalculated,
  onSave,
  onReset,
  saveLabel,
  notify,
}: CalculatorProps) {
  const [errors, setErrors] = useState<ReturnType<typeof validateInput>>({});
  const [saleChange, setSaleChange] = useState(0);
  const [costChange, setCostChange] = useState(0);
  const project = projects[input.type];
  const dirty = Boolean(result && calculatedInput && inputFingerprint(input) !== inputFingerprint(calculatedInput));
  const scenario = useMemo(
    () => calculatedInput ? calculate(scenarioInput(calculatedInput, saleChange, costChange)) : null,
    [calculatedInput, saleChange, costChange],
  );

  const update = <K extends keyof CalculationInput>(key: K, value: CalculationInput[K]) => {
    setInput((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const runCalculation = () => {
    const nextErrors = validateInput(input);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      notify('راجع الحقول المعلّمة قبل الحساب.', 'error');
      window.setTimeout(() => document.querySelector<HTMLElement>('.field-error input')?.focus(), 50);
      return;
    }
    const nextResult = calculate(input);
    onCalculated({ ...input }, nextResult);
    setSaleChange(0);
    setCostChange(0);
    notify('تم حساب الدورة من مدخلاتك.', 'success');
    if (window.innerWidth < 900) {
      window.setTimeout(() => document.getElementById('results-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    }
  };

  const applyScenario = () => {
    if (!calculatedInput) return;
    const nextInput = scenarioInput(calculatedInput, saleChange, costChange);
    setInput(nextInput);
    onCalculated(nextInput, calculate(nextInput));
    setSaleChange(0);
    setCostChange(0);
    notify('تم اعتماد افتراضات الحساسية في الحساب الحالي.', 'info');
  };

  return (
    <div className="calculator-layout">
      <section className="form-panel" aria-labelledby="inputs-title">
        <div className="panel-heading">
          <div>
            <span className="eyebrow dark">01 / مدخلات الدورة</span>
            <h2 id="inputs-title">أدخل أرقامك الفعلية</h2>
          </div>
          <button className="icon-button" onClick={onReset} title="مسح كل المدخلات" aria-label="مسح كل المدخلات">
            <RotateCcw size={19} />
          </button>
        </div>

        <div className="project-switcher" role="radiogroup" aria-label="نوع المشروع">
          {(Object.keys(projects) as ProjectType[]).map((type) => {
            const Icon = projectIcons[type];
            const selected = input.type === type;
            return (
              <button
                key={type}
                role="radio"
                aria-checked={selected}
                className={`project-option ${selected ? 'selected' : ''}`}
                onClick={() => update('type', type)}
              >
                <span className="project-icon"><Icon size={24} strokeWidth={1.6} /></span>
                <span>{projects[type].shortLabel}</span>
                {selected && <Check className="selection-check" size={15} />}
              </button>
            );
          })}
        </div>
        <p className="project-description">{project.description}</p>

        <div className="field-grid">
          <label className="field-shell field-span-2" htmlFor="name">
            <span className="field-label">اسم الحساب <em>اختياري</em></span>
            <input
              id="name"
              type="text"
              maxLength={70}
              value={input.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder={`مثال: ${project.label} — الدورة الحالية`}
            />
          </label>

          <NumberField
            id="quantity"
            label={`عدد ${input.type === 'poultry' ? 'الطيور' : 'الرؤوس'}`}
            value={input.quantity}
            onChange={(value) => update('quantity', value)}
            error={errors.quantity}
            suffix={project.unit}
            step="1"
            min={1}
          />
          <NumberField
            id="unitPrice"
            label={project.purchaseLabel}
            value={input.unitPrice}
            onChange={(value) => update('unitPrice', value)}
            error={errors.unitPrice}
            suffix={currencies[input.currency]?.symbol}
            hint="متوسط سعر الوحدة الواحدة عند الشراء."
          />
          <NumberField
            id="feedCareCost"
            label={project.feedLabel}
            value={input.feedCareCost}
            onChange={(value) => update('feedCareCost', value)}
            error={errors.feedCareCost}
            suffix={currencies[input.currency]?.symbol}
            hint="إجمالي التكلفة لجميع الوحدات طوال الدورة."
          />
          <NumberField
            id="salePrice"
            label={project.saleLabel}
            value={input.salePrice}
            onChange={(value) => update('salePrice', value)}
            error={errors.salePrice}
            suffix={currencies[input.currency]?.symbol}
            hint="صافي القيمة المتوقعة للوحدة القابلة للبيع."
          />
          <NumberField
            id="additionalCosts"
            label="مصاريف إضافية للدورة"
            value={input.additionalCosts}
            onChange={(value) => update('additionalCosts', value)}
            error={errors.additionalCosts}
            suffix={currencies[input.currency]?.symbol}
            hint={project.additionalHint}
          />
          <NumberField
            id="mortalityRate"
            label="نسبة النافع أو غير المبيع"
            value={input.mortalityRate}
            onChange={(value) => update('mortalityRate', value)}
            error={errors.mortalityRate}
            suffix="٪"
            max={99.99}
            hint="تُطرح نسبتها من الكمية المباعة فقط، وتبقى التكاليف كاملة."
          />

          <div className="field-shell field-span-2">
            <span className="field-label">مدة الدورة</span>
            <div className="duration-row">
              <label className={errors.duration ? 'duration-input field-error' : 'duration-input'} htmlFor="duration">
                <input
                  id="duration"
                  className="numeric-input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step={input.durationUnit === 'days' ? '1' : '0.1'}
                  placeholder="0"
                  value={input.duration === 0 ? '' : input.duration}
                  onChange={(event) => update('duration', event.target.value === '' ? 0 : Number(event.target.value))}
                />
              </label>
              <div className="segmented-control" aria-label="وحدة مدة الدورة">
                <button className={input.durationUnit === 'days' ? 'active' : ''} onClick={() => update('durationUnit', 'days')}>أيام</button>
                <button className={input.durationUnit === 'months' ? 'active' : ''} onClick={() => update('durationUnit', 'months')}>أشهر</button>
              </div>
            </div>
            {errors.duration ? <span className="error-copy">{errors.duration}</span> : <span className="field-hint">{project.durationHint}</span>}
          </div>

          <label className="field-shell field-span-2" htmlFor="currency">
            <span className="field-label">عملة الحساب</span>
            <select id="currency" value={input.currency} onChange={(event) => update('currency', event.target.value)}>
              {Object.entries(currencies).map(([code, currency]) => <option key={code} value={code}>{currency.label} ({currency.symbol})</option>)}
            </select>
          </label>
        </div>

        <div className="form-actions">
          <button className="primary-button calculate-button" onClick={runCalculation}>
            <CalculatorIcon size={20} />
            احسب الجدوى
          </button>
          <button className="secondary-button" onClick={onSave} disabled={!result || dirty} title={dirty ? 'اضغط احسب أولًا لتحديث النتائج' : undefined}>
            <Save size={18} />
            {saveLabel}
          </button>
        </div>
        {dirty && (
          <div className="inline-alert warning" role="status">
            <CircleAlert size={18} />
            تغيّرت بعض المدخلات. النتائج المعروضة للحساب السابق؛ اضغط «احسب الجدوى» لتحديثها قبل الحفظ.
          </div>
        )}
      </section>

      <section id="results-panel" className="results-panel" aria-labelledby="results-title" aria-live="polite">
        <div className="panel-heading results-heading">
          <div>
            <span className="eyebrow light">02 / قراءة النتيجة</span>
            <h2 id="results-title">قرار الدورة</h2>
          </div>
          {result && <span className={`status-pill ${result.netProfit >= 0 ? 'profit' : 'loss'}`}>{result.netProfit > 0 ? <TrendingUp size={14} /> : result.netProfit < 0 ? <TrendingDown size={14} /> : <Equal size={14} />}{result.netProfit > 0 ? 'ربح' : result.netProfit < 0 ? 'خسارة' : 'تعادل'}</span>}
        </div>

        <AnimatePresence mode="wait">
          {!result || !calculatedInput ? (
            <motion.div key="empty" className="empty-results" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <div className="empty-orbit"><Scale size={42} strokeWidth={1.25} /></div>
              <h3>النتيجة تبدأ من أرقامك</h3>
              <p>أكمل العدد والأسعار والتكاليف والمدة ثم اضغط «احسب الجدوى». لن نستخدم أسعار سوق أو بيانات تقديرية بدلًا منك.</p>
              <ul>
                <li><Check size={16} /> صافي الربح بعد كل التكاليف</li>
                <li><Check size={16} /> العائد على الاستثمار للدورة</li>
                <li><Check size={16} /> سعر وكمية التعادل</li>
                <li><Check size={16} /> الاسترداد بالشهور والسنوات</li>
              </ul>
            </motion.div>
          ) : (
            <motion.div key={inputFingerprint(calculatedInput)} className="results-content" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
              <div className={`verdict ${result.netProfit >= 0 ? 'verdict-profit' : 'verdict-loss'}`}>
                {result.netProfit >= 0 ? <ArrowUpLeft size={22} /> : <ArrowDownLeft size={22} />}
                <div><strong>{resultHeadline(result)}</strong><span>{projects[calculatedInput.type].shortLabel} · {formatInteger(calculatedInput.quantity)} {projects[calculatedInput.type].unit}</span></div>
              </div>

              <div className="metrics-grid">
                <Metric large label="صافي ربح الدورة" value={formatMoney(result.netProfit, calculatedInput.currency)} note={`الإيراد ${formatMoney(result.expectedRevenue, calculatedInput.currency)} − التكلفة ${formatMoney(result.totalCost, calculatedInput.currency)}`} icon={WalletCards} tone={result.netProfit > 0 ? 'positive' : result.netProfit < 0 ? 'negative' : 'neutral'} />
                <Metric label="العائد ROI" value={result.roi === null ? 'غير متاح' : `${formatNumber(result.roi)}٪`} note={result.annualizedRoi === null ? undefined : `مبسّط سنويًا: ${formatNumber(result.annualizedRoi)}٪`} icon={Gauge} tone={(result.roi ?? 0) >= 0 ? 'positive' : 'negative'} />
                <Metric label="سعر التعادل للوحدة" value={formatMoney(result.breakEvenPrice, calculatedInput.currency)} note="السعر الذي يجعل صافي الربح صفرًا" icon={Target} tone="amber" />
                <Metric
                  label="استرداد رأس المال"
                  value={result.paybackMonths === null ? 'لا يُسترد من الربح' : `${formatNumber(result.paybackMonths)} شهر`}
                  note={result.paybackYears === null ? 'يتطلب ربحًا صافيًا أكبر من صفر' : `${formatNumber(result.paybackYears)} سنة · ${formatInteger(result.wholePaybackCycles ?? 0)} دورة مكتملة`}
                  icon={Coins}
                  tone={result.paybackMonths === null ? 'negative' : 'neutral'}
                />
              </div>

              <div className="result-details">
                <div><span>تكلفة الشراء</span><strong>{formatMoney(result.purchaseCost, calculatedInput.currency)}</strong></div>
                <div><span>التغذية والمصاريف</span><strong>{formatMoney(result.operatingCost, calculatedInput.currency)}</strong></div>
                <div><span>المتاح للبيع</span><strong>{formatNumber(result.soldQuantity)} {project.unit}</strong></div>
                <div><span>النافع المحسوب</span><strong>{formatNumber(result.lossQuantity)} {project.unit}</strong></div>
                <div><span>هامش الربح من الإيراد</span><strong>{result.profitMargin === null ? 'غير متاح' : `${formatNumber(result.profitMargin)}٪`}</strong></div>
                <div><span>عدد مبيعات التعادل</span><strong>{result.breakEvenQuantity === null ? 'غير متاح' : `${formatInteger(result.breakEvenQuantity)} ${project.unit}`}</strong></div>
              </div>
              {!result.breakEvenReachable && result.breakEvenQuantity !== null && (
                <div className="inline-alert dark-alert"><Info size={17} />تحتاج {formatInteger(result.breakEvenQuantity)} {project.unit} لتغطية التكلفة بهذا السعر، بينما المتاح للبيع {formatNumber(result.soldQuantity)} فقط.</div>
              )}

              <div className="cost-composition">
                <div className="composition-heading"><span>توزيع رأس المال</span><span>{formatMoney(result.totalCost, calculatedInput.currency)}</span></div>
                <div className="composition-bar" aria-label={`تكلفة الشراء ${formatNumber((result.purchaseCost / result.totalCost) * 100)} بالمئة`}>
                  <motion.span className="purchase-part" initial={{ width: 0 }} animate={{ width: `${(result.purchaseCost / result.totalCost) * 100}%` }} />
                  <motion.span className="operating-part" initial={{ width: 0 }} animate={{ width: `${(result.operatingCost / result.totalCost) * 100}%` }} />
                </div>
                <div className="composition-legend"><span><i className="purchase-dot" />شراء {formatNumber((result.purchaseCost / result.totalCost) * 100, 1)}٪</span><span><i className="operating-dot" />تشغيل {formatNumber((result.operatingCost / result.totalCost) * 100, 1)}٪</span></div>
              </div>

              <div className="sensitivity-box">
                <div className="sensitivity-title"><SlidersHorizontal size={20} /><div><h3>اختبار الحساسية</h3><p>غيّر الافتراضات لترى أثرها دون تعديل الحساب الأصلي.</p></div></div>
                <label className="range-field">
                  <span>تغير سعر البيع <b>{saleChange > 0 ? '+' : ''}{formatNumber(saleChange, 0)}٪</b></span>
                  <input type="range" min="-30" max="30" step="1" value={saleChange} onChange={(event) => setSaleChange(Number(event.target.value))} style={{ '--range-progress': `${((saleChange + 30) / 60) * 100}%` } as React.CSSProperties} />
                  <small><span>−٣٠٪</span><span>+٣٠٪</span></small>
                </label>
                <label className="range-field">
                  <span>زيادة التغذية والمصاريف <b>+{formatNumber(costChange, 0)}٪</b></span>
                  <input type="range" min="0" max="50" step="1" value={costChange} onChange={(event) => setCostChange(Number(event.target.value))} style={{ '--range-progress': `${(costChange / 50) * 100}%` } as React.CSSProperties} />
                  <small><span>الحالي</span><span>+٥٠٪</span></small>
                </label>
                {scenario && (
                  <div className="scenario-result">
                    <div><span>ربح السيناريو</span><strong className={scenario.netProfit >= 0 ? 'text-profit' : 'text-loss'}>{formatMoney(scenario.netProfit, calculatedInput.currency)}</strong></div>
                    <div><span>عائد السيناريو</span><strong>{scenario.roi === null ? 'غير متاح' : `${formatNumber(scenario.roi)}٪`}</strong></div>
                    <button className="text-button" onClick={applyScenario} disabled={saleChange === 0 && costChange === 0}><Sparkles size={15} />اعتماد الافتراضات</button>
                  </div>
                )}
              </div>
              <p className="risk-note"><CircleAlert size={16} />{project.riskNote}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
