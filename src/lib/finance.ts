export type ProjectType = 'poultry' | 'cattle' | 'smallRuminants';
export type DurationUnit = 'days' | 'months';

export interface CalculationInput {
  name: string;
  type: ProjectType;
  currency: string;
  quantity: number;
  unitPrice: number;
  feedCareCost: number;
  salePrice: number;
  duration: number;
  durationUnit: DurationUnit;
  additionalCosts: number;
  mortalityRate: number;
}

export interface CalculationResult {
  purchaseCost: number;
  operatingCost: number;
  totalCost: number;
  lossQuantity: number;
  soldQuantity: number;
  expectedRevenue: number;
  netProfit: number;
  roi: number | null;
  annualizedRoi: number | null;
  profitMargin: number | null;
  breakEvenPrice: number | null;
  breakEvenQuantity: number | null;
  breakEvenReachable: boolean;
  paybackMonths: number | null;
  paybackYears: number | null;
  paybackCycles: number | null;
  wholePaybackCycles: number | null;
  durationMonths: number;
  costPerSoldUnit: number | null;
}

export interface SavedCalculation {
  id: string;
  createdAt: string;
  input: CalculationInput;
  result: CalculationResult;
}

export const emptyInput: CalculationInput = {
  name: '',
  type: 'poultry',
  currency: 'EGP',
  quantity: 0,
  unitPrice: 0,
  feedCareCost: 0,
  salePrice: 0,
  duration: 0,
  durationUnit: 'days',
  additionalCosts: 0,
  mortalityRate: 0,
};

export const currencies: Record<string, { label: string; symbol: string }> = {
  EGP: { label: 'جنيه مصري', symbol: 'ج.م' },
  SAR: { label: 'ريال سعودي', symbol: 'ر.س' },
  AED: { label: 'درهم إماراتي', symbol: 'د.إ' },
  KWD: { label: 'دينار كويتي', symbol: 'د.ك' },
  USD: { label: 'دولار أمريكي', symbol: '$' },
};

export function durationInMonths(input: Pick<CalculationInput, 'duration' | 'durationUnit'>) {
  return input.durationUnit === 'days' ? input.duration / 30 : input.duration;
}

export function calculate(input: CalculationInput): CalculationResult {
  const purchaseCost = input.quantity * input.unitPrice;
  const operatingCost = input.feedCareCost + input.additionalCosts;
  const totalCost = purchaseCost + operatingCost;
  const lossQuantity = input.quantity * (input.mortalityRate / 100);
  const soldQuantity = Math.max(0, input.quantity - lossQuantity);
  const expectedRevenue = soldQuantity * input.salePrice;
  const netProfit = expectedRevenue - totalCost;
  const durationMonths = durationInMonths(input);
  const roi = totalCost > 0 ? (netProfit / totalCost) * 100 : null;
  const annualizedRoi = totalCost > 0 && durationMonths > 0
    ? (netProfit / totalCost) * (12 / durationMonths) * 100
    : null;
  const profitMargin = expectedRevenue > 0 ? (netProfit / expectedRevenue) * 100 : null;
  const breakEvenPrice = soldQuantity > 0 ? totalCost / soldQuantity : null;
  const rawBreakEvenQuantity = input.salePrice > 0 ? totalCost / input.salePrice : null;
  const breakEvenQuantity = rawBreakEvenQuantity === null ? null : Math.ceil(rawBreakEvenQuantity);
  const paybackCycles = netProfit > 0 && durationMonths > 0 ? totalCost / netProfit : null;

  return {
    purchaseCost,
    operatingCost,
    totalCost,
    lossQuantity,
    soldQuantity,
    expectedRevenue,
    netProfit,
    roi,
    annualizedRoi,
    profitMargin,
    breakEvenPrice,
    breakEvenQuantity,
    breakEvenReachable: breakEvenQuantity !== null && breakEvenQuantity <= soldQuantity,
    paybackMonths: paybackCycles === null ? null : paybackCycles * durationMonths,
    paybackYears: paybackCycles === null ? null : (paybackCycles * durationMonths) / 12,
    paybackCycles,
    wholePaybackCycles: paybackCycles === null ? null : Math.ceil(paybackCycles),
    durationMonths,
    costPerSoldUnit: soldQuantity > 0 ? totalCost / soldQuantity : null,
  };
}

export function scenarioInput(
  input: CalculationInput,
  saleChange: number,
  operatingCostChange: number,
): CalculationInput {
  return {
    ...input,
    salePrice: input.salePrice * (1 + saleChange / 100),
    feedCareCost: input.feedCareCost * (1 + operatingCostChange / 100),
    additionalCosts: input.additionalCosts * (1 + operatingCostChange / 100),
  };
}

export function validateInput(input: CalculationInput) {
  const errors: Partial<Record<keyof CalculationInput, string>> = {};
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) errors.quantity = 'أدخل عددًا صحيحًا أكبر من صفر.';
  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) errors.unitPrice = 'أدخل سعر شراء صحيحًا، ويمكن أن يكون صفرًا.';
  if (!Number.isFinite(input.feedCareCost) || input.feedCareCost < 0) errors.feedCareCost = 'أدخل تكلفة لا تقل عن صفر.';
  if (!Number.isFinite(input.additionalCosts) || input.additionalCosts < 0) errors.additionalCosts = 'أدخل مصاريف لا تقل عن صفر.';
  if (!Number.isFinite(input.salePrice) || input.salePrice <= 0) errors.salePrice = 'أدخل سعر بيع متوقعًا أكبر من صفر.';
  if (!Number.isFinite(input.duration) || input.duration <= 0) errors.duration = 'أدخل مدة أكبر من صفر.';
  if (input.durationUnit === 'days' && !Number.isInteger(input.duration)) errors.duration = 'عدد الأيام يجب أن يكون عددًا صحيحًا.';
  if (!Number.isFinite(input.mortalityRate) || input.mortalityRate < 0 || input.mortalityRate >= 100) {
    errors.mortalityRate = 'نسبة النافع من 0 إلى أقل من 100.';
  }
  if (input.quantity * input.unitPrice + input.feedCareCost + input.additionalCosts <= 0) {
    errors.unitPrice = 'يجب أن تكون التكلفة الإجمالية أكبر من صفر.';
  }
  return errors;
}

const plainNumber = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
const integerNumber = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 });

export function formatNumber(value: number | null, maximumFractionDigits = 2) {
  if (value === null || !Number.isFinite(value)) return 'غير متاح';
  return new Intl.NumberFormat('ar-EG', { maximumFractionDigits }).format(value);
}

export function formatMoney(value: number | null, currency = 'EGP') {
  if (value === null || !Number.isFinite(value)) return 'غير متاح';
  return `${plainNumber.format(value)} ${currencies[currency]?.symbol ?? currency}`;
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat('ar-EG', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatInteger(value: number) {
  return integerNumber.format(value);
}

export function displayName(input: CalculationInput, typeLabel: string) {
  return input.name.trim() || `مشروع ${typeLabel}`;
}

export function inputFingerprint(input: CalculationInput) {
  return JSON.stringify(input);
}

export function resultHeadline(result: CalculationResult) {
  if (result.netProfit > 0) return 'الدورة مربحة وفق هذه المدخلات';
  if (result.netProfit < 0) return 'الدورة خاسرة وفق هذه المدخلات';
  return 'الدورة عند نقطة التعادل';
}
