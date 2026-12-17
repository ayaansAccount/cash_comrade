import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:http_parser/http_parser.dart';
void main() {
  runApp(const CashComradeApp());
}

// For Flutter Web on the same computer as FastAPI.
// Android emulator will use http://10.0.2.2:8000 instead.
const String apiUrl = 'http://127.0.0.1:8000';

class CashComradeApp extends StatelessWidget {
  const CashComradeApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Cash Comrade',
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2563EB)),
        scaffoldBackgroundColor: const Color(0xFFF5F7FB),
        fontFamily: 'Roboto',
      ),
      home: const MainScreen(),
    );
  }
}

class ReceiptData {
  final int id;
  final String merchant;
  final DateTime? date;
  final double total;
  final String currency;
  final String category;

  ReceiptData({
    required this.id,
    required this.merchant,
    required this.date,
    required this.total,
    required this.currency,
    required this.category,
  });

  factory ReceiptData.fromJson(Map<String, dynamic> json) {
    final items = (json['items'] as List?) ?? [];

    final itemCategories = items
        .where((item) => item is Map && item['category'] != null)
        .map((item) => item['category'].toString())
        .where((category) => category.isNotEmpty && category != 'Other')
        .toSet()
        .toList();

    final receiptCategory = json['category']?.toString();

    return ReceiptData(
      id: json['id'] as int,
      merchant: json['merchant']?.toString() ?? 'Unknown merchant',
      date: json['receipt_date'] == null
          ? null
          : DateTime.tryParse(json['receipt_date'].toString()),
      total: (json['total'] as num?)?.toDouble() ?? 0,
      currency: json['currency']?.toString() ?? 'USD',
      category: receiptCategory != null && receiptCategory.isNotEmpty
          ? receiptCategory
          : itemCategories.isNotEmpty
          ? itemCategories.join(', ')
          : 'Uncategorized',
    );
  }
}

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  int selectedIndex = 0;

  @override
  Widget build(BuildContext context) {
   final pages = [
  DashboardPage(
    onSeeReceipts: () {
      setState(() => selectedIndex = 1);
    },
  ),
  const ReceiptsPage(),
  const AnalyticsPage(),
  const AICompanionPage(),
  const ScannerPage(),
];

    return Scaffold(
      body: SafeArea(child: pages[selectedIndex]),
      floatingActionButton: FloatingActionButton.extended(
  onPressed: () {
    setState(() {
      selectedIndex = 4;
    });
  },
  icon: const Icon(Icons.document_scanner),
  label: const Text('Scan'),
),
      bottomNavigationBar: NavigationBar(
        selectedIndex: selectedIndex,
        onDestinationSelected: (index) {
          setState(() {
            selectedIndex = index;
          });
        },
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            selectedIcon: Icon(Icons.receipt_long),
            label: 'Receipts',
          ),
          NavigationDestination(
            icon: Icon(Icons.insert_chart_outlined),
            selectedIcon: Icon(Icons.insert_chart),
            label: 'Analytics',
          ),
          NavigationDestination(
            icon: Icon(Icons.smart_toy_outlined),
            selectedIcon: Icon(Icons.smart_toy),
            label: 'AI',
          ),
          NavigationDestination(
  icon: Icon(Icons.document_scanner_outlined),
  selectedIcon: Icon(Icons.document_scanner),
  label: 'Scanner',
),
        ],
      ),
    );
  }
}

class DashboardPage extends StatefulWidget {
  final VoidCallback onSeeReceipts;

  const DashboardPage({super.key, required this.onSeeReceipts});

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  late Future<List<ReceiptData>> receiptsFuture;

  @override
  void initState() {
    super.initState();
    receiptsFuture = fetchReceipts();
  }

  Future<List<ReceiptData>> fetchReceipts() async {
    final response = await http
        .get(Uri.parse('$apiUrl/api/receipts'))
        .timeout(const Duration(seconds: 20));

    if (response.statusCode != 200) {
      throw Exception('Server returned ${response.statusCode}');
    }

    final decoded = jsonDecode(response.body);

    if (decoded is! List) {
      throw Exception('Unexpected receipt data format');
    }

    return decoded
        .map((item) => ReceiptData.fromJson(Map<String, dynamic>.from(item)))
        .toList();
  }

  void refreshReceipts() {
    setState(() {
      receiptsFuture = fetchReceipts();
    });
  }

  String formatDate(DateTime? date) {
    if (date == null) return 'Date unavailable';

    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    return '${date.day} ${months[date.month - 1]} ${date.year}';
  }

  String formatAmount(double amount) {
    return amount.toStringAsFixed(2);
  }

  String spendingSummary(List<ReceiptData> receipts) {
    final totals = <String, double>{};

    for (final receipt in receipts) {
      totals.update(
        receipt.currency,
        (value) => value + receipt.total,
        ifAbsent: () => receipt.total,
      );
    }

    if (totals.isEmpty) return 'No spending recorded';

    return totals.entries
        .map((entry) => '${entry.key} ${formatAmount(entry.value)}')
        .join('  •  ');
  }

  int categoryCount(List<ReceiptData> receipts) {
    final categories = <String>{};

    for (final receipt in receipts) {
      if (receipt.category == 'Uncategorized') continue;

      categories.addAll(
        receipt.category.split(', ').map((value) => value.trim()),
      );
    }

    return categories.length;
  }

  IconData categoryIcon(String category) {
    final value = category.toLowerCase();

    if (value.contains('grocer')) return Icons.shopping_cart_outlined;
    if (value.contains('dining')) return Icons.restaurant_outlined;
    if (value.contains('transport')) return Icons.directions_car_outlined;
    if (value.contains('health')) return Icons.favorite_outline;
    if (value.contains('shopping')) return Icons.shopping_bag_outlined;

    return Icons.receipt_long_outlined;
  }

  Color categoryColor(String category) {
    final value = category.toLowerCase();

    if (value.contains('grocer')) return const Color(0xFF059669);
    if (value.contains('dining')) return const Color(0xFFEA580C);
    if (value.contains('transport')) return const Color(0xFF7C3AED);

    return const Color(0xFF2563EB);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<ReceiptData>>(
      future: receiptsFuture,
      builder: (context, snapshot) {
        final receipts = snapshot.data ?? [];

        return RefreshIndicator(
          onRefresh: () async {
            refreshReceipts();
            try {
              await receiptsFuture;
            } catch (_) {}
          },
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFF2563EB),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(
                        Icons.account_balance_wallet,
                        color: Colors.white,
                        size: 26,
                      ),
                    ),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Cash Comrade',
                            style: TextStyle(
                              fontSize: 21,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          Text(
                            'Every bill has a story.',
                            style: TextStyle(color: Colors.grey),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: refreshReceipts,
                      icon: const Icon(Icons.refresh, size: 27),
                      tooltip: 'Refresh data',
                    ),
                  ],
                ),

                const SizedBox(height: 30),

                const Text(
                  'Welcome back!',
                  style: TextStyle(fontSize: 25, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 5),
                const Text(
                  "Here's your spending overview.",
                  style: TextStyle(color: Colors.grey, fontSize: 15),
                ),

                const SizedBox(height: 24),

                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [Color(0xFF2563EB), Color(0xFF1D4ED8)],
                    ),
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Total Spending',
                        style: TextStyle(color: Colors.white70, fontSize: 15),
                      ),
                      const SizedBox(height: 12),

                      if (snapshot.connectionState == ConnectionState.waiting)
                        const CircularProgressIndicator(color: Colors.white)
                      else if (snapshot.hasError)
                        const Text(
                          'Unable to load spending',
                          style: TextStyle(color: Colors.white),
                        )
                      else
                        Text(
                          spendingSummary(receipts),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 25,
                            fontWeight: FontWeight.bold,
                          ),
                        ),

                      const SizedBox(height: 12),
                      const Row(
                        children: [
                          Icon(Icons.storage, color: Colors.white70, size: 18),
                          SizedBox(width: 7),
                          Text(
                            'From your saved receipts',
                            style: TextStyle(color: Colors.white70),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 24),

                Row(
                  children: [
                    Expanded(
                      child: SummaryCard(
                        title: 'Receipts',
                        value: snapshot.hasError
                            ? '--'
                            : snapshot.connectionState ==
                                  ConnectionState.waiting
                            ? '...'
                            : '${receipts.length}',
                        icon: Icons.receipt_long,
                        color: const Color(0xFF2563EB),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: SummaryCard(
                        title: 'Categories',
                        value: snapshot.hasError
                            ? '--'
                            : snapshot.connectionState ==
                                  ConnectionState.waiting
                            ? '...'
                            : '${categoryCount(receipts)}',
                        icon: Icons.category_outlined,
                        color: const Color(0xFF059669),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 28),

                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Recent Transactions',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    TextButton(
                      onPressed: widget.onSeeReceipts,
                      child: const Text('See all'),
                    ),
                  ],
                ),

                const SizedBox(height: 8),

                if (snapshot.connectionState == ConnectionState.waiting)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(25),
                      child: CircularProgressIndicator(),
                    ),
                  )
                else if (snapshot.hasError)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      children: [
                        const Icon(
                          Icons.cloud_off,
                          color: Colors.red,
                          size: 35,
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Could not connect to the backend.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Check that FastAPI is running and try again.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Colors.grey),
                        ),
                        TextButton(
                          onPressed: refreshReceipts,
                          child: const Text('Try again'),
                        ),
                      ],
                    ),
                  )
                else if (receipts.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(child: Text('No saved receipts yet.')),
                  )
                else
                  ...receipts
                      .take(5)
                      .map(
                        (receipt) => TransactionTile(
                          title: receipt.merchant,
                          category: receipt.category,
                          date: formatDate(receipt.date),
                          amount:
                              '${receipt.currency} ${formatAmount(receipt.total)}',
                          icon: categoryIcon(receipt.category),
                          color: categoryColor(receipt.category),
                        ),
                      ),

                const SizedBox(height: 90),
              ],
            ),
          ),
        );
      },
    );
  }
}

class SummaryCard extends StatelessWidget {
  final String title;
  final String value;
  final IconData icon;
  final Color color;

  const SummaryCard({
    super.key,
    required this.title,
    required this.value,
    required this.icon,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(17),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 27),
          const SizedBox(height: 15),
          Text(
            value,
            style: const TextStyle(fontSize: 23, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 4),
          Text(title, style: const TextStyle(color: Colors.grey)),
        ],
      ),
    );
  }
}

class TransactionTile extends StatelessWidget {
  final String title;
  final String category;
  final String date;
  final String amount;
  final IconData icon;
  final Color color;

  const TransactionTile({
    super.key,
    required this.title,
    required this.category,
    required this.date,
    required this.amount,
    required this.icon,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: color.withOpacity(0.10),
              borderRadius: BorderRadius.circular(13),
            ),
            child: Icon(icon, color: color),
          ),
          const SizedBox(width: 13),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  '$category • $date',
                  style: const TextStyle(color: Colors.grey, fontSize: 12),
                ),
              ],
            ),
          ),
          Text(
            amount,
            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
          ),
        ],
      ),
    );
  }
}

class SimplePage extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;

  const SimplePage({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 65, color: const Color(0xFF2563EB)),
            const SizedBox(height: 18),
            Text(
              title,
              style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.grey),
            ),
          ],
        ),
      ),
    );
  }
}

class ReceiptsPage extends StatefulWidget {
  const ReceiptsPage({super.key});

  @override
  State<ReceiptsPage> createState() => _ReceiptsPageState();
}

class _ReceiptsPageState extends State<ReceiptsPage> {
  List<dynamic> receipts = [];
  bool loading = true;
  String error = '';

  @override
  void initState() {
    super.initState();
    fetchReceipts();
  }

  Future<void> fetchReceipts() async {
    setState(() {
      loading = true;
      error = '';
    });

    try {
      final response = await http
          .get(Uri.parse('$apiUrl/api/receipts'))
          .timeout(const Duration(seconds: 20));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);

        if (!mounted) return;

        setState(() {
          receipts = data as List<dynamic>;
          loading = false;
        });
      } else {
        throw Exception('Server error: ${response.statusCode}');
      }
    } catch (e) {
      if (!mounted) return;

      setState(() {
        error = 'Could not load receipts. Please try again.';
        loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: RefreshIndicator(
        onRefresh: fetchReceipts,
        child: loading
            ? const Center(child: CircularProgressIndicator())
            : error.isNotEmpty
            ? ListView(
                children: [
                  const SizedBox(height: 150),
                  Center(child: Text(error)),
                  Center(
                    child: TextButton(
                      onPressed: fetchReceipts,
                      child: const Text('Retry'),
                    ),
                  ),
                ],
              )
            : receipts.isEmpty
            ? ListView(
                children: const [
                  SizedBox(height: 180),
                  Center(child: Text('No receipts saved yet.')),
                ],
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    '${receipts.length} saved receipts',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ...receipts.map((receipt) {
                    final merchant = receipt['merchant'] ?? 'Unknown merchant';

                    final total = receipt['total'] ?? 0;

                    final currency = receipt['currency'] ?? 'USD';

                    final date = receipt['receipt_date'] ?? '';

                    final items = receipt['items'] as List? ?? [];

                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      elevation: 1,
                      child: ExpansionTile(
                        leading: const CircleAvatar(
                          backgroundColor: Color(0xFFDBEAFE),
                          child: Icon(
                            Icons.receipt_long,
                            color: Color(0xFF2563EB),
                          ),
                        ),
                        title: Text(
                          merchant.toString(),
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        subtitle: Text(date.toString()),
                        trailing: Text(
                          '$currency ${total.toString()}',
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF16A34A),
                          ),
                        ),
                        children: items.map<Widget>((item) {
                          return ListTile(
                            dense: true,
                            title: Text(
                              item['description']?.toString() ?? 'Item',
                            ),
                            subtitle: Text(
                              'Category: ${item['category'] ?? 'Other'}',
                            ),
                            trailing: Text(
                              (item['line_total'] ?? 0).toString(),
                            ),
                          );
                        }).toList(),
                      ),
                    );
                  }),
                ],
              ),
      ),
    );
  }
}

class AnalyticsPage extends StatefulWidget {
  const AnalyticsPage({super.key});

  @override
  State<AnalyticsPage> createState() => _AnalyticsPageState();
}

class _AnalyticsPageState extends State<AnalyticsPage> {
  Map<String, dynamic> analytics = {};
  bool loading = true;
  String error = '';

  @override
  void initState() {
    super.initState();
    fetchAnalytics();
  }

  Future<void> fetchAnalytics() async {
    setState(() {
      loading = true;
      error = '';
    });

    try {
      final response = await http
          .get(Uri.parse('$apiUrl/api/analytics'))
          .timeout(const Duration(seconds: 20));

      if (response.statusCode != 200) {
        throw Exception('Server error: ${response.statusCode}');
      }

      final data = jsonDecode(response.body);

      if (!mounted) return;

      setState(() {
        analytics = Map<String, dynamic>.from(data);
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;

      setState(() {
        error = 'Could not load analytics. Please try again.';
        loading = false;
      });
    }
  }

  String amount(dynamic value) {
    return (double.tryParse(value.toString()) ?? 0).toStringAsFixed(2);
  }

  Widget summaryCard(String title, String value, IconData icon) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: const Color(0xFF2563EB), size: 26),
            const SizedBox(height: 12),
            Text(
              value,
              style: const TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 4),
            Text(title, style: const TextStyle(color: Colors.grey)),
          ],
        ),
      ),
    );
  }

  Widget breakdownSection(
    String title,
    List<dynamic> rows,
    String labelKey,
  ) {
    if (rows.isEmpty) {
      return const SizedBox.shrink();
    }

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 18),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 15),
          ...rows.map((row) {
            final label = row[labelKey]?.toString() ?? 'Unknown';
            final currency = row['currency']?.toString() ?? 'USD';
            final value = row['amount'] ?? 0;

            return Padding(
              padding: const EdgeInsets.only(bottom: 15),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      label,
                      style: const TextStyle(fontWeight: FontWeight.w500),
                    ),
                  ),
                  Text(
                    '$currency ${amount(value)}',
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (error.isNotEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(error),
            TextButton(
              onPressed: fetchAnalytics,
              child: const Text('Retry'),
            ),
          ],
        ),
      );
    }

    final totals =
        analytics['totals_by_currency'] as List? ?? [];

    final categories =
        analytics['category_spending'] as List? ?? [];

    final monthly =
        analytics['monthly_spending'] as List? ?? [];

    final merchants =
        analytics['merchant_spending'] as List? ?? [];

    final highest =
        analytics['highest_receipts'] as List? ?? [];

    return Scaffold(
      backgroundColor: const Color(0xFFF5F7FB),
      body: RefreshIndicator(
        onRefresh: fetchAnalytics,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const Text(
              'Spending Analytics',
              style: TextStyle(
                fontSize: 25,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 5),
            const Text(
              'Understand where your money goes.',
              style: TextStyle(color: Colors.grey),
            ),
            const SizedBox(height: 22),

            Row(
              children: [
                summaryCard(
                  'Receipts',
                  '${analytics['receipt_count'] ?? 0}',
                  Icons.receipt_long,
                ),
                const SizedBox(width: 12),
                summaryCard(
                  'Currencies',
                  '${totals.length}',
                  Icons.account_balance_wallet,
                ),
              ],
            ),

            const SizedBox(height: 18),

            ...totals.map((item) {
              final currency = item['currency'] ?? 'USD';

              return Container(
                padding: const EdgeInsets.all(20),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [
                      Color(0xFF2563EB),
                      Color(0xFF1D4ED8),
                    ],
                  ),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Total Spending',
                      style: TextStyle(color: Colors.white70),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '$currency ${amount(item['amount'])}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 27,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              );
            }),

            breakdownSection(
              'Category Spending',
              categories,
              'category',
            ),

            breakdownSection(
              'Monthly Spending',
              monthly,
              'month',
            ),

            breakdownSection(
              'Spending by Merchant',
              merchants,
              'merchant',
            ),

            if (highest.isNotEmpty) ...[
              const SizedBox(height: 18),
              const Text(
                'Highest Receipts',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 10),
              ...highest.map((receipt) {
                return Card(
                  child: ListTile(
                    leading: const Icon(
                      Icons.receipt_long,
                      color: Color(0xFF2563EB),
                    ),
                    title: Text(
                      receipt['merchant']?.toString() ?? 'Unknown',
                    ),
                    subtitle: Text(
                      receipt['receipt_date']?.toString() ?? '',
                    ),
                    trailing: Text(
                      '${receipt['currency'] ?? 'USD'} ${amount(receipt['total'])}',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                );
              }),
            ],
          ],
        ),
      ),
    );
  }
}

class AICompanionPage extends StatefulWidget {
  const AICompanionPage({super.key});

  @override
  State<AICompanionPage> createState() => _AICompanionPageState();
}

class _AICompanionPageState extends State<AICompanionPage> {
  final TextEditingController controller = TextEditingController();
  final ScrollController scrollController = ScrollController();

  final List<Map<String, String>> messages = [
    {
      'role': 'assistant',
      'text': 'Hi! I am your Cash Comrade AI. Ask me anything about your spending!'
    }
  ];

  bool sending = false;

  Future<void> sendMessage() async {
    final question = controller.text.trim();

    if (question.isEmpty || sending) return;

    controller.clear();

    setState(() {
      messages.add({
        'role': 'user',
        'text': question,
      });
      sending = true;
    });

    scrollToBottom();

    try {
      final response = await http
          .post(
            Uri.parse('$apiUrl/api/ai/ask'),
            headers: {
              'Content-Type': 'application/json',
            },
            body: jsonEncode({
              'question': question,
            }),
          )
          .timeout(const Duration(seconds: 120));

      if (response.statusCode != 200) {
        throw Exception('Server error: ${response.statusCode}');
      }

      final data = jsonDecode(response.body);

      if (!mounted) return;

      setState(() {
        messages.add({
          'role': 'assistant',
          'text': data['answer']?.toString() ??
              'I could not generate an answer.',
        });
      });
    } catch (e) {
      if (!mounted) return;

      setState(() {
        messages.add({
          'role': 'assistant',
          'text': 'Sorry, I could not connect to the AI. Please check that FastAPI and Ollama are running, then try again.',
        });
      });
    } finally {
      if (mounted) {
        setState(() {
          sending = false;
        });
        scrollToBottom();
      }
    }
  }

  void scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (scrollController.hasClients) {
        scrollController.animateTo(
          scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  void dispose() {
    controller.dispose();
    scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F7FB),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(18),
            color: Colors.white,
            child: const Row(
              children: [
                CircleAvatar(
                  backgroundColor: Color(0xFFDBEAFE),
                  child: Icon(
                    Icons.smart_toy,
                    color: Color(0xFF2563EB),
                  ),
                ),
                SizedBox(width: 12),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Cash Comrade AI',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(
                      'Powered by local Ollama AI',
                      style: TextStyle(
                        color: Colors.green,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          Expanded(
            child: ListView.builder(
              controller: scrollController,
              padding: const EdgeInsets.all(16),
              itemCount: messages.length + (sending ? 1 : 0),
              itemBuilder: (context, index) {
                if (sending && index == messages.length) {
                  return const Align(
                    alignment: Alignment.centerLeft,
                    child: Padding(
                      padding: EdgeInsets.all(12),
                      child: Row(
                        children: [
                          SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                            ),
                          ),
                          SizedBox(width: 10),
                          Text('AI is thinking...'),
                        ],
                      ),
                    ),
                  );
                }

                final message = messages[index];
                final isUser = message['role'] == 'user';

                return Align(
                  alignment: isUser
                      ? Alignment.centerRight
                      : Alignment.centerLeft,
                  child: Container(
                    constraints: const BoxConstraints(
                      maxWidth: 320,
                    ),
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: isUser
                          ? const Color(0xFF2563EB)
                          : Colors.white,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Text(
                      message['text'] ?? '',
                      style: TextStyle(
                        color: isUser ? Colors.white : Colors.black87,
                        fontSize: 14,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),

          Container(
            padding: const EdgeInsets.all(12),
            color: Colors.white,
            child: SafeArea(
              top: false,
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: controller,
                      onSubmitted: (_) => sendMessage(),
                      decoration: InputDecoration(
                        hintText: 'Ask about your spending...',
                        filled: true,
                        fillColor: const Color(0xFFF1F5F9),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(25),
                          borderSide: BorderSide.none,
                        ),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 18,
                          vertical: 12,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: sending ? null : sendMessage,
                    icon: const Icon(Icons.send),
                    style: IconButton.styleFrom(
                      backgroundColor: const Color(0xFF2563EB),
                      foregroundColor: Colors.white,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}


class ScannerPage extends StatefulWidget {
  const ScannerPage({super.key});

  @override
  State<ScannerPage> createState() => _ScannerPageState();
}

class _ScannerPageState extends State<ScannerPage> {
  final ImagePicker picker = ImagePicker();

  bool uploading = false;
  String extractedText = '';
  String errorMessage = '';

  Future<void> scanReceipt() async {
    try {
      final XFile? image = await picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
      );

      if (image == null) return;

      setState(() {
        uploading = true;
        extractedText = '';
        errorMessage = '';
      });

      final extension = image.name.toLowerCase().split('.').last;

      final mediaType = extension == 'png'
          ? MediaType('image', 'png')
          : MediaType('image', 'jpeg');

      final request = http.MultipartRequest(
        'POST',
        Uri.parse('$apiUrl/api/upload'),
      );

      request.files.add(
        http.MultipartFile.fromBytes(
          'file',
          await image.readAsBytes(),
          filename: image.name,
          contentType: mediaType,
        ),
      );

      final streamedResponse = await request.send().timeout(
        const Duration(seconds: 120),
      );

      final response = await http.Response.fromStream(
        streamedResponse,
      );

      final data = jsonDecode(response.body);

      if (response.statusCode != 200) {
        throw Exception(
          data['detail'] ?? 'Upload failed',
        );
      }

      if (!mounted) return;

      setState(() {
        extractedText = data['extracted_text']?.toString() ?? '';
      });
    } catch (e) {
      if (!mounted) return;

      setState(() {
        errorMessage = 'Scanner error: $e';
      });
    } finally {
      if (mounted) {
        setState(() {
          uploading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F7FB),
      appBar: AppBar(
        title: const Text('Receipt Scanner'),
        backgroundColor: Colors.white,
      ),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(
              Icons.document_scanner,
              size: 90,
              color: Color(0xFF2563EB),
            ),
            const SizedBox(height: 16),
            const Text(
              'Scan your receipt',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Take a clear photo of your receipt. '
              'Our OCR system will extract its text.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 25),

            ElevatedButton.icon(
              onPressed: uploading ? null : scanReceipt,
              icon: const Icon(Icons.camera_alt),
              label: const Text('Open Camera & Scan'),
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF2563EB),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.all(16),
              ),
            ),

            const SizedBox(height: 20),

            if (uploading)
              const Column(
                children: [
                  CircularProgressIndicator(),
                  SizedBox(height: 12),
                  Text('Uploading receipt and extracting text...'),
                ],
              ),

            if (errorMessage.isNotEmpty)
              Text(
                errorMessage,
                style: const TextStyle(color: Colors.red),
              ),

            if (extractedText.isNotEmpty) ...[
              const Text(
                'Extracted Receipt Text',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 10),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: SingleChildScrollView(
                    child: SelectableText(extractedText),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
