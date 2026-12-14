import { useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  Beef,
  Bird,
  BookOpen,
  Check,
  ChevronDown,
  CircleDollarSign,
  CloudOff,
  Coins,
  Feather,
  Gauge,
  Layers3,
  PawPrint,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
  Wheat,
} from 'lucide-react';
import { faq, formulaGuide, projects } from '../data';
import { formatMoney, formatNumber, type CalculationInput, type CalculationResult, type ProjectType } from '../lib/finance';

export function SectionReveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 70, clipPath: 'inset(0 0 20% 0)' }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.75, delay, ease: [0.22, 1, 0.36, 1] }}
    >{children}</motion.div>
  );
}

interface HeroProps {
  onStart: () => void;
  onRecords: () => void;
  savedCount: number;
  result: CalculationResult | null;
  calculatedInput: CalculationInput | null;
}

export function Hero({ onStart, onRecords, savedCount, result, calculatedInput }: HeroProps) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const contentY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -110]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);
  const visualY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 190]);
  const visualScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 0.72]);
  const visualRotate = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -9]);
  const backgroundScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.22]);
  const roiRing = result?.roi === null || !result ? 0 : Math.min(100, Math.abs(result.roi));

  return (
    <section ref={ref} className="hero" aria-labelledby="hero-title">
      <motion.div className="hero-background" style={{ scale: backgroundScale }}>
        <div className="hero-glow glow-one" />
        <div className="hero-glow glow-two" />
        <div className="topography" />
        <div className="grain" />
      </motion.div>
      <motion.div className="hero-inner" style={{ y: contentY, opacity: contentOpacity }}>
        <div className="hero-copy">
          <motion.div className="hero-kicker" initial={reduce ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}><span><Feather size={14} />ميزان الماشية</span><i />حاسبة جدوى الدورات الحيوانية</motion.div>
          <h1 id="hero-title">
            <span className="headline-mask"><motion.span initial={reduce ? false : { y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}>الربح مش حظ.</motion.span></span>
            <span className="headline-mask accent-line"><motion.span initial={reduce ? false : { y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.23, ease: [0.22, 1, 0.36, 1] }}>الربح حساب.</motion.span></span>
          </h1>
          <motion.p className="hero-description" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.7 }}>احسب جدوى الدواجن والعجول والماعز والأغنام من أرقامك أنت. اعرف الربح والعائد والتعادل ومتى يعود رأس مالك—قبل أن تبدأ الدورة.</motion.p>
          <motion.div className="hero-actions" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.68, duration: 0.6 }}>
            <button className="hero-primary" onClick={onStart}>ابدأ حساب دورتك<ArrowLeft size={20} /></button>
            <button className="hero-secondary" onClick={onRecords}><Layers3 size={18} />دفتر الحسابات{savedCount > 0 && <b>{formatNumber(savedCount, 0)}</b>}</button>
          </motion.div>
          <motion.div className="hero-assurances" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}><span><CloudOff size={15} />يعمل دون إنترنت</span><span><ShieldCheck size={15} />بياناتك على جهازك</span><span><Check size={15} />بدون أسعار افتراضية</span></motion.div>
        </div>

        <motion.div className="hero-visual-wrap" style={{ y: visualY, scale: visualScale, rotate: visualRotate }}>
          <motion.div className="hero-visual" initial={reduce ? false : { opacity: 0, scale: 0.75, rotate: 8 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 1.1, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <div className="visual-grid" />
            <div className="orbit orbit-outer"><span className="orbit-node node-buy"><Wallet size={18} /><em>شراء</em></span><span className="orbit-node node-feed"><Wheat size={18} /><em>تغذية</em></span><span className="orbit-node node-sell"><CircleDollarSign size={18} /><em>بيع</em></span></div>
            <div className="orbit orbit-inner" />
            <div className="roi-disc" style={{ '--roi-angle': `${roiRing * 3.6}deg` } as React.CSSProperties}>
              <div className="roi-disc-inner">
                {result && calculatedInput ? (
                  <>
                    <span>آخر عائد محسوب</span>
                    <strong className={result.netProfit < 0 ? 'negative-roi' : ''}>{result.roi === null ? '—' : `${formatNumber(result.roi, 1)}٪`}</strong>
                    <small>ROI للدورة</small>
                  </>
                ) : (
                  <><Scale size={34} strokeWidth={1.2} /><strong className="waiting-title">أرقامك أولًا</strong><small>لا نتائج افتراضية</small></>
                )}
              </div>
            </div>
            <div className="hero-result-card">
              <span>{result && calculatedInput ? 'صافي الربح المحسوب' : 'ما الذي ستحصل عليه؟'}</span>
              <strong>{result && calculatedInput ? formatMoney(result.netProfit, calculatedInput.currency) : 'قرار أوضح للدورة'}</strong>
              <div>{result && calculatedInput ? <><span>التكلفة {formatMoney(result.totalCost, calculatedInput.currency)}</span><span>{projects[calculatedInput.type].shortLabel}</span></> : <><span>ربح</span><i /><span>تعادل</span><i /><span>استرداد</span></>}</div>
            </div>
            <div className="floating-tag tag-local"><ShieldCheck size={16} /><span>حفظ محلي<br /><b>ومقارنة فعلية</b></span></div>
            <div className="floating-tag tag-types"><PawPrint size={16} /><span>٣ أنواع<br /><b>بمحرك موحّد</b></span></div>
          </motion.div>
        </motion.div>
      </motion.div>
      <motion.button className="scroll-cue" onClick={onStart} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} aria-label="انتقل إلى الحاسبة"><span>مرّر للحساب</span><ArrowDown size={16} /></motion.button>
    </section>
  );
}

export function FlowScene() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const convergence = (from: number) => useTransform(scrollYProgress, [0.1, 0.55, 0.8], [reduce ? 0 : from, 0, 0]);
  const leftX = convergence(-210);
  const rightX = convergence(210);
  const topY = convergence(-130);
  const bottomY = convergence(140);
  const cardsScale = useTransform(scrollYProgress, [0.1, 0.58, 0.78], [1, 0.65, 0.25]);
  const cardsOpacity = useTransform(scrollYProgress, [0.1, 0.58, 0.78], [1, 0.8, 0]);
  const coreScale = useTransform(scrollYProgress, [0.3, 0.65, 0.86], [reduce ? 1 : 0.55, 0.85, 1]);
  const coreOpacity = useTransform(scrollYProgress, [0.38, 0.66], [reduce ? 1 : 0, 1]);
  const lineDraw = useTransform(scrollYProgress, [0.15, 0.62], [0, 1]);

  return (
    <section className="flow-scene" ref={ref} aria-label="كيف تتحول المدخلات إلى قرار">
      <div className="flow-sticky">
        <div className="flow-heading"><span className="eyebrow light">من الأرقام إلى القرار</span><h2>كل جنيه له مكان.<br /><em>وكل نتيجة لها سبب.</em></h2><p>لا صندوق أسود: محرك الحساب يجمع تكلفة الدورة، يخصم النافع من الكمية المباعة، ثم يختبر الربح والتعادل والاسترداد.</p></div>
        <div className="convergence-stage">
          <svg className="flow-lines" viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden="true"><motion.path d="M85 100 C240 100 190 250 300 250" style={{ pathLength: lineDraw }} /><motion.path d="M515 100 C360 100 410 250 300 250" style={{ pathLength: lineDraw }} /><motion.path d="M85 400 C240 400 190 250 300 250" style={{ pathLength: lineDraw }} /><motion.path d="M515 400 C360 400 410 250 300 250" style={{ pathLength: lineDraw }} /></svg>
          <motion.div className="flow-card flow-purchase" style={{ x: rightX, y: topY, scale: cardsScale, opacity: cardsOpacity }}><Wallet size={22} /><span>رأس مال الشراء</span><b>العدد × سعر الوحدة</b></motion.div>
          <motion.div className="flow-card flow-operating" style={{ x: leftX, y: topY, scale: cardsScale, opacity: cardsOpacity }}><Wheat size={22} /><span>تكلفة التشغيل</span><b>علف + رعاية + مصاريف</b></motion.div>
          <motion.div className="flow-card flow-sales" style={{ x: rightX, y: bottomY, scale: cardsScale, opacity: cardsOpacity }}><CircleDollarSign size={22} /><span>الإيراد الواقعي</span><b>المتاح للبيع × السعر</b></motion.div>
          <motion.div className="flow-card flow-time" style={{ x: leftX, y: bottomY, scale: cardsScale, opacity: cardsOpacity }}><Coins size={22} /><span>عامل الزمن</span><b>مدة الدورة الفعلية</b></motion.div>
          <motion.div className="decision-core" style={{ scale: coreScale, opacity: coreOpacity }}><span><Sparkles size={16} />نتيجة قابلة للتفسير</span><h3>قرار الدورة</h3><div><b><TrendingUp size={15} />صافي الربح</b><b><Gauge size={15} />العائد</b><b><Target size={15} />التعادل</b><b><Coins size={15} />الاسترداد</b></div></motion.div>
        </div>
      </div>
    </section>
  );
}

export function GuideSection() {
  const [selectedType, setSelectedType] = useState<ProjectType>('poultry');
  const [openFormula, setOpenFormula] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const project = projects[selectedType];
  const icons = { poultry: Bird, cattle: Beef, smallRuminants: PawPrint };

  return (
    <section className="guide-section" id="guide" aria-labelledby="guide-title">
      <SectionReveal className="guide-intro"><span className="eyebrow dark"><BookOpen size={14} />دليل عملي، لا وعود ربح</span><h2 id="guide-title">افهم الرقم<br />قبل أن تطارده.</h2><p>جودة الحساب تبدأ من تعريف كل مدخل. هذه إرشادات لتجنب الازدواج وإدخال تكلفة يومية بدل إجمالي الدورة أو تجاهل أثر النافع.</p></SectionReveal>

      <SectionReveal className="animal-guide">
        <div className="guide-tabs" role="tablist" aria-label="إرشادات نوع المشروع">{(Object.keys(projects) as ProjectType[]).map((type) => { const Icon = icons[type]; return <button key={type} role="tab" aria-selected={selectedType === type} className={selectedType === type ? 'active' : ''} onClick={() => setSelectedType(type)}><Icon size={19} />{projects[type].shortLabel}</button>; })}</div>
        <motion.div className="guide-type-content" key={selectedType} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }}>
          <div><span className="guide-number">0{(Object.keys(projects) as ProjectType[]).indexOf(selectedType) + 1}</span><h3>{project.label}</h3><p>{project.description}</p><div className="guide-risk"><ShieldCheck size={18} />{project.riskNote}</div></div>
          <ol>{project.tips.map((tip, index) => <li key={tip}><span>{formatNumber(index + 1, 0)}</span><p>{tip}</p></li>)}</ol>
        </motion.div>
      </SectionReveal>

      <div className="knowledge-grid">
        <SectionReveal className="formula-section"><div className="subsection-heading"><span>المعادلات المستخدمة</span><h3>احسبها بنفسك إن أردت</h3></div><div className="accordion-list">{formulaGuide.map((item, index) => <div className={`accordion-item ${openFormula === index ? 'open' : ''}`} key={item.title}><button onClick={() => setOpenFormula(openFormula === index ? -1 : index)} aria-expanded={openFormula === index}><span><i>{formatNumber(index + 1, 0)}</i>{item.title}</span><ChevronDown size={18} /></button><motion.div initial={false} animate={{ height: openFormula === index ? 'auto' : 0, opacity: openFormula === index ? 1 : 0 }} className="accordion-content"><div><code>{item.formula}</code><p>{item.body}</p></div></motion.div></div>)}</div></SectionReveal>
        <SectionReveal className="faq-section" delay={0.1}><div className="subsection-heading"><span>أسئلة قبل أن تبدأ</span><h3>حدود الحساب بوضوح</h3></div><div className="accordion-list faq-list">{faq.map((item, index) => <div className={`accordion-item ${openFaq === index ? 'open' : ''}`} key={item.q}><button onClick={() => setOpenFaq(openFaq === index ? null : index)} aria-expanded={openFaq === index}><span>{item.q}</span><ChevronDown size={18} /></button><motion.div initial={false} animate={{ height: openFaq === index ? 'auto' : 0, opacity: openFaq === index ? 1 : 0 }} className="accordion-content"><div><p>{item.a}</p></div></motion.div></div>)}</div></SectionReveal>
      </div>
    </section>
  );
}
