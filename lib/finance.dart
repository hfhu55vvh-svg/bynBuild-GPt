import 'dart:convert';
import 'dart:math' as math;
import 'package:intl/intl.dart';

enum ProjectType { poultry, cattle, smallRuminants }
enum DurationUnit { days, months }

class ProjectInfo {
  const ProjectInfo(this.label, this.shortLabel, this.unit, this.description,
      this.purchaseLabel, this.saleLabel, this.feedLabel, this.tips);
  final String label;
  final String shortLabel;
  final String unit;
  final String description;
  final String purchaseLabel;
  final String saleLabel;
  final String feedLabel;
  final List<String> tips;
}

const projectInfo = <ProjectType, ProjectInfo>{
  ProjectType.poultry: ProjectInfo(
    'مشروع دواجن', 'دواجن', 'طائر',
    'دورة تسمين من شراء الكتاكيت حتى البيع، مع احتساب النافع والعلف والرعاية.',
    'سعر الكتكوت أو الطائر', 'سعر بيع الطائر المتوقع', 'العلف والرعاية لكل الدورة',
    [
      'أدخل تكلفة العلف والرعاية كإجمالي للدورة، وليس تكلفة اليوم أو الشيكارة.',
      'إذا كان البيع بالكيلو، حوّل متوسط الوزن والسعر إلى صافي قيمة للطائر.',
      'النافع يقلل الإيراد ولا يحذف تكلفة الشراء أو العلف المستهلك.',
    ],
  ),
  ProjectType.cattle: ProjectInfo(
    'مشروع عجول', 'عجول', 'رأس',
    'جدوى تسمين العجول من رأس مال الشراء والعلف والرعاية حتى صافي قيمة البيع.',
    'سعر شراء العجل', 'صافي سعر بيع الرأس المتوقع', 'العلف والرعاية لكل الرؤوس',
    [
      'التغذية والرعاية إجمالي لجميع الرؤوس طوال الدورة، لا تكلفة الرأس الواحد.',
      'لا تكرر عمولة البيع: اخصمها من سعر البيع أو أضفها للمصاريف مرة واحدة.',
      'طول الدورة يربط السيولة؛ قارن مدة الاسترداد وليس صافي الربح وحده.',
    ],
  ),
  ProjectType.smallRuminants: ProjectInfo(
    'مشروع ماعز وأغنام', 'ماعز وأغنام', 'رأس',
    'دورة تسمين الماعز أو الأغنام مع تكاليف المرعى والعلف والرعاية والنافع.',
    'سعر شراء الرأس', 'صافي سعر بيع الرأس المتوقع', 'العلف والمرعى والرعاية للدورة',
    [
      'وحّد الفئة والعمر والوزن داخل الحساب حتى يكون متوسط السعر ذا معنى.',
      'أنشئ حسابًا منفصلًا للمجموعات مختلفة الأسعار ثم قارن بينها.',
      'لا تضيف قيمة المواليد تلقائيًا؛ احسبها في دورة مستقلة لتجنب خلط الإيرادات.',
    ],
  ),
};

const currencies = <String, String>{
  'EGP': 'ج.م',
  'SAR': 'ر.س',
  'AED': 'د.إ',
  'KWD': 'د.ك',
  'USD': '\$',
};

const currencyNames = <String, String>{
  'EGP': 'جنيه مصري',
  'SAR': 'ريال سعودي',
  'AED': 'درهم إماراتي',
  'KWD': 'دينار كويتي',
  'USD': 'دولار أمريكي',
};

class CalculationInput {
  const CalculationInput({
    this.name = '',
    this.type = ProjectType.poultry,
    this.currency = 'EGP',
    this.quantity = 0,
    this.unitPrice = 0,
    this.feedCareCost = 0,
    this.salePrice = 0,
    this.duration = 0,
    this.durationUnit = DurationUnit.days,
    this.additionalCosts = 0,
    this.mortalityRate = 0,
  });

  final String name;
  final ProjectType type;
  final String currency;
  final int quantity;
  final double unitPrice;
  final double feedCareCost;
  final double salePrice;
  final double duration;
  final DurationUnit durationUnit;
  final double additionalCosts;
  final double mortalityRate;

  double get durationMonths => durationUnit == DurationUnit.days ? duration / 30 : duration;
  String get displayName => name.trim().isEmpty ? 'مشروع ${projectInfo[type]!.shortLabel}' : name.trim();
  String get fingerprint => jsonEncode(toJson());

  Map<String, dynamic> toJson() => {
        'name': name,
        'type': type.name,
        'currency': currency,
        'quantity': quantity,
        'unitPrice': unitPrice,
        'feedCareCost': feedCareCost,
        'salePrice': salePrice,
        'duration': duration,
        'durationUnit': durationUnit.name,
        'additionalCosts': additionalCosts,
        'mortalityRate': mortalityRate,
      };

  static double _number(dynamic value) => value is num && value.isFinite ? value.toDouble() : 0;

  factory CalculationInput.fromJson(Map<String, dynamic> json) {
    final type = ProjectType.values.firstWhere((item) => item.name == json['type'], orElse: () => ProjectType.poultry);
    final unit = DurationUnit.values.firstWhere((item) => item.name == json['durationUnit'], orElse: () => DurationUnit.days);
    final currency = currencies.containsKey(json['currency']) ? json['currency'] as String : 'EGP';
    return CalculationInput(
      name: json['name'] is String ? (json['name'] as String).substring(0, math.min(70, (json['name'] as String).length)) : '',
      type: type,
      currency: currency,
      quantity: _number(json['quantity']).round().clamp(0, 1000000000).toInt(),
      unitPrice: math.max(0.0, _number(json['unitPrice'])),
      feedCareCost: math.max(0.0, _number(json['feedCareCost'])),
      salePrice: math.max(0.0, _number(json['salePrice'])),
      duration: math.max(0.0, _number(json['duration'])),
      durationUnit: unit,
      additionalCosts: math.max(0.0, _number(json['additionalCosts'])),
      mortalityRate: _number(json['mortalityRate']).clamp(0.0, 99.99).toDouble(),
    );
  }
}

class CalculationResult {
  const CalculationResult({
    required this.purchaseCost,
    required this.operatingCost,
    required this.totalCost,
    required this.lossQuantity,
    required this.soldQuantity,
    required this.expectedRevenue,
    required this.netProfit,
    required this.roi,
    required this.annualizedRoi,
    required this.profitMargin,
    required this.breakEvenPrice,
    required this.breakEvenQuantity,
    required this.breakEvenReachable,
    required this.paybackMonths,
    required this.paybackYears,
    required this.wholePaybackCycles,
    required this.durationMonths,
  });

  final double purchaseCost;
  final double operatingCost;
  final double totalCost;
  final double lossQuantity;
  final double soldQuantity;
  final double expectedRevenue;
  final double netProfit;
  final double? roi;
  final double? annualizedRoi;
  final double? profitMargin;
  final double? breakEvenPrice;
  final int? breakEvenQuantity;
  final bool breakEvenReachable;
  final double? paybackMonths;
  final double? paybackYears;
  final int? wholePaybackCycles;
  final double durationMonths;
}

CalculationResult calculate(CalculationInput input) {
  final purchase = input.quantity * input.unitPrice;
  final operating = input.feedCareCost + input.additionalCosts;
  final total = purchase + operating;
  final losses = input.quantity * input.mortalityRate / 100;
  final sold = math.max(0.0, input.quantity - losses);
  final revenue = sold * input.salePrice;
  final profit = revenue - total;
  final months = input.durationMonths;
  final cycles = profit > 0 && months > 0 ? total / profit : null;
  final rawBreakEven = input.salePrice > 0 ? total / input.salePrice : null;
  final breakEvenQuantity = rawBreakEven == null ? null : rawBreakEven.ceil();
  return CalculationResult(
    purchaseCost: purchase,
    operatingCost: operating,
    totalCost: total,
    lossQuantity: losses,
    soldQuantity: sold,
    expectedRevenue: revenue,
    netProfit: profit,
    roi: total > 0 ? profit / total * 100 : null,
    annualizedRoi: total > 0 && months > 0 ? profit / total * (12 / months) * 100 : null,
    profitMargin: revenue > 0 ? profit / revenue * 100 : null,
    breakEvenPrice: sold > 0 ? total / sold : null,
    breakEvenQuantity: breakEvenQuantity,
    breakEvenReachable: breakEvenQuantity != null && breakEvenQuantity <= sold,
    paybackMonths: cycles == null ? null : cycles * months,
    paybackYears: cycles == null ? null : cycles * months / 12,
    wholePaybackCycles: cycles == null ? null : cycles.ceil(),
    durationMonths: months,
  );
}

class SavedCalculation {
  const SavedCalculation({required this.id, required this.createdAt, required this.input});
  final String id;
  final DateTime createdAt;
  final CalculationInput input;
  CalculationResult get result => calculate(input);

  Map<String, dynamic> toJson() => {
        'id': id,
        'createdAt': createdAt.toIso8601String(),
        'input': input.toJson(),
      };

  factory SavedCalculation.fromJson(Map<String, dynamic> json) {
    final rawInput = json['input'];
    if (rawInput is! Map) throw const FormatException('مدخلات السجل غير صالحة');
    final input = CalculationInput.fromJson(Map<String, dynamic>.from(rawInput));
    if (input.quantity <= 0 || input.salePrice <= 0 || input.duration <= 0 ||
        input.quantity * input.unitPrice + input.feedCareCost + input.additionalCosts <= 0) {
      throw const FormatException('قيم السجل غير مكتملة');
    }
    return SavedCalculation(
      id: json['id'] is String && (json['id'] as String).isNotEmpty
          ? json['id'] as String
          : DateTime.now().microsecondsSinceEpoch.toString(),
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? DateTime.now(),
      input: input,
    );
  }
}

class Fmt {
  static final _number = NumberFormat('#,##0.##', 'ar');
  static final _integer = NumberFormat('#,##0', 'ar');
  static String number(num? value) => value == null || !value.isFinite ? 'غير متاح' : _number.format(value);
  static String integer(num? value) => value == null || !value.isFinite ? 'غير متاح' : _integer.format(value);
  static String money(num? value, String currency) => value == null || !value.isFinite
      ? 'غير متاح'
      : '${_number.format(value)} ${currencies[currency] ?? currency}';
  static String percent(num? value) => value == null || !value.isFinite ? 'غير متاح' : '${_number.format(value)}٪';
}
