import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'finance.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MizanApp());
}

class MizanApp extends StatelessWidget {
  const MizanApp({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = ColorScheme.fromSeed(seedColor: const Color(0xFF173E32));
    return MaterialApp(
      title: 'ميزان الماشية',
      debugShowCheckedModeBanner: false,
      locale: const Locale('ar'),
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: scheme.copyWith(
          primary: const Color(0xFF173E32),
          secondary: const Color(0xFF718B43),
          surface: const Color(0xFFFBFAF5),
        ),
        scaffoldBackgroundColor: const Color(0xFFF3F1E9),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFF173E32),
          foregroundColor: Colors.white,
          centerTitle: false,
        ),
        cardTheme: const CardThemeData(
          color: Color(0xFFFBFAF5),
          elevation: 0,
          margin: EdgeInsets.zero,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(18)),
            side: BorderSide(color: Color(0xFFDEE2D8)),
          ),
        ),
        inputDecorationTheme: const InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(12))),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.all(Radius.circular(12)),
            borderSide: BorderSide(color: Color(0xFFD6DCD2)),
          ),
          contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        ),
        navigationBarTheme: const NavigationBarThemeData(
          backgroundColor: Color(0xFFFBFAF5),
          indicatorColor: Color(0xFFE0EACD),
          labelTextStyle: MaterialStatePropertyAll(TextStyle(fontSize: 11)),
        ),
      ),
      builder: (context, child) => Directionality(textDirection: TextDirection.rtl, child: child!),
      home: const AppGate(),
    );
  }
}

class AppGate extends StatefulWidget {
  const AppGate({super.key});
  @override
  State<AppGate> createState() => _AppGateState();
}

class _AppGateState extends State<AppGate> {
  static const _recordsKey = 'mizan_records_v1';
  static const _draftKey = 'mizan_draft_v1';
  SharedPreferences? _preferences;
  List<SavedCalculation> _records = [];
  CalculationInput _draft = const CalculationInput();
  final Set<String> _compareIds = {};
  String? _activeId;
  String? _loadWarning;
  bool _loading = true;
  int _page = 0;
  int _calculatorSession = 0;

  @override
  void initState() {
    super.initState();
    _loadLocalData();
  }

  Future<void> _loadLocalData() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final records = <SavedCalculation>[];
      var skipped = 0;
      final rawRecords = preferences.getString(_recordsKey);
      if (rawRecords != null && rawRecords.isNotEmpty) {
        final decoded = jsonDecode(rawRecords);
        if (decoded is List) {
          for (final item in decoded) {
            try {
              if (item is Map) records.add(SavedCalculation.fromJson(Map<String, dynamic>.from(item)));
            } catch (_) {
              skipped++;
            }
          }
        }
      }
      records.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      CalculationInput draft = const CalculationInput();
      final rawDraft = preferences.getString(_draftKey);
      if (rawDraft != null && rawDraft.isNotEmpty) {
        final decodedDraft = jsonDecode(rawDraft);
        if (decodedDraft is Map) draft = CalculationInput.fromJson(Map<String, dynamic>.from(decodedDraft));
      }
      if (!mounted) return;
      setState(() {
        _preferences = preferences;
        _records = records;
        _draft = draft;
        _loadWarning = skipped > 0 ? 'تم تجاهل $skipped سجل تالف أثناء قراءة التخزين المحلي.' : null;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadWarning = 'تعذّر قراءة التخزين المحلي. يمكنك الحساب، لكن احتفظ بنسخة من أرقامك قبل إغلاق التطبيق.';
        _loading = false;
      });
    }
    if (_loadWarning != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _message(_loadWarning!, error: true));
    }
  }

  void _message(String message, {bool error = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text(message),
        backgroundColor: error ? const Color(0xFF9E3F38) : const Color(0xFF173E32),
        behavior: SnackBarBehavior.floating,
      ));
  }

  Future<bool> _persistRecords(List<SavedCalculation> next) async {
    try {
      final preferences = _preferences ?? await SharedPreferences.getInstance();
      final saved = await preferences.setString(_recordsKey, jsonEncode(next.map((item) => item.toJson()).toList()));
      if (!saved) throw Exception('storage-failed');
      if (!mounted) return false;
      setState(() {
        _preferences = preferences;
        _records = next;
      });
      return true;
    } catch (_) {
      _message('تعذّر الحفظ على الجهاز. تحقق من مساحة التخزين وحاول مرة أخرى.', error: true);
      return false;
    }
  }

  Future<void> _saveDraft(CalculationInput input) async {
    _draft = input;
    try {
      final preferences = _preferences ?? await SharedPreferences.getInstance();
      _preferences = preferences;
      await preferences.setString(_draftKey, jsonEncode(input.toJson()));
    } catch (_) {
      // The calculator remains usable in memory; saved records report storage errors explicitly.
    }
  }

  Future<void> _saveCalculation(CalculationInput input) async {
    final now = DateTime.now();
    SavedCalculation? existing;
    if (_activeId != null) {
      for (final item in _records) {
        if (item.id == _activeId) {
          existing = item;
          break;
        }
      }
    }
    final record = SavedCalculation(
      id: existing?.id ?? '${now.microsecondsSinceEpoch}',
      createdAt: now,
      input: input,
    );
    final next = existing == null
        ? [record, ..._records]
        : _records.map((item) => item.id == record.id ? record : item).toList();
    if (await _persistRecords(next)) {
      setState(() => _activeId = record.id);
      _message(existing == null ? 'تم حفظ الحساب على الجهاز.' : 'تم حفظ تعديلات الحساب.');
    }
  }

  void _openRecord(SavedCalculation record) {
    setState(() {
      _activeId = record.id;
      _draft = record.input;
      _calculatorSession++;
      _page = 0;
    });
    _saveDraft(record.input);
  }

  Future<void> _duplicateRecord(SavedCalculation record) async {
    final copyName = 'نسخة من ${record.input.displayName}';
    final copy = SavedCalculation(
      id: '${DateTime.now().microsecondsSinceEpoch}',
      createdAt: DateTime.now(),
      input: CalculationInput(
        name: copyName.substring(0, copyName.length > 70 ? 70 : copyName.length),
        type: record.input.type,
        currency: record.input.currency,
        quantity: record.input.quantity,
        unitPrice: record.input.unitPrice,
        feedCareCost: record.input.feedCareCost,
        salePrice: record.input.salePrice,
        duration: record.input.duration,
        durationUnit: record.input.durationUnit,
        additionalCosts: record.input.additionalCosts,
        mortalityRate: record.input.mortalityRate,
      ),
    );
    if (await _persistRecords([copy, ..._records])) _message('تم إنشاء نسخة مستقلة من الحساب.');
  }

  Future<void> _deleteRecord(SavedCalculation record) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('حذف هذا الحساب؟'),
        content: Text('سيُحذف «${record.input.displayName}» نهائيًا من هذا الجهاز. لا يمكن التراجع.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('حذف نهائيًا')),
        ],
      ),
    );
    if (confirmed != true) return;
    if (await _persistRecords(_records.where((item) => item.id != record.id).toList())) {
      setState(() {
        _compareIds.remove(record.id);
        if (_activeId == record.id) _activeId = null;
      });
      _message('تم حذف الحساب.');
    }
  }

  void _toggleCompare(String id) {
    setState(() {
      if (_compareIds.contains(id)) {
        _compareIds.remove(id);
      } else if (_compareIds.length < 3) {
        _compareIds.add(id);
      }
    });
    if (!_compareIds.contains(id) && _compareIds.length >= 3) {
      _message('يمكن مقارنة ثلاثة حسابات كحد أقصى.');
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final pages = [
      CalculatorPage(
        key: ValueKey(_calculatorSession),
        initialInput: _draft,
        activeId: _activeId,
        onDraftChanged: _saveDraft,
        onSave: _saveCalculation,
        onReset: () => setState(() => _activeId = null),
        message: _message,
      ),
      RecordsPage(
        records: _records,
        compareIds: _compareIds,
        onToggleCompare: _toggleCompare,
        onOpen: _openRecord,
        onDuplicate: _duplicateRecord,
        onDelete: _deleteRecord,
        onStart: () => setState(() => _page = 0),
        onCompare: () => setState(() => _page = 2),
      ),
      ComparePage(
        records: _records,
        compareIds: _compareIds,
        onToggleCompare: _toggleCompare,
        onOpenRecords: () => setState(() => _page = 1),
      ),
      const GuidePage(),
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Row(children: [
          Icon(Icons.balance, size: 27),
          SizedBox(width: 10),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('ميزان الماشية', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
            Text('جدوى الدورة بأرقامك، لا بتخمين السوق', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w400)),
          ]),
        ]),
      ),
      body: SafeArea(top: false, child: IndexedStack(index: _page, children: pages)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _page,
        onDestinationSelected: (index) => setState(() => _page = index),
        destinations: [
          const NavigationDestination(icon: Icon(Icons.calculate_outlined), selectedIcon: Icon(Icons.calculate), label: 'الحاسبة'),
          NavigationDestination(icon: Badge(isLabelVisible: _records.isNotEmpty, label: Text('${_records.length}'), child: const Icon(Icons.folder_outlined)), selectedIcon: const Icon(Icons.folder), label: 'المحفوظات'),
          NavigationDestination(icon: Badge(isLabelVisible: _compareIds.isNotEmpty, label: Text('${_compareIds.length}'), child: const Icon(Icons.compare_arrows)), label: 'المقارنة'),
          const NavigationDestination(icon: Icon(Icons.menu_book_outlined), selectedIcon: Icon(Icons.menu_book), label: 'الدليل'),
        ],
      ),
    );
  }
}

String normalizeDigits(String value) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  var normalized = value.trim().replaceAll('٫', '.').replaceAll(',', '.');
  for (var i = 0; i < 10; i++) {
    normalized = normalized.replaceAll(arabic[i], '$i').replaceAll(persian[i], '$i');
  }
  return normalized;
}

double? parseNumber(String value) => double.tryParse(normalizeDigits(value));
String numberText(num value) => value == 0 ? '' : (value == value.roundToDouble() ? value.toInt().toString() : value.toString());

class CalculatorPage extends StatefulWidget {
  const CalculatorPage({
    super.key,
    required this.initialInput,
    required this.activeId,
    required this.onDraftChanged,
    required this.onSave,
    required this.onReset,
    required this.message,
  });
  final CalculationInput initialInput;
  final String? activeId;
  final Future<void> Function(CalculationInput input) onDraftChanged;
  final Future<void> Function(CalculationInput input) onSave;
  final VoidCallback onReset;
  final void Function(String message, {bool error}) message;

  @override
  State<CalculatorPage> createState() => _CalculatorPageState();
}

class _CalculatorPageState extends State<CalculatorPage> {
  final _formKey = GlobalKey<FormState>();
  final _resultsKey = GlobalKey();
  late final TextEditingController _name;
  late final TextEditingController _quantity;
  late final TextEditingController _unitPrice;
  late final TextEditingController _feed;
  late final TextEditingController _sale;
  late final TextEditingController _duration;
  late final TextEditingController _additional;
  late final TextEditingController _mortality;
  late ProjectType _type;
  late String _currency;
  late DurationUnit _durationUnit;
  CalculationInput? _calculated;
  CalculationResult? _result;
  Timer? _draftTimer;
  bool _suspendListeners = false;
  String? _formError;
  double _saleChange = 0;
  double _costChange = 0;
  bool _saving = false;

  List<TextEditingController> get _controllers => [_name, _quantity, _unitPrice, _feed, _sale, _duration, _additional, _mortality];

  @override
  void initState() {
    super.initState();
    final input = widget.initialInput;
    _name = TextEditingController(text: input.name);
    _quantity = TextEditingController(text: numberText(input.quantity));
    _unitPrice = TextEditingController(text: numberText(input.unitPrice));
    _feed = TextEditingController(text: numberText(input.feedCareCost));
    _sale = TextEditingController(text: numberText(input.salePrice));
    _duration = TextEditingController(text: numberText(input.duration));
    _additional = TextEditingController(text: numberText(input.additionalCosts));
    _mortality = TextEditingController(text: numberText(input.mortalityRate));
    _type = input.type;
    _currency = input.currency;
    _durationUnit = input.durationUnit;
    if (_calculated == null && input.quantity > 0 && input.salePrice > 0 && input.duration > 0) {
      _calculated = input;
      _result = calculate(input);
    }
    for (final controller in _controllers) {
      controller.addListener(_changed);
    }
  }

  @override
  void dispose() {
    _draftTimer?.cancel();
    for (final controller in _controllers) {
      controller.dispose();
    }
    super.dispose();
  }

  CalculationInput _readInput() => CalculationInput(
        name: _name.text.trim(),
        type: _type,
        currency: _currency,
        quantity: int.tryParse(normalizeDigits(_quantity.text)) ?? 0,
        unitPrice: parseNumber(_unitPrice.text) ?? 0,
        feedCareCost: parseNumber(_feed.text) ?? 0,
        salePrice: parseNumber(_sale.text) ?? 0,
        duration: parseNumber(_duration.text) ?? 0,
        durationUnit: _durationUnit,
        additionalCosts: parseNumber(_additional.text) ?? 0,
        mortalityRate: parseNumber(_mortality.text) ?? 0,
      );

  void _changed() {
    if (_suspendListeners || !mounted) return;
    setState(() => _formError = null);
    _draftTimer?.cancel();
    _draftTimer = Timer(const Duration(milliseconds: 450), () => widget.onDraftChanged(_readInput()));
  }

  void _selectionChanged() {
    _changed();
    widget.onDraftChanged(_readInput());
  }

  String? _nonNegative(String? value, {bool mandatory = false}) {
    final number = parseNumber(value ?? '');
    if (number == null) return mandatory ? 'أدخل قيمة صحيحة.' : null;
    if (number < 0) return 'القيمة لا تقل عن صفر.';
    return null;
  }

  String? _positive(String? value) {
    final number = parseNumber(value ?? '');
    if (number == null || number <= 0) return 'أدخل قيمة أكبر من صفر.';
    return null;
  }

  String? _validateQuantity(String? value) {
    final quantity = int.tryParse(normalizeDigits(value ?? ''));
    if (quantity == null || quantity <= 0) return 'أدخل عددًا صحيحًا أكبر من صفر.';
    return null;
  }

  String? _validateDuration(String? value) {
    final duration = parseNumber(value ?? '');
    if (duration == null || duration <= 0) return 'أدخل مدة أكبر من صفر.';
    if (_durationUnit == DurationUnit.days && duration != duration.roundToDouble()) return 'عدد الأيام يجب أن يكون صحيحًا.';
    return null;
  }

  String? _validateMortality(String? value) {
    if ((value ?? '').trim().isEmpty) return null;
    final mortality = parseNumber(value ?? '');
    if (mortality == null || mortality < 0 || mortality >= 100) return 'أدخل نسبة من 0 إلى أقل من 100.';
    return null;
  }

  void _calculate() {
    FocusScope.of(context).unfocus();
    final valid = _formKey.currentState?.validate() ?? false;
    final input = _readInput();
    if (!valid) return;
    if (input.quantity * input.unitPrice + input.feedCareCost + input.additionalCosts <= 0) {
      setState(() => _formError = 'يجب أن تكون التكلفة الإجمالية أكبر من صفر.');
      return;
    }
    setState(() {
      _formError = null;
      _calculated = input;
      _result = calculate(input);
      _saleChange = 0;
      _costChange = 0;
    });
    widget.onDraftChanged(input);
    widget.message('تم حساب الدورة من مدخلاتك.');
    if (MediaQuery.sizeOf(context).width < 850) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final resultContext = _resultsKey.currentContext;
        if (resultContext != null) Scrollable.ensureVisible(resultContext, duration: const Duration(milliseconds: 350));
      });
    }
  }

  Future<void> _save() async {
    if (_calculated == null || _result == null || _isDirty || _saving) return;
    setState(() => _saving = true);
    await widget.onSave(_calculated!);
    if (mounted) setState(() => _saving = false);
  }

  bool get _isDirty => _calculated != null && _calculated!.fingerprint != _readInput().fingerprint;

  Future<void> _reset() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('بدء حساب جديد؟'),
        content: const Text('سيتم مسح المسودة الحالية، ولن تتأثر الحسابات المحفوظة.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('مسح وبدء حساب')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    _suspendListeners = true;
    for (final controller in _controllers) {
      controller.clear();
    }
    setState(() {
      _type = ProjectType.poultry;
      _currency = 'EGP';
      _durationUnit = DurationUnit.days;
      _calculated = null;
      _result = null;
      _saleChange = 0;
      _costChange = 0;
      _formError = null;
    });
    _suspendListeners = false;
    widget.onReset();
    widget.onDraftChanged(const CalculationInput());
  }

  void _applyInput(CalculationInput input) {
    _suspendListeners = true;
    _name.text = input.name;
    _quantity.text = numberText(input.quantity);
    _unitPrice.text = numberText(input.unitPrice);
    _feed.text = numberText(input.feedCareCost);
    _sale.text = numberText(input.salePrice);
    _duration.text = numberText(input.duration);
    _additional.text = numberText(input.additionalCosts);
    _mortality.text = numberText(input.mortalityRate);
    setState(() {
      _type = input.type;
      _currency = input.currency;
      _durationUnit = input.durationUnit;
      _calculated = input;
      _result = calculate(input);
      _saleChange = 0;
      _costChange = 0;
    });
    _suspendListeners = false;
    widget.onDraftChanged(input);
    widget.message('تم اعتماد افتراضات الحساسية في الحساب.');
  }

  CalculationInput get _scenarioInput {
    final input = _calculated!;
    return CalculationInput(
      name: input.name,
      type: input.type,
      currency: input.currency,
      quantity: input.quantity,
      unitPrice: input.unitPrice,
      feedCareCost: input.feedCareCost * (1 + _costChange / 100),
      salePrice: input.salePrice * (1 + _saleChange / 100),
      duration: input.duration,
      durationUnit: input.durationUnit,
      additionalCosts: input.additionalCosts * (1 + _costChange / 100),
      mortalityRate: input.mortalityRate,
    );
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 900;
      final form = _buildForm();
      final results = Container(key: _resultsKey, child: _buildResults());
      return SingleChildScrollView(
        padding: EdgeInsets.all(wide ? 24 : 14),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1280),
            child: wide
                ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(flex: 11, child: form), const SizedBox(width: 18), Expanded(flex: 9, child: results)])
                : Column(children: [form, const SizedBox(height: 16), results]),
          ),
        ),
      );
    });
  }

  Widget _buildForm() {
    final info = projectInfo[_type]!;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Form(
          key: _formKey,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              const Expanded(child: Text('مدخلات الدورة', style: TextStyle(fontSize: 23, fontWeight: FontWeight.w600))),
              IconButton(onPressed: _reset, tooltip: 'حساب جديد', icon: const Icon(Icons.restart_alt)),
            ]),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: ProjectType.values.map((type) {
              final icons = {ProjectType.poultry: Icons.flutter_dash, ProjectType.cattle: Icons.agriculture_outlined, ProjectType.smallRuminants: Icons.pets_outlined};
              return ChoiceChip(
                selected: _type == type,
                onSelected: (_) {
                  setState(() => _type = type);
                  _selectionChanged();
                },
                avatar: Icon(icons[type], size: 19),
                label: Text(projectInfo[type]!.shortLabel),
              );
            }).toList()),
            const SizedBox(height: 12),
            Text(info.description, style: const TextStyle(color: Color(0xFF68756E), height: 1.7, fontSize: 12)),
            const SizedBox(height: 18),
            TextFormField(controller: _name, maxLength: 70, decoration: const InputDecoration(labelText: 'اسم الحساب (اختياري)', counterText: '')),
            const SizedBox(height: 12),
            _numberField(_quantity, 'عدد ${_type == ProjectType.poultry ? 'الطيور' : 'الرؤوس'}', _validateQuantity, suffix: info.unit, integer: true),
            _numberField(_unitPrice, info.purchaseLabel, (value) => _nonNegative(value), suffix: currencies[_currency]),
            _numberField(_feed, info.feedLabel, (value) => _nonNegative(value), suffix: currencies[_currency], hint: 'إجمالي جميع الوحدات طوال الدورة.'),
            _numberField(_sale, info.saleLabel, _positive, suffix: currencies[_currency]),
            _numberField(_additional, 'مصاريف إضافية للدورة', (value) => _nonNegative(value), suffix: currencies[_currency], hint: 'نقل، عمالة، إيجار، تحصين وعمولات لم تدخلها في بند آخر.'),
            _numberField(_mortality, 'نسبة النافع أو غير المبيع', _validateMortality, suffix: '٪', hint: 'تُطرح من الكمية المباعة وتبقى التكاليف كاملة.'),
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(children: [
                Expanded(child: TextFormField(
                  controller: _duration,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,٠-٩۰-۹]'))],
                  validator: _validateDuration,
                  decoration: const InputDecoration(labelText: 'مدة الدورة'),
                )),
                const SizedBox(width: 10),
                SizedBox(width: 120, child: DropdownButtonFormField<DurationUnit>(
                  value: _durationUnit,
                  decoration: const InputDecoration(labelText: 'الوحدة'),
                  items: const [
                    DropdownMenuItem(value: DurationUnit.days, child: Text('أيام')),
                    DropdownMenuItem(value: DurationUnit.months, child: Text('أشهر')),
                  ],
                  onChanged: (value) {
                    if (value == null) return;
                    setState(() => _durationUnit = value);
                    _selectionChanged();
                  },
                )),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: DropdownButtonFormField<String>(
                value: _currency,
                decoration: const InputDecoration(labelText: 'عملة الحساب'),
                items: currencies.keys.map((code) => DropdownMenuItem(value: code, child: Text('${currencyNames[code]} (${currencies[code]})'))).toList(),
                onChanged: (value) {
                  if (value == null) return;
                  setState(() => _currency = value);
                  _selectionChanged();
                },
              ),
            ),
            if (_formError != null) _warning(_formError!, error: true),
            if (_isDirty) _warning('تغيّرت المدخلات. اضغط «احسب الجدوى» لتحديث النتائج قبل الحفظ.'),
            Row(children: [
              Expanded(child: FilledButton.icon(onPressed: _calculate, icon: const Icon(Icons.calculate), label: const Padding(padding: EdgeInsets.symmetric(vertical: 13), child: Text('احسب الجدوى')))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton.icon(
                onPressed: _result == null || _isDirty || _saving ? null : _save,
                icon: _saving ? const SizedBox(width: 17, height: 17, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save_outlined),
                label: Padding(padding: const EdgeInsets.symmetric(vertical: 13), child: Text(widget.activeId == null ? 'حفظ الحساب' : 'حفظ التعديلات')),
              )),
            ]),
          ]),
        ),
      ),
    );
  }

  Widget _numberField(TextEditingController controller, String label, String? Function(String?) validator, {String? suffix, String? hint, bool integer = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        validator: validator,
        keyboardType: TextInputType.numberWithOptions(decimal: !integer),
        inputFormatters: [FilteringTextInputFormatter.allow(RegExp(integer ? r'[0-9٠-٩۰-۹]' : r'[0-9.,٠-٩۰-۹]'))],
        decoration: InputDecoration(labelText: label, suffixText: suffix, helperText: hint, helperMaxLines: 2),
      ),
    );
  }

  Widget _warning(String text, {bool error = false}) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: error ? const Color(0xFFF9E6E3) : const Color(0xFFF6EEDB), borderRadius: BorderRadius.circular(10)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(error ? Icons.error_outline : Icons.info_outline, size: 19, color: error ? const Color(0xFF9E3F38) : const Color(0xFF876526)),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 11, height: 1.6))),
        ]),
      );

  Widget _buildResults() {
    final result = _result;
    final input = _calculated;
    if (result == null || input == null) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 25, vertical: 55),
          child: Column(children: [
            Icon(Icons.balance, size: 60, color: Color(0xFF718B43)),
            SizedBox(height: 20),
            Text('النتيجة تبدأ من أرقامك', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w600)),
            SizedBox(height: 10),
            Text('أكمل العدد والأسعار والتكاليف والمدة ثم اضغط «احسب الجدوى». لا يستخدم التطبيق أسعار سوق أو نتائج افتراضية.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF68756E), height: 1.8)),
          ]),
        ),
      );
    }
    final scenario = calculate(_scenarioInput);
    final profitable = result.netProfit >= 0;
    return Card(
      color: const Color(0xFF0D3026),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: Text('قرار الدورة', style: TextStyle(color: Colors.white, fontSize: 23, fontWeight: FontWeight.w600))),
            Chip(
              avatar: Icon(profitable ? Icons.trending_up : Icons.trending_down, size: 17, color: profitable ? const Color(0xFFD9EF8B) : const Color(0xFFF0A197)),
              label: Text(profitable ? 'ربح' : 'خسارة'),
              backgroundColor: Colors.white10,
              labelStyle: const TextStyle(color: Colors.white),
              side: BorderSide.none,
            ),
          ]),
          const SizedBox(height: 10),
          Text(profitable ? 'الدورة مربحة وفق هذه المدخلات' : result.netProfit == 0 ? 'الدورة عند نقطة التعادل' : 'الدورة خاسرة وفق هذه المدخلات', style: TextStyle(color: profitable ? const Color(0xFFD9EF8B) : const Color(0xFFF0A197))),
          const SizedBox(height: 18),
          _resultMetric('صافي ربح الدورة', Fmt.money(result.netProfit, input.currency), Icons.payments_outlined, large: true, negative: result.netProfit < 0),
          _resultMetric('العائد على الاستثمار ROI', Fmt.percent(result.roi), Icons.donut_large, subtitle: 'العائد السنوي المبسّط: ${Fmt.percent(result.annualizedRoi)}'),
          _resultMetric('سعر التعادل للوحدة', Fmt.money(result.breakEvenPrice, input.currency), Icons.track_changes, subtitle: 'السعر الذي يجعل صافي الربح صفرًا'),
          _resultMetric('استرداد رأس المال', result.paybackMonths == null ? 'لا يُسترد من الربح' : '${Fmt.number(result.paybackMonths)} شهر', Icons.savings_outlined, subtitle: result.paybackYears == null ? 'يلزم صافي ربح أكبر من صفر' : '${Fmt.number(result.paybackYears)} سنة · ${Fmt.integer(result.wholePaybackCycles)} دورة مكتملة', negative: result.paybackMonths == null),
          const SizedBox(height: 14),
          _detail('تكلفة الشراء', Fmt.money(result.purchaseCost, input.currency)),
          _detail('التغذية والمصاريف', Fmt.money(result.operatingCost, input.currency)),
          _detail('الإيراد المتوقع', Fmt.money(result.expectedRevenue, input.currency)),
          _detail('المتاح للبيع', '${Fmt.number(result.soldQuantity)} ${projectInfo[input.type]!.unit}'),
          _detail('النافع المحسوب', Fmt.number(result.lossQuantity)),
          _detail('عدد مبيعات التعادل', result.breakEvenQuantity == null ? 'غير متاح' : Fmt.integer(result.breakEvenQuantity)),
          _detail('هامش الربح من الإيراد', Fmt.percent(result.profitMargin)),
          if (!result.breakEvenReachable) Padding(padding: const EdgeInsets.only(top: 12), child: Text('عدد التعادل أكبر من الكمية المتاحة للبيع؛ لا يتحقق التعادل بهذا السعر والكمية.', style: TextStyle(color: Color(0xFFE7C47B), fontSize: 11, height: 1.6))),
          const Divider(color: Colors.white24, height: 32),
          const Text('اختبار الحساسية', style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w600)),
          const Text('غيّر الافتراضات دون تعديل الحساب الأصلي.', style: TextStyle(color: Colors.white54, fontSize: 11)),
          const SizedBox(height: 10),
          Text('تغير سعر البيع: ${Fmt.number(_saleChange)}٪', style: const TextStyle(color: Colors.white70, fontSize: 12)),
          Slider(value: _saleChange, min: -30, max: 30, divisions: 60, label: '${Fmt.number(_saleChange)}٪', onChanged: (value) => setState(() => _saleChange = value)),
          Text('زيادة التغذية والمصاريف: +${Fmt.number(_costChange)}٪', style: const TextStyle(color: Colors.white70, fontSize: 12)),
          Slider(value: _costChange, min: 0, max: 50, divisions: 50, label: '${Fmt.number(_costChange)}٪', onChanged: (value) => setState(() => _costChange = value)),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.white10, borderRadius: BorderRadius.circular(10)),
            child: Row(children: [
              Expanded(child: Text('ربح السيناريو\n${Fmt.money(scenario.netProfit, input.currency)}', style: TextStyle(color: scenario.netProfit >= 0 ? const Color(0xFFD9EF8B) : const Color(0xFFF0A197), height: 1.8))),
              Expanded(child: Text('عائد السيناريو\n${Fmt.percent(scenario.roi)}', style: const TextStyle(color: Colors.white, height: 1.8))),
            ]),
          ),
          Align(alignment: AlignmentDirectional.centerStart, child: TextButton.icon(
            onPressed: _saleChange == 0 && _costChange == 0 ? null : () => _applyInput(_scenarioInput),
            icon: const Icon(Icons.check),
            label: const Text('اعتماد الافتراضات'),
          )),
          const SizedBox(height: 6),
          const Text('النتائج محاكاة حسابية من مدخلاتك وليست ضمانًا للربح أو استشارة بيطرية.', style: TextStyle(color: Colors.white38, fontSize: 10, height: 1.7)),
        ]),
      ),
    );
  }

  Widget _resultMetric(String label, String value, IconData icon, {String? subtitle, bool large = false, bool negative = false}) => Container(
        margin: const EdgeInsets.only(bottom: 9),
        padding: EdgeInsets.all(large ? 17 : 13),
        decoration: BoxDecoration(color: Colors.white.withOpacity(.06), border: Border.all(color: Colors.white12), borderRadius: BorderRadius.circular(12)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Expanded(child: Text(label, style: const TextStyle(color: Colors.white60, fontSize: 11))), Icon(icon, color: negative ? const Color(0xFFF0A197) : const Color(0xFFD9EF8B), size: 20)]),
          const SizedBox(height: 6),
          Text(value, style: TextStyle(color: negative ? const Color(0xFFF0A197) : large ? const Color(0xFFD9EF8B) : Colors.white, fontSize: large ? 27 : 19, fontWeight: FontWeight.w500)),
          if (subtitle != null) Padding(padding: const EdgeInsets.only(top: 5), child: Text(subtitle, style: const TextStyle(color: Colors.white38, fontSize: 10, height: 1.6))),
        ]),
      );

  Widget _detail(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(children: [Expanded(child: Text(label, style: const TextStyle(color: Colors.white54, fontSize: 11))), Flexible(child: Text(value, textAlign: TextAlign.left, style: const TextStyle(color: Colors.white70, fontSize: 11)))]),
      );
}

class RecordsPage extends StatefulWidget {
  const RecordsPage({super.key, required this.records, required this.compareIds, required this.onToggleCompare, required this.onOpen, required this.onDuplicate, required this.onDelete, required this.onStart, required this.onCompare});
  final List<SavedCalculation> records;
  final Set<String> compareIds;
  final ValueChanged<String> onToggleCompare;
  final ValueChanged<SavedCalculation> onOpen;
  final ValueChanged<SavedCalculation> onDuplicate;
  final ValueChanged<SavedCalculation> onDelete;
  final VoidCallback onStart;
  final VoidCallback onCompare;

  @override
  State<RecordsPage> createState() => _RecordsPageState();
}

class _RecordsPageState extends State<RecordsPage> {
  final _search = TextEditingController();
  ProjectType? _filter;
  String _sort = 'newest';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final query = _search.text.trim().toLowerCase();
    final filtered = widget.records.where((record) {
      return (_filter == null || record.input.type == _filter) && (query.isEmpty || record.input.displayName.toLowerCase().contains(query));
    }).toList()
      ..sort((a, b) {
        if (_sort == 'profit') return b.result.netProfit.compareTo(a.result.netProfit);
        if (_sort == 'roi') return (b.result.roi ?? -1e100).compareTo(a.result.roi ?? -1e100);
        return b.createdAt.compareTo(a.createdAt);
      });
    return ListView(padding: const EdgeInsets.all(16), children: [
      Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 1100), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('الحسابات المحفوظة (${Fmt.integer(widget.records.length)})', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w600)),
        const SizedBox(height: 5),
        const Text('كل سجل يحتفظ بالمدخلات والعملة والتاريخ على هذا الجهاز.', style: TextStyle(color: Color(0xFF68756E), fontSize: 12)),
        if (widget.records.isNotEmpty) ...[
          const SizedBox(height: 18),
          TextField(controller: _search, onChanged: (_) => setState(() {}), decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: 'ابحث باسم الحساب', suffixIcon: _search.text.isEmpty ? null : IconButton(onPressed: () { _search.clear(); setState(() {}); }, icon: const Icon(Icons.clear)))),
          const SizedBox(height: 10),
          Wrap(spacing: 10, runSpacing: 10, crossAxisAlignment: WrapCrossAlignment.center, children: [
            SizedBox(width: 190, child: DropdownButtonFormField<ProjectType?>(value: _filter, decoration: const InputDecoration(labelText: 'نوع المشروع'), items: [
              const DropdownMenuItem(value: null, child: Text('كل المشاريع')),
              ...ProjectType.values.map((type) => DropdownMenuItem(value: type, child: Text(projectInfo[type]!.shortLabel))),
            ], onChanged: (value) => setState(() => _filter = value))),
            SizedBox(width: 180, child: DropdownButtonFormField<String>(value: _sort, decoration: const InputDecoration(labelText: 'الترتيب'), items: const [
              DropdownMenuItem(value: 'newest', child: Text('الأحدث أولًا')),
              DropdownMenuItem(value: 'profit', child: Text('الأعلى ربحًا')),
              DropdownMenuItem(value: 'roi', child: Text('الأعلى عائدًا')),
            ], onChanged: (value) => setState(() => _sort = value ?? 'newest'))),
            FilledButton.tonalIcon(onPressed: widget.compareIds.length < 2 ? null : widget.onCompare, icon: const Icon(Icons.compare_arrows), label: Text('قارن المحدد (${widget.compareIds.length})')),
          ]),
          const SizedBox(height: 16),
        ],
        if (widget.records.isEmpty)
          _emptyRecords(widget.onStart)
        else if (filtered.isEmpty)
          const Padding(padding: EdgeInsets.all(50), child: Center(child: Text('لا توجد نتائج مطابقة للبحث أو التصفية.')))
        else
          LayoutBuilder(builder: (context, constraints) {
            final columns = constraints.maxWidth > 850 ? 3 : constraints.maxWidth > 540 ? 2 : 1;
            final width = (constraints.maxWidth - (columns - 1) * 12) / columns;
            return Wrap(spacing: 12, runSpacing: 12, children: filtered.map((record) => SizedBox(width: width, child: _recordCard(record))).toList());
          }),
      ]))),
    ]);
  }

  Widget _recordCard(SavedCalculation record) {
    final result = record.result;
    final input = record.input;
    final selected = widget.compareIds.contains(record.id);
    return Card(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: selected ? const Color(0xFF718B43) : const Color(0xFFDEE2D8), width: selected ? 2 : 1)),
      child: Padding(padding: const EdgeInsets.all(17), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          CircleAvatar(backgroundColor: const Color(0xFFE6EDDC), child: Icon(input.type == ProjectType.poultry ? Icons.flutter_dash : input.type == ProjectType.cattle ? Icons.agriculture_outlined : Icons.pets_outlined, color: const Color(0xFF173E32))),
          const Spacer(),
          PopupMenuButton<String>(onSelected: (action) {
            if (action == 'open') widget.onOpen(record);
            if (action == 'copy') widget.onDuplicate(record);
            if (action == 'delete') widget.onDelete(record);
          }, itemBuilder: (context) => const [
            PopupMenuItem(value: 'open', child: ListTile(leading: Icon(Icons.edit_outlined), title: Text('فتح وتعديل'), contentPadding: EdgeInsets.zero)),
            PopupMenuItem(value: 'copy', child: ListTile(leading: Icon(Icons.copy_outlined), title: Text('إنشاء نسخة'), contentPadding: EdgeInsets.zero)),
            PopupMenuItem(value: 'delete', child: ListTile(leading: Icon(Icons.delete_outline), title: Text('حذف'), contentPadding: EdgeInsets.zero)),
          ]),
        ]),
        const SizedBox(height: 10),
        Text('${projectInfo[input.type]!.shortLabel} · ${Fmt.integer(input.quantity)} ${projectInfo[input.type]!.unit}', style: const TextStyle(color: Color(0xFF627A43), fontSize: 11)),
        const SizedBox(height: 5),
        Text(input.displayName, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, height: 1.5)),
        const SizedBox(height: 12),
        Container(width: double.infinity, padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFF0F2EB), borderRadius: BorderRadius.circular(10)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('صافي الربح', style: TextStyle(fontSize: 10, color: Color(0xFF68756E))),
          const SizedBox(height: 4),
          Text(Fmt.money(result.netProfit, input.currency), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: result.netProfit >= 0 ? const Color(0xFF1B7653) : const Color(0xFFAE443C))),
        ])),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Text('ROI\n${Fmt.percent(result.roi)}', style: const TextStyle(fontSize: 11, height: 1.7)),
          Text('المدة\n${Fmt.number(input.durationMonths)} شهر', style: const TextStyle(fontSize: 11, height: 1.7)),
          Flexible(child: Text('التكلفة\n${Fmt.money(result.totalCost, input.currency)}', textAlign: TextAlign.end, style: const TextStyle(fontSize: 11, height: 1.7))),
        ]),
        const SizedBox(height: 8),
        Text(DateFormat('yyyy/MM/dd · HH:mm', 'ar').format(record.createdAt), style: const TextStyle(fontSize: 10, color: Color(0xFF879089))),
        const Divider(height: 20),
        Row(children: [
          Expanded(child: CheckboxListTile(value: selected, onChanged: (_) => widget.onToggleCompare(record.id), title: const Text('للمقارنة', style: TextStyle(fontSize: 11)), contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, dense: true)),
          TextButton.icon(onPressed: () => widget.onOpen(record), icon: const Icon(Icons.edit_outlined, size: 17), label: const Text('تعديل')),
        ]),
      ])),
    );
  }

  Widget _emptyRecords(VoidCallback onStart) => Container(
        margin: const EdgeInsets.only(top: 25),
        padding: const EdgeInsets.all(45),
        decoration: BoxDecoration(border: Border.all(color: const Color(0xFFC9D1C4)), borderRadius: BorderRadius.circular(18)),
        child: Column(children: [
          const Icon(Icons.folder_open, size: 55, color: Color(0xFF718B43)),
          const SizedBox(height: 15),
          const Text('دفترك بانتظار أول دورة', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          const Text('احسب مشروعًا ثم احفظه لتتمكن من تعديله ومقارنته لاحقًا.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF68756E))),
          const SizedBox(height: 18),
          FilledButton.icon(onPressed: onStart, icon: const Icon(Icons.add), label: const Text('ابدأ حسابًا جديدًا')),
        ]),
      );
}

class ComparePage extends StatelessWidget {
  const ComparePage({super.key, required this.records, required this.compareIds, required this.onToggleCompare, required this.onOpenRecords});
  final List<SavedCalculation> records;
  final Set<String> compareIds;
  final ValueChanged<String> onToggleCompare;
  final VoidCallback onOpenRecords;

  @override
  Widget build(BuildContext context) {
    final selected = records.where((record) => compareIds.contains(record.id)).toList();
    if (selected.isEmpty) {
      return Center(child: Padding(padding: const EdgeInsets.all(30), child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.compare_arrows, size: 60, color: Color(0xFF718B43)),
        const SizedBox(height: 18),
        const Text('اختر دورتين أو ثلاثًا للمقارنة', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        const Text('فعّل «للمقارنة» على السجلات المحفوظة لترى الربح والعائد والتعادل والاسترداد جنبًا إلى جنب.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF68756E), height: 1.8)),
        const SizedBox(height: 18),
        FilledButton.icon(onPressed: onOpenRecords, icon: const Icon(Icons.folder_open), label: const Text('فتح الحسابات المحفوظة')),
      ])));
    }
    final rows = <String, String Function(SavedCalculation)>{
      'العدد الأصلي': (r) => Fmt.integer(r.input.quantity),
      'المتاح للبيع': (r) => Fmt.number(r.result.soldQuantity),
      'إجمالي التكلفة': (r) => Fmt.money(r.result.totalCost, r.input.currency),
      'الإيراد المتوقع': (r) => Fmt.money(r.result.expectedRevenue, r.input.currency),
      'صافي الربح': (r) => Fmt.money(r.result.netProfit, r.input.currency),
      'عائد الدورة ROI': (r) => Fmt.percent(r.result.roi),
      'العائد السنوي المبسّط': (r) => Fmt.percent(r.result.annualizedRoi),
      'سعر التعادل': (r) => Fmt.money(r.result.breakEvenPrice, r.input.currency),
      'مدة الدورة بالشهور': (r) => Fmt.number(r.result.durationMonths),
      'الاسترداد بالشهور': (r) => r.result.paybackMonths == null ? 'لا يُسترد من الربح' : Fmt.number(r.result.paybackMonths),
      'الاسترداد بالسنوات': (r) => r.result.paybackYears == null ? 'لا يُسترد من الربح' : Fmt.number(r.result.paybackYears),
    };
    final maxProfit = selected.map((r) => r.result.netProfit.abs()).fold<double>(1, (a, b) => a > b ? a : b);
    final mixedCurrencies = selected.map((r) => r.input.currency).toSet().length > 1;
    return ListView(padding: const EdgeInsets.all(16), children: [
      Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 1100), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('أي دورة تستحق رأس المال؟', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w600)),
        const SizedBox(height: 5),
        const Text('المقارنة حسابية؛ قرارك يعتمد أيضًا على السيولة والمخاطر وإمكانية تكرار الدورة.', style: TextStyle(color: Color(0xFF68756E), fontSize: 12)),
        const SizedBox(height: 15),
        Wrap(spacing: 8, runSpacing: 8, children: selected.map((record) => InputChip(label: Text(record.input.displayName), onDeleted: () => onToggleCompare(record.id), deleteIcon: const Icon(Icons.close, size: 17))).toList()),
        if (selected.length == 1) const Padding(padding: EdgeInsets.only(top: 12), child: Text('أضف حسابًا آخر من المحفوظات لإظهار الفروق.', style: TextStyle(color: Color(0xFF876526)))),
        if (mixedCurrencies) const Padding(padding: EdgeInsets.only(top: 12), child: Text('تنبيه: السجلات بعملات مختلفة؛ لا تقارن القيم المطلقة قبل تحويل العملات.', style: TextStyle(color: Color(0xFF9E3F38)))),
        const SizedBox(height: 20),
        Card(color: const Color(0xFF0D3026), child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('حجم الربح أو الخسارة', style: TextStyle(color: Colors.white, fontSize: 16)),
          const SizedBox(height: 16),
          ...selected.map((record) => Padding(padding: const EdgeInsets.only(bottom: 16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(record.input.displayName, style: const TextStyle(color: Colors.white70, fontSize: 11)),
            const SizedBox(height: 5),
            LinearProgressIndicator(value: record.result.netProfit.abs() / maxProfit, minHeight: 8, backgroundColor: Colors.white12, valueColor: AlwaysStoppedAnimation(record.result.netProfit >= 0 ? const Color(0xFFD9EF8B) : const Color(0xFFE08377))),
            const SizedBox(height: 5),
            Text(Fmt.money(record.result.netProfit, record.input.currency), style: TextStyle(color: record.result.netProfit >= 0 ? const Color(0xFFD9EF8B) : const Color(0xFFF0A197))),
          ]))),
        ]))),
        const SizedBox(height: 16),
        Card(child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: DataTable(
          columns: [const DataColumn(label: Text('المؤشر')), ...selected.map((record) => DataColumn(label: SizedBox(width: 150, child: Text(record.input.displayName, overflow: TextOverflow.ellipsis))))],
          rows: rows.entries.map((row) => DataRow(cells: [DataCell(Text(row.key, style: const TextStyle(fontWeight: FontWeight.w600))), ...selected.map((record) => DataCell(Text(row.value(record))))])).toList(),
        ))),
        const SizedBox(height: 12),
        TextButton.icon(onPressed: onOpenRecords, icon: const Icon(Icons.folder_open), label: const Text('إدارة الحسابات المختارة')),
      ]))),
    ]);
  }
}

class GuidePage extends StatelessWidget {
  const GuidePage({super.key});
  static const formulas = [
    ('إجمالي التكلفة', '(العدد × سعر الشراء) + التغذية والرعاية + المصاريف الإضافية', 'يمثل رأس المال المطلوب لإتمام الدورة، ولا يشمل أي تكلفة لم تدخلها.'),
    ('صافي الربح', '(العدد القابل للبيع × سعر البيع) − إجمالي التكلفة', 'العدد القابل للبيع يساوي العدد الأصلي بعد طرح النافع المحسوب.'),
    ('العائد ROI', 'صافي الربح ÷ إجمالي التكلفة × 100', 'العائد السنوي المبسّط يعيد توزيع عائد الدورة على 12 شهرًا دون افتراض إعادة استثمار الربح.'),
    ('نقطة التعادل', 'إجمالي التكلفة ÷ العدد القابل للبيع', 'هي سعر الوحدة الذي يجعل الربح صفرًا، ويظهر أيضًا أقل عدد مبيعات يغطي التكلفة.'),
    ('استرداد رأس المال', '(إجمالي التكلفة ÷ ربح الدورة) × مدة الدورة', 'تقدير بافتراض تكرار الربح نفسه. لا يظهر استرداد عند الخسارة أو التعادل.'),
  ];

  @override
  Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 950), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('افهم الرقم قبل قرار الدورة', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        const Text('جودة الحساب تبدأ من تعريف المدخل وعدم تكرار التكلفة. النتائج محاكاة وليست ضمانًا للربح.', style: TextStyle(color: Color(0xFF68756E), height: 1.8)),
        const SizedBox(height: 20),
        ...ProjectType.values.map((type) => Card(child: ExpansionTile(
          leading: Icon(type == ProjectType.poultry ? Icons.flutter_dash : type == ProjectType.cattle ? Icons.agriculture_outlined : Icons.pets_outlined),
          title: Text(projectInfo[type]!.label),
          subtitle: Text(projectInfo[type]!.description, maxLines: 2, overflow: TextOverflow.ellipsis),
          children: projectInfo[type]!.tips.map((tip) => ListTile(leading: const Icon(Icons.check_circle_outline, color: Color(0xFF718B43)), title: Text(tip, style: const TextStyle(fontSize: 12, height: 1.7)))).toList(),
        ))),
        const SizedBox(height: 22),
        const Text('المعادلات المستخدمة', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        ...formulas.map((formula) => Card(child: ExpansionTile(title: Text(formula.$1), children: [Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFEAF0E2), borderRadius: BorderRadius.circular(9)), child: Text(formula.$2, style: const TextStyle(height: 1.8))),
          const SizedBox(height: 10),
          Text(formula.$3, style: const TextStyle(color: Color(0xFF68756E), height: 1.8, fontSize: 12)),
        ]))]))),
        const SizedBox(height: 18),
        const Card(child: Padding(padding: EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Icon(Icons.cloud_off, color: Color(0xFF718B43)), SizedBox(width: 8), Text('الخصوصية والعمل دون إنترنت', style: TextStyle(fontWeight: FontWeight.w600))]),
          SizedBox(height: 10),
          Text('الحساب والحفظ والمقارنة تتم على جهازك فقط. لا يرسل التطبيق أرقامك إلى خادم ولا يطلب إنترنت أو موقعًا أو تخزينًا خارجيًا. حذف التطبيق أو مسح بياناته يحذف السجلات المحلية.', style: TextStyle(color: Color(0xFF68756E), height: 1.8, fontSize: 12)),
        ]))),
      ]))),
    ]);
  }
}
