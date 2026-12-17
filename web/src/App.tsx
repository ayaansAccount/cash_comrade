
import { useState, useEffect } from "react";
import Scanner from "./Scanner";

import {
  LayoutDashboard,
  Receipt,
  ChartNoAxesCombined,
  MessageCircle,
  Wallet,
  Settings,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  ShoppingCart,
  Utensils,
  Car,
  HeartPulse,
  Zap,
  MoreHorizontal,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import "./App.css";
import "./scanner.css";

const API = "https://cash-comrade-1.onrender.com";

type AnalyticsData = {
  receipt_count: number;
  totals_by_currency: { currency: string; amount: number }[];
  category_spending: {
    category: string;
    currency: string;
    amount: number;
  }[];
  monthly_spending: {
    month: string;
    currency: string;
    amount: number;
  }[];
};

type SavedReceiptItem = {
  id: number;
  description: string;
  quantity: number;
  unit_price: number | null;
  line_total: number;
  category?: string | null;
};

type SavedReceipt = {
  id: number;
  merchant: string;
  receipt_date: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  currency?: string;
  category?: string | null;
  category_id?: number | null;
  items: SavedReceiptItem[];
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatMonth(month: string) {
  const [year, monthNumber] = month.split("-");
  const date = new Date(Number(year), Number(monthNumber) - 1);

  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

function getCategoryIcon(category: string) {
  const name = category.toLowerCase();

  if (name.includes("grocery")) return ShoppingCart;
  if (name.includes("dining")) return Utensils;
  if (name.includes("transport")) return Car;
  if (name.includes("health")) return HeartPulse;
  if (name.includes("utilit")) return Zap;

  return Wallet;
}


function ReceiptHistory({ selectedReceiptId }: { selectedReceiptId?: number | null }) {
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${API}/api/receipts`)
      .then((response) => {
        if (!response.ok) throw new Error("Could not load saved receipts.");
        return response.json();
      })
      .then((data) => setReceipts(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedReceiptId != null) {
      setExpandedId(selectedReceiptId);
    }
  }, [selectedReceiptId]);

  return (
    <section className="dashboard">
      <div className="welcome-row">
  <div>
    <p className="eyebrow">DOCUMENT INTELLIGENCE</p>
    <h1>Receipt History</h1>
    <p className="subtitle">
      View all receipts saved in your Cash Comrade database.
    </p>
  </div>

  <button
    className="export-button"
    type="button"
    onClick={() => {
      const headers = [
        "Receipt ID",
        "Merchant",
        "Date",
        "Category",
        "Subtotal",
        "Tax",
        "Total",
        "Currency",
      ];

      const rows = receipts.map((receipt) => [
        receipt.id,
        receipt.merchant,
        receipt.receipt_date || "",
        receipt.category || "Uncategorized",
        receipt.subtotal || 0,
        receipt.tax || 0,
        receipt.total || 0,
        receipt.currency || "USD",
      ]);

      const csv = [headers, ...rows]
        .map((row) =>
          row.map((value) =>
            `"${String(value).replace(/"/g, '""')}"`
          ).join(",")
        )
        .join("\n");

      const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "cash-comrade-receipts.csv";
      link.click();

      URL.revokeObjectURL(url);
    }}
  >
    Export to CSV
  </button>
</div>

      {loading && <p>Loading your receipts...</p>}
      {error && <p className="scanner-alert error-alert">{error}</p>}

      {!loading && !error && receipts.length === 0 && (
        <div className="panel">
          <h3>No receipts saved yet</h3>
          <p>Upload and save a receipt using Smart Scanner.</p>
        </div>
      )}

      {!loading && receipts.map((receipt) => {
        const currency = receipt.currency || "USD";
        const expanded = expandedId === receipt.id;

        return (
          <div className="panel" key={receipt.id} style={{ marginBottom: 18 }}>
            <div className="panel-heading">
              <div>
                <h3>{receipt.merchant}</h3>
                <p>
                  Receipt #{receipt.id} ·{" "}
                  {receipt.receipt_date
                    ? new Date(receipt.receipt_date).toLocaleDateString()
                    : "Date not available"}
                  {" · "}Category: {receipt.category || "Uncategorized"}
                </p>
              </div>
              <strong>{formatMoney(Number(receipt.total || 0), currency)}</strong>
            </div>

            <div style={{
              display: "flex",
              gap: 24,
              flexWrap: "wrap",
              margin: "18px 0",
            }}>
              <span>Subtotal: {formatMoney(Number(receipt.subtotal || 0), currency)}</span>
              <span>Tax: {formatMoney(Number(receipt.tax || 0), currency)}</span>
              <span>Items: {receipt.items?.length ?? 0}</span>
            </div>

           <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
  <button
    className="view-all"
    type="button"
    onClick={() => setExpandedId(expanded ? null : receipt.id)}
  >
    {expanded ? "Hide items" : "View items"}
  </button>

  <button
    type="button"
    className="delete-receipt-button"
    onClick={async () => {
      const confirmed = window.confirm(
        `Are you sure you want to permanently delete the receipt from ${receipt.merchant}?`
      );

      if (!confirmed) return;

      try {
        const response = await fetch(
          `${API}/api/receipts/${receipt.id}`,
          { method: "DELETE" }
        );

        if (!response.ok) {
          throw new Error("Could not delete this receipt.");
        }

        setReceipts((previous) =>
          previous.filter((item) => item.id !== receipt.id)
        );

        if (expandedId === receipt.id) {
          setExpandedId(null);
        }

        alert("Receipt deleted successfully.");
      } catch (error) {
        alert(error instanceof Error ? error.message : "Delete failed.");
      }
    }}
  >
    Delete Receipt
  </button>
</div>

            {expanded && (
              <div style={{ marginTop: 18 }}>
                {receipt.items?.map((item) => (
                  <div key={item.id} style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 16,
                    padding: "12px 0",
                    borderBottom: "1px solid #e5ece7",
                  }}>
                    <div>
                      <strong>{item.description}</strong>
                      <p style={{ margin: 0 }}>Quantity: {item.quantity}</p>
                    </div>
                    <strong>{formatMoney(Number(item.line_total), currency)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}


/* GLOBAL SEARCH */
function GlobalSearch({ onOpenHistory }: { onOpenHistory: (receiptId: number) => void }) {
  const [query, setQuery] = useState("");
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/receipts`)
      .then((response) => {
        if (!response.ok) throw new Error("Could not load receipts.");
        return response.json();
      })
      .then((data) => setReceipts(Array.isArray(data) ? data : []))
      .catch((error) => console.error(error))
      .finally(() => setLoading(false));
  }, []);

  const searchText = query.toLowerCase().trim();

  const filteredReceipts = receipts.filter((receipt) => {
    const searchableText = [
      receipt.merchant,
      receipt.category || "",
      receipt.receipt_date || "",
      String(receipt.total ?? ""),
      ...(receipt.items || []).map((item) => item.description),
    ].join(" ").toLowerCase();

    return searchText && searchableText.includes(searchText);
  }).slice(0, 6);

  return (
    <div className="global-search">
      <Search size={18} />

      <input
        value={query}
        placeholder="Search receipts, merchants..."
        onChange={(event) => {
          setQuery(event.target.value);
          setShowResults(true);
        }}
        onFocus={() => setShowResults(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setShowResults(false);
        }}
      />

      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setQuery("")}
        >
          ×
        </button>
      )}

      {showResults && query.trim() && (
        <div className="search-results">
          {loading ? (
            <p>Loading receipts...</p>
          ) : filteredReceipts.length > 0 ? (
            filteredReceipts.map((receipt) => (
              <button
                type="button"
                className="search-result-item"
                key={receipt.id}
                onClick={() => {
                  setShowResults(false);
                  setQuery("");
                  onOpenHistory(receipt.id);;
                }}
              >
                <span>
                  <strong>{receipt.merchant}</strong>
                  <small>
                    {receipt.category || "Uncategorized"} ·{" "}
                    {receipt.receipt_date || "Date unavailable"}
                  </small>
                </span>
                <strong>
                  {formatMoney(
                    Number(receipt.total || 0),
                    receipt.currency || "USD"
                  )}
                </strong>
              </button>
            ))
          ) : (
            <p>No matching receipts found.</p>
          )}
        </div>
      )}
    </div>
  );
}

function AnalyticsPage() {
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState("");

  useEffect(() => {
    fetch(`${API}/api/receipts`)
      .then((response) => {
        if (!response.ok) throw new Error("Could not load receipts.");
        return response.json();
      })
      .then((data) => setReceipts(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const currencies = Array.from(
    new Set(receipts.map((receipt) => receipt.currency || "USD"))
  );
  const activeCurrency = selectedCurrency || currencies[0] || "USD";

  const filteredReceipts = receipts.filter((receipt) => {
    const date = receipt.receipt_date || "";
    const currency = receipt.currency || "USD";
    if (startDate && (!date || date < startDate)) return false;
    if (endDate && (!date || date > endDate)) return false;
    if (currency !== activeCurrency) return false;
    return true;
  });

  const totalSpending = filteredReceipts.reduce(
    (sum, receipt) => sum + Number(receipt.total || 0), 0
  );
  const totalTax = filteredReceipts.reduce(
    (sum, receipt) => sum + Number(receipt.tax || 0), 0
  );
  const averageReceipt = filteredReceipts.length
    ? totalSpending / filteredReceipts.length
    : 0;

  const categoryTotals: Record<string, number> = {};
  const merchantTotals: Record<string, number> = {};
  const monthlyTotals: Record<string, number> = {};

  filteredReceipts.forEach((receipt) => {
    const category = receipt.category || "Uncategorized";
    const merchant = receipt.merchant || "Unknown merchant";
    const month = receipt.receipt_date
      ? receipt.receipt_date.slice(0, 7)
      : "Unknown";
    const amount = Number(receipt.total || 0);

    categoryTotals[category] = (categoryTotals[category] || 0) + amount;
    merchantTotals[merchant] = (merchantTotals[merchant] || 0) + amount;
    monthlyTotals[month] = (monthlyTotals[month] || 0) + amount;
  });

  const categoryData = Object.entries(categoryTotals)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const merchantData = Object.entries(merchantTotals)
    .map(([merchant, amount]) => ({ merchant, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const monthlyData = Object.entries(monthlyTotals)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({
      month: month === "Unknown" ? month : formatMonth(month),
      amount,
    }));

  const highestReceipts = [...filteredReceipts]
    .sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
    .slice(0, 5);

  return (
    <section className="dashboard">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">EXPENSE INTELLIGENCE</p>
          <h1>Expense Analytics</h1>
          <p className="subtitle">
            Understand where your money goes using your saved receipts.
          </p>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-heading">
          <div>
            <h3>Filter your spending</h3>
            <p>Choose a date range and currency.</p>
          </div>
        </div>

        <div style={{
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          alignItems: "end",
        }}>
          <label>
            <span>From date</span><br />
            <input type="date" value={startDate}
              onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label>
            <span>To date</span><br />
            <input type="date" value={endDate}
              onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label>
            <span>Currency</span><br />
            <select value={activeCurrency}
              onChange={(event) => setSelectedCurrency(event.target.value)}>
              {currencies.map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <button className="view-all" type="button"
            onClick={() => { setStartDate(""); setEndDate(""); }}>
            Clear dates
          </button>
        </div>
      </section>

      {loading && <p>Loading analytics...</p>}
      {error && <div className="scanner-alert error-alert">{error}</div>}

      {!loading && !error && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-heading">Total spending</div>
              <h2>{formatMoney(totalSpending, activeCurrency)}</h2>
              <span className="stat-note">Filtered receipts</span>
            </div>
            <div className="stat-card">
              <div className="stat-heading">Total tax</div>
              <h2>{formatMoney(totalTax, activeCurrency)}</h2>
              <span className="stat-note">Tax printed on receipts</span>
            </div>
            <div className="stat-card">
              <div className="stat-heading">Saved receipts</div>
              <h2>{filteredReceipts.length}</h2>
              <span className="stat-note">Receipts in this period</span>
            </div>
            <div className="stat-card">
              <div className="stat-heading">Average receipt</div>
              <h2>{formatMoney(averageReceipt, activeCurrency)}</h2>
              <span className="stat-note">Average spending per receipt</span>
            </div>
          </div>

          <div className="content-grid">
            <section className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <h3>Monthly spending</h3>
                  <p>Your spending over time</p>
                </div>
              </div>
              <div className="chart">
                {monthlyData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyData}>
                      <defs>
                        <linearGradient id="detailedAnalyticsGradient"
                          x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#457B9D" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="#457B9D" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3"
                        vertical={false} stroke="#E5ECE7" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip formatter={(value) =>
                        formatMoney(Number(value), activeCurrency)} />
                      <Area type="monotone" dataKey="amount"
                        stroke="#457B9D" strokeWidth={3}
                        fill="url(#detailedAnalyticsGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : <p>No monthly spending data available.</p>}
              </div>
            </section>

            <section className="panel category-panel">
              <div className="panel-heading">
                <div>
                  <h3>Spending by category</h3>
                  <p>Where your money goes</p>
                </div>
              </div>
              {categoryData.length === 0 && <p>No category data available.</p>}
              {categoryData.map((item) => (
                <div className="category-item" key={item.category}>
                  <div className="category-top">
                    <strong>{item.category}</strong>
                    <strong>{formatMoney(item.amount, activeCurrency)}</strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{
                      width: `${totalSpending > 0
                        ? (item.amount / totalSpending) * 100 : 0}%`,
                    }} />
                  </div>
                </div>
              ))}
            </section>
          </div>

          <section className="panel transactions-panel">
            <div className="panel-heading">
              <div>
                <h3>Top merchants</h3>
                <p>Merchants with the highest recorded spending</p>
              </div>
            </div>
            {merchantData.length === 0 && <p>No merchant data available.</p>}
            {merchantData.map((item, index) => (
              <div className="transaction-row" key={item.merchant}>
                <div className="transaction-name">
                  <strong>{index + 1}. {item.merchant}</strong>
                </div>
                <strong className="transaction-amount">
                  {formatMoney(item.amount, activeCurrency)}
                </strong>
              </div>
            ))}
          </section>

          <section className="panel transactions-panel">
            <div className="panel-heading">
              <div>
                <h3>Largest expenses</h3>
                <p>Your five highest-value receipts</p>
              </div>
            </div>
            {highestReceipts.length === 0 && <p>No receipts found for this period.</p>}
            {highestReceipts.map((receipt) => (
              <div className="transaction-row" key={receipt.id}>
                <div className="transaction-name">
                  <strong>{receipt.merchant}</strong>
                  <span className="transaction-category">
                    {receipt.receipt_date || "Date unavailable"}
                  </span>
                </div>
                <strong className="transaction-amount">
                  {formatMoney(Number(receipt.total || 0), activeCurrency)}
                </strong>
              </div>
            ))}
          </section>
        </>
      )}
    </section>
  );
}

function AICompanion() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<
    { role: "user" | "assistant"; text: string }[]
  >([{
    role: "assistant",
    text: "Hello! I'm your Cash Comrade companion. Ask me about your spending, taxes, categories, or merchants.",
  }]);
  const [loading, setLoading] = useState(false);

  async function sendQuestion(value = question) {
    const cleanQuestion = value.trim();
    if (!cleanQuestion || loading) return;

    setMessages((previous) => [
      ...previous, { role: "user", text: cleanQuestion },
    ]);
    setQuestion("");
    setLoading(true);

    try {
      const response = await fetch(`${API}/api/ai/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: cleanQuestion }),
      });

      if (!response.ok) throw new Error("Could not get an answer from the server.");
      const data = await response.json();

      setMessages((previous) => [
        ...previous, { role: "assistant", text: data.answer },
      ]);
    } catch {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: "Sorry, I couldn't connect to the backend. Please check that your server is running.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  const suggestions = [
    "How much did I spend?",
    "How much tax did I pay?",
    "Show my grocery spending",
    "Where do I spend the most?",
  ];

  return (
    <div className="ai-page">
      <div className="ai-header">
        <h1>AI Companion</h1>
        <p>Your personal expense assistant.</p>
      </div>
      <div className="ai-chat">
        <div className="ai-messages">
          {messages.map((message, index) => (
            <div key={index} className={`ai-message ${message.role}`}>
              {message.text}
            </div>
          ))}
          {loading && <div className="ai-message assistant">Thinking...</div>}
        </div>
        <div className="ai-suggestions">
          {suggestions.map((suggestion) => (
            <button key={suggestion} onClick={() => sendQuestion(suggestion)}
              disabled={loading}>
              {suggestion}
            </button>
          ))}
        </div>
        <form className="ai-input-area" onSubmit={(event) => {
          event.preventDefault();
          sendQuestion();
        }}>
          <input value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about your expenses..." disabled={loading} />
          <button type="submit" disabled={loading || !question.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

type AppSettings = {
  darkMode: boolean;
  currency: string;
  receiptNotifications: boolean;
  spendingNotifications: boolean;
};

type AppNotification = {
  id: string;
  title: string;
  message: string;
  type: "success" | "info" | "warning";
  createdAt: string;
  read: boolean;
};

function SettingsPage({
  settings,
  setSettings,
}: {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}) {
  function updateSetting<K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <section className="dashboard">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">PERSONAL PREFERENCES</p>
          <h1>Settings</h1>
          <p className="subtitle">Manage your Cash Comrade experience.</p>
        </div>
      </div>

      <section className="panel settings-panel">
        <h3>Appearance</h3>
        <p>Customise how Cash Comrade looks.</p>
        <label className="settings-option">
          <div>
            <strong>Dark mode</strong>
            <span>Use a darker appearance throughout the app.</span>
          </div>
          <input type="checkbox" checked={settings.darkMode}
            onChange={(event) => updateSetting("darkMode", event.target.checked)} />
        </label>
      </section>

      <section className="panel settings-panel">
        <h3>Regional preferences</h3>
        <p>Choose your preferred display currency.</p>
        <label className="settings-field">
          <strong>Preferred currency</strong>
          <select value={settings.currency}
            onChange={(event) => updateSetting("currency", event.target.value)}>
            <option value="USD">US Dollar (USD)</option>
            <option value="INR">Indian Rupee (INR)</option>
            <option value="EUR">Euro (EUR)</option>
            <option value="GBP">British Pound (GBP)</option>
            <option value="AED">UAE Dirham (AED)</option>
            <option value="CAD">Canadian Dollar (CAD)</option>
          </select>
          <span>
            This preference is saved for future currency display settings.
            Existing receipt amounts retain their original currencies.
          </span>
        </label>
      </section>

      <section className="panel settings-panel">
        <h3>Notifications</h3>
        <p>Choose which notifications you want to receive.</p>
        <label className="settings-option">
          <div>
            <strong>Receipt notifications</strong>
            <span>Notify me when a receipt is successfully saved.</span>
          </div>
          <input type="checkbox" checked={settings.receiptNotifications}
            onChange={(event) => updateSetting("receiptNotifications", event.target.checked)} />
        </label>
        <label className="settings-option">
          <div>
            <strong>Spending alerts</strong>
            <span>Enable important spending alerts when available.</span>
          </div>
          <input type="checkbox" checked={settings.spendingNotifications}
            onChange={(event) => updateSetting("spendingNotifications", event.target.checked)} />
        </label>
      </section>
      <p className="settings-saved"><span>✓</span> Preferences are saved automatically.</p>
    </section>
  );
}

function App() {
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [activePage, setActivePage] = useState("dashboard");
  const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const saved = localStorage.getItem("cashComradeNotifications");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [showNotifications, setShowNotifications] = useState(false);

  const unreadCount = notifications.filter(
    (notification) => !notification.read
  ).length;

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem("cashComradeSettings");
    if (saved) {
      try {
        return {
          darkMode: false,
          currency: "USD",
          receiptNotifications: true,
          spendingNotifications: true,
          ...JSON.parse(saved),
        };
      } catch {
        // Use default settings.
      }
    }

    return {
      darkMode: false,
      currency: "USD",
      receiptNotifications: true,
      spendingNotifications: true,
    };
  });

  useEffect(() => {
    localStorage.setItem("cashComradeSettings", JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(
      "cashComradeNotifications",
      JSON.stringify(notifications)
    );
  }, [notifications]);

  useEffect(() => {
    function handleNewNotification(event: Event) {
      if (!settings.receiptNotifications) return;

      const customEvent = event as CustomEvent<{
        title: string;
        message: string;
        type: "success" | "info" | "warning";
      }>;

      const newNotification: AppNotification = {
        ...customEvent.detail,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        read: false,
      };

      setNotifications((previous) => [newNotification, ...previous]);
    }

    window.addEventListener("cash-comrade-notification", handleNewNotification);
    return () => window.removeEventListener(
      "cash-comrade-notification", handleNewNotification
    );
  }, [settings.receiptNotifications]);

  function markNotificationRead(id: string) {
    setNotifications((previous) =>
      previous.map((notification) =>
        notification.id === id ? { ...notification, read: true } : notification
      )
    );
  }

  function markAllNotificationsRead() {
    setNotifications((previous) =>
      previous.map((notification) => ({ ...notification, read: true }))
    );
  }

  function clearNotifications() {
    setNotifications([]);
  }

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");

  

useEffect(() => {
  let isMounted = true;

  async function checkBackend() {
    try {
      const response = await fetch(`${API}/api/health`);

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const healthData = await response.json();

      if (isMounted) {
        setBackendStatus(
          healthData.status === "healthy" ? "Connected" : "Offline"
        );
      }
    } catch {
      if (isMounted) {
        setBackendStatus("Offline");
      }
    }
  }

  async function loadDashboard() {
    try {
      const response = await fetch(`${API}/api/analytics`);

      if (!response.ok) {
        throw new Error("Could not load dashboard analytics.");
      }

      const analyticsData = await response.json();

      if (isMounted) {
        setAnalytics(analyticsData);
        setAnalyticsError("");
      }
    } catch (error) {
      if (isMounted) {
        setAnalyticsError(
          error instanceof Error ? error.message : "Something went wrong."
        );
      }
    } finally {
      if (isMounted) {
        setAnalyticsLoading(false);
      }
    }
  }

  checkBackend();
  loadDashboard();

  return () => {
    isMounted = false;
  };
}, []);



  const primaryCurrency =
    analytics?.totals_by_currency?.[0]?.currency || "USD";

  const monthlyData = (analytics?.monthly_spending || [])
    .filter((entry) => entry.currency === primaryCurrency)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((entry) => ({
      month: formatMonth(entry.month),
      amount: entry.amount,
    }));

  const categoryData = (analytics?.category_spending || []).filter(
    (entry) => entry.currency === primaryCurrency
  );

  const categoryMaximum = Math.max(
    ...categoryData.map((category) => category.amount), 1
  );

  const recentTransactions = analytics?.totals_by_currency || [];

  return (
    <div className={`app ${settings.darkMode ? "dark-theme" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Wallet size={23} /></div>
          <div>
            <h2>Cash Comrade</h2>
            <span>Expense Intelligence</span>
          </div>
        </div>

        <p className="nav-label">MENU</p>
        <nav className="navigation">
          <a className={`nav-item ${activePage === "dashboard" ? "active" : ""}`}
            onClick={() => setActivePage("dashboard")}>
            <LayoutDashboard size={19} /> Dashboard
          </a>
          <a className={`nav-item ${activePage === "scanner" ? "active" : ""}`}
            onClick={() => setActivePage("scanner")}>
            <Receipt size={19} /> Smart Scanner
          </a>
          <a className={`nav-item ${activePage === "history" ? "active" : ""}`}
            onClick={() => setActivePage("history")}>
            <Receipt size={19} /> Receipt History
          </a>
          <a className={`nav-item ${activePage === "analytics" ? "active" : ""}`}
            onClick={() => setActivePage("analytics")}>
            <ChartNoAxesCombined size={19} /> Analytics
          </a>
          <a className={`nav-item ${activePage === "ai" ? "active" : ""}`}
            onClick={() => setActivePage("ai")}>
            <MessageCircle size={19} /> AI Companion
          </a>
        </nav>

        <div className="sidebar-bottom">
          <a className={`nav-item ${activePage === "settings" ? "active" : ""}`}
            onClick={() => setActivePage("settings")}>
            <Settings size={19} /> Settings
          </a>
          <button className="profile" type="button"
            onClick={() => setActivePage("account")}>
            <div className="avatar">CC</div>
            <div>
              <strong>My Account</strong>
              <span>Personal workspace</span>
            </div>
          </button>
        </div>
      </aside>

      <main className="main-content">
        {activePage === "scanner" ? (
          <Scanner />
        ) : activePage === "history" ? (
          <>
            <header className="topbar">
              <div className="breadcrumb">Workspace / <strong>Receipt History</strong></div>
              <div className="backend-status">Backend: {backendStatus}</div>
            </header>
            <ReceiptHistory selectedReceiptId={selectedReceiptId} />
          </>
        ) : activePage === "analytics" ? (
          <>
            <header className="topbar">
              <div className="breadcrumb">Workspace / <strong>Analytics</strong></div>
              <div className="backend-status">Backend: {backendStatus}</div>
            </header>
            <AnalyticsPage />
          </>
        ) : activePage === "ai" ? (
          <>
            <header className="topbar">
              <div className="breadcrumb">Workspace / <strong>AI Companion</strong></div>
              <div className="backend-status">Backend: {backendStatus}</div>
            </header>
            <AICompanion />
          </>
        ) : activePage === "settings" ? (
          <>
            <header className="topbar">
              <div className="breadcrumb">Workspace / <strong>Settings</strong></div>
              <div className="backend-status">Backend: {backendStatus}</div>
            </header>
            <SettingsPage settings={settings} setSettings={setSettings} />
          </>
        ) : (
          <>
            <header className="topbar">
              <div className="breadcrumb">Workspace / <strong>Overview</strong></div>

              <div className="top-actions">
                <GlobalSearch
  onOpenHistory={(receiptId) => {
    setSelectedReceiptId(receiptId);
    setActivePage("history");
  }}
/>

                <div className="notification-wrapper">
                  <button className="icon-button notification-bell"
                    type="button" aria-label="Notifications"
                    onClick={() => setShowNotifications((previous) => !previous)}>
                    <Bell size={19} />
                    {unreadCount > 0 && (
                      <span className="notification-count">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="notification-panel">
                      <div className="notification-heading">
                        <div>
                          <strong>Notifications</strong>
                          <span>{unreadCount} unread</span>
                        </div>
                        <button type="button" onClick={markAllNotificationsRead}
                          disabled={unreadCount === 0}>
                          Mark all read
                        </button>
                      </div>

                      <div className="notification-list">
                        {notifications.length === 0 ? (
                          <div className="notification-empty">
                            <Bell size={24} />
                            <strong>No notifications yet</strong>
                            <span>Saved receipt updates will appear here.</span>
                          </div>
                        ) : notifications.map((notification) => (
                          <button type="button" key={notification.id}
                            className={`notification-item ${notification.read ? "read" : "unread"}`}
                            onClick={() => markNotificationRead(notification.id)}>
                            <span className={`notification-indicator ${notification.type}`} />
                            <span className="notification-content">
                              <strong>{notification.title}</strong>
                              <span>{notification.message}</span>
                              <small>{new Date(notification.createdAt).toLocaleString()}</small>
                            </span>
                          </button>
                        ))}
                      </div>

                      {notifications.length > 0 && (
                        <button type="button" className="notification-clear"
                          onClick={clearNotifications}>
                          Clear notification history
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="backend-status">
                  <span className={`status-dot ${backendStatus === "Connected" ? "online" : "offline"}`} />
                  Backend: {backendStatus}
                </div>
                <div className="avatar">CC</div>
              </div>
            </header>

            <section className="dashboard">
              <div className="welcome-row">
                <div>
                  <p className="eyebrow">FINANCIAL OVERVIEW</p>
                  <h1>Good afternoon!</h1>
                  <p className="subtitle">
                    Here's what's happening with your money today. Keep track
                    of your expenses and stay on top of your finances.
                  </p>
                </div>
                <button className="primary-button"
                  onClick={() => setActivePage("scanner")}>
                  <Plus size={18} /> Add expense
                </button>
              </div>

              {analyticsLoading && <p>Loading your real spending data...</p>}
              {analyticsError && (
                <div className="scanner-alert error-alert">{analyticsError}</div>
              )}

              {!analyticsLoading && analytics && (
                <>
                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-heading">Total spending <Wallet size={19} /></div>
                      {analytics.totals_by_currency.length === 0 ? (
                        <h2>—</h2>
                      ) : analytics.totals_by_currency.map((entry) => (
                        <h2 key={entry.currency}>
                          {formatMoney(entry.amount, entry.currency)}
                        </h2>
                      ))}
                      <span className="stat-note">Calculated from saved receipts</span>
                    </div>

                    <div className="stat-card">
                      <div className="stat-heading">Saved receipts <Receipt size={19} /></div>
                      <h2>{analytics.receipt_count}</h2>
                      <span className="stat-note">Total receipts in database</span>
                    </div>
                  </div>

                  <div className="content-grid">
                    <section className="panel chart-panel">
                      <div className="panel-heading">
                        <div>
                          <h3>Spending overview</h3>
                          <p>Your monthly spending trends</p>
                        </div>
                        <span>{primaryCurrency}</span>
                      </div>

                      <div className="chart-amount">
                        {monthlyData.length > 0
                          ? formatMoney(monthlyData[monthlyData.length - 1].amount, primaryCurrency)
                          : formatMoney(0, primaryCurrency)}
                        <span>Latest recorded month</span>
                      </div>

                      <div className="chart">
                        {monthlyData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={monthlyData}>
                              <defs>
                                <linearGradient id="spendingGradient" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#457B9D" stopOpacity={0.25} />
                                  <stop offset="100%" stopColor="#457B9D" stopOpacity={0.02} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5ECE7" />
                              <XAxis dataKey="month" axisLine={false} tickLine={false} />
                              <YAxis axisLine={false} tickLine={false} />
                              <Tooltip formatter={(value) =>
                                formatMoney(Number(value), primaryCurrency)} />
                              <Area type="monotone" dataKey="amount"
                                stroke="#457B9D" strokeWidth={3}
                                fill="url(#spendingGradient)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        ) : <p>No monthly spending data yet.</p>}
                      </div>
                    </section>

                    <section className="panel category-panel">
                      <div className="panel-heading">
                        <div>
                          <h3>Spending categories</h3>
                          <p>Where your money goes</p>
                        </div>
                        <button className="more-button"><MoreHorizontal /></button>
                      </div>

                      <div className="category-list">
                        {categoryData.length === 0 && <p>No category data available yet.</p>}
                        {categoryData.map((category) => {
                          const Icon = getCategoryIcon(category.category);
                          const percentage = (category.amount / categoryMaximum) * 100;

                          return (
                            <div className="category-item" key={category.category}>
                              <div className="category-top">
                                <div className="category-name">
                                  <span className="category-icon"><Icon size={18} /></span>
                                  <strong>{category.category}</strong>
                                </div>
                                <strong>{formatMoney(category.amount, category.currency)}</strong>
                              </div>
                              <div className="progress-track">
                                <div className="progress-fill" style={{ width: `${percentage}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </div>

                  <section className="panel transactions-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Spending by currency</h3>
                        <p>Totals kept separate by currency</p>
                      </div>
                      <button className="view-all" onClick={() => setActivePage("history")}>
                        View receipts <ArrowUpRight size={15} />
                      </button>
                    </div>

                    <div className="transaction-table">
                      {recentTransactions.map((entry) => (
                        <div className="transaction-row" key={entry.currency}>
                          <div className="transaction-name">
                            <span className="transaction-icon"><Wallet size={19} /></span>
                            <strong>{entry.currency} spending</strong>
                          </div>
                          <span className="transaction-category">All receipts</span>
                          <span className="transaction-date">{analytics.receipt_count} receipts</span>
                          <strong className="transaction-amount">
                            {formatMoney(entry.amount, entry.currency)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              <footer>
                © 2026 Cash Comrade · Every bill has a story. Let's understand it.
              </footer>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
