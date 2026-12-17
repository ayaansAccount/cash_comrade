
import { useEffect, useRef, useState } from "react";
import "./scanner.css";
import {
  UploadCloud,
  FileText,
  Sun,
  Moon,
  Save,
  AlertTriangle,
  CheckCircle,
  Loader2,
  Eye,
  ChevronDown,
  Trash2,
} from "lucide-react";

const API = "https://cash-comrade-1.onrender.com";

type Category = {
  id: number;
  name: string;
  description: string;
};

type ReceiptItemData = {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

type ReceiptData = {
  merchant: string;
  date: string;
  subtotal: number;
  tax: number;
  total: number;
};

const emptyReceipt: ReceiptData = {
  merchant: "",
  date: "",
  subtotal: 0,
  tax: 0,
  total: 0,
};

function money(value: number) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function parseReceipt(text: string): ReceiptData {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  const merchant =
    lines.find((line) => /^[A-Za-z]/.test(line) && line.length > 2) ||
    "Unknown Merchant";

  const dateMatch = text.match(
    /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/
  );

  let date = "";

  if (dateMatch) {
    const parts = dateMatch[1].split(/[/-]/);
    const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];

    date = `${parts[0].padStart(2, "0")}/${parts[1].padStart(2, "0")}/${year}`;
  }

  const findAmount = (pattern: RegExp) => {
    const match = text.match(pattern);
    return match ? Number(match[1].replace(/,/g, "")) : 0;
  };

  const subtotal = findAmount(
    /^\s*(?:sub[\s-]?total)\s*:?\s*\$?\s*([\d,]+\.\d{2})/im
  );

  const tax = findAmount(
    /^\s*(?:(?:state|sales)\s+)?tax(?:\s*\([^)]*\))?\s*:?\s*\$?\s*([\d,]+\.\d{2})/im
  );

  const total = findAmount(
    /^\s*(?:grand\s+total|total\s+due|total)\s*:?\s*\$?\s*([\d,]+\.\d{2})/im
  );

  return { merchant, date, subtotal, tax, total };
}

function parseReceiptItems(text: string): ReceiptItemData[] {
  const lines = text.split(/\r?\n/);
  const items: ReceiptItemData[] = [];

  const itemPattern =
    /^\s*(\d+(?:\.\d+)?)\s+(.+?)\s+\$?\s*([\d,]+\.\d{2})\s*$/;

  for (const line of lines) {
    if (
      /^\s*(subtotal|sub-total|state tax|sales tax|tax|grand total|total)\b/i.test(
        line
      )
    ) {
      break;
    }

    const match = line.match(itemPattern);
    if (!match) continue;

    const quantity = Number(match[1]);
    const description = match[2].trim();
    const lineTotal = Number(match[3].replace(/,/g, ""));

    if (!description || quantity <= 0) continue;

    items.push({
      description,
      quantity,
      unit_price: Number((lineTotal / quantity).toFixed(2)),
      line_total: lineTotal,
    });
  }

  return items;
}

export default function Scanner() {
  const fileInput = useRef<HTMLInputElement>(null);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("cash-comrade-theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rawText, setRawText] = useState("");
  const [filename, setFilename] = useState("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [items, setItems] = useState<ReceiptItemData[]>([]);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  const [receipt, setReceipt] = useState<ReceiptData>(emptyReceipt);

  useEffect(() => {
    document.documentElement.dataset.scannerTheme = theme;

    try {
      localStorage.setItem("cash-comrade-theme", theme);
    } catch {
      // Theme still works for the current session.
    }
  }, [theme]);

  useEffect(() => {
    fetch(`${API}/api/categories`)
      .then((response) => {
        if (!response.ok) throw new Error("Could not load categories.");
        return response.json();
      })
      .then((data) => setCategories(data))
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Could not load categories."
        );
      });
  }, []);

  const updateReceipt = (
    field: keyof ReceiptData,
    value: string | number
  ) => {
    setReceipt((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateItem = (
    index: number,
    field: keyof ReceiptItemData,
    value: string | number
  ) => {
    setItems((previous) =>
      previous.map((item, i) => {
        if (i !== index) return item;

        const updated = { ...item, [field]: value };

        if (field === "quantity" || field === "unit_price") {
          updated.line_total = Number(
            (Number(updated.quantity) * Number(updated.unit_price)).toFixed(2)
          );
        }

        return updated;
      })
    );
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;

    const allowed = ["image/jpeg", "image/png", "application/pdf"];

    if (!allowed.includes(file.type)) {
      setError("Please upload a JPG, PNG, or PDF file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("The file must be smaller than 10 MB.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    setSavedId(null);
    setRawText("");
    setFilename(file.name);
    setReceipt(emptyReceipt);
    setItems([]);
    setCategoryId("");
    setShowRawText(false);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API}/api/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Upload failed.");
      }

      const extracted = data.extracted_text || "";

      setRawText(extracted);
      setReceipt(parseReceipt(extracted));
      setItems(parseReceiptItems(extracted));

      setSuccess(
        "Receipt scanned successfully. Review the details and items."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveReceipt = async () => {
    if (!receipt.merchant.trim()) {
      setError("Please enter the merchant name.");
      return;
    }

    if (!categoryId) {
      setError("Please select a category for this receipt.");
      return;
    }

    if (receipt.total <= 0) {
      setError("Please enter a valid receipt total.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const dateParts = receipt.date.split("/");
      let isoDate: string | null = null;

      if (dateParts.length === 3) {
        isoDate = `${dateParts[2]}-${dateParts[0]}-${dateParts[1]}`;
      }

      const payload = {
        original_filename: filename,
        merchant: receipt.merchant,
        receipt_date: isoDate,
        subtotal: receipt.subtotal || null,
        tax: receipt.tax || null,
        total: receipt.total,
        currency: "USD",
        extracted_text: rawText,
        category_id: Number(categoryId),
        items: items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          line_total: item.line_total,
          category_id: null,
        })),
      };

      const response = await fetch(`${API}/api/receipts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not save receipt.");
      }

      setSavedId(data.receipt_id);

      window.dispatchEvent(
        new CustomEvent("cash-comrade-notification", {
          detail: {
            title: "Receipt saved successfully",
            message: `${receipt.merchant} was saved. Total: ${money(receipt.total)}`,
            type: "success",
          },
        })
      );

      setSuccess(
        `Receipt saved successfully! ${data.items_saved ?? items.length} items saved. Receipt ID: ${data.receipt_id}`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save receipt."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`scanner-shell theme-${theme}`}>
      <div className="scanner-container">
        <header className="scanner-header">
          <div>
            <div className="scanner-eyebrow">DOCUMENT INTELLIGENCE</div>
            <h1>Smart Scanner</h1>
            <p>Turn your receipts into organised expense data.</p>
          </div>

          <button
            className="theme-toggle"
            onClick={() =>
              setTheme((previous) =>
                previous === "light" ? "dark" : "light"
              )
            }
            type="button"
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            <span>{theme === "light" ? "Dark mode" : "Light mode"}</span>
          </button>
        </header>

        <section className="scanner-card upload-card">
          <div className="section-heading">
            <div className="heading-icon">
              <UploadCloud size={21} />
            </div>
            <div>
              <h2>Upload your receipt</h2>
              <p>Choose an image or PDF to extract its details.</p>
            </div>
          </div>

          <div
            className="upload-area"
            onClick={() => !loading && fileInput.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              uploadFile(event.dataTransfer.files?.[0]);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                fileInput.current?.click();
              }
            }}
          >
            <div className="upload-icon">
              <UploadCloud size={30} />
            </div>
            <strong>Click to upload or drag and drop</strong>
            <span>JPG, PNG or PDF · Maximum 10 MB</span>

            <input
              ref={fileInput}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf"
              hidden
              onChange={(event) => {
                uploadFile(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </div>

          {filename && (
            <div className="selected-file">
              <FileText size={18} />
              <span>{filename}</span>
            </div>
          )}

          {loading && (
            <div className="scanner-status">
              <Loader2 className="spin" size={18} />
              Extracting text from your receipt...
            </div>
          )}
        </section>

        {error && (
          <div className="scanner-alert error-alert">
            <AlertTriangle size={19} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="scanner-alert success-alert">
            <CheckCircle size={19} />
            <span>{success}</span>
          </div>
        )}

        {rawText && (
          <>
            <section className="scanner-card">
              <div className="section-heading">
                <div className="heading-icon">
                  <FileText size={21} />
                </div>
                <div>
                  <h2>Receipt details</h2>
                  <p>Check the details detected by OCR.</p>
                </div>
              </div>

              <div className="receipt-details-grid">
                <label className="scanner-field">
                  <span>Merchant</span>
                  <input
                    value={receipt.merchant}
                    disabled={savedId !== null}
                    onChange={(event) =>
                      updateReceipt("merchant", event.target.value)
                    }
                    placeholder="Merchant name"
                  />
                </label>

                <label className="scanner-field">
                  <span>Date (MM/DD/YYYY)</span>
                  <input
                    value={receipt.date}
                    disabled={savedId !== null}
                    onChange={(event) =>
                      updateReceipt("date", event.target.value)
                    }
                    placeholder="10/14/2026"
                  />
                </label>
              </div>
            </section>

            <section className="scanner-card">
              <div className="section-heading">
                <div className="heading-icon">
                  <FileText size={21} />
                </div>
                <div>
                  <h2>Receipt category</h2>
                  <p>Select one category for the entire receipt.</p>
                </div>
              </div>

              <label className="scanner-field">
                <span>Choose category</span>
                <select
                  value={categoryId}
                  disabled={savedId !== null}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">Select a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <p className="scanner-footnote">
                This category will apply to the complete receipt total.
              </p>
            </section>

            <section className="scanner-card">
              <div className="section-heading">
                <div className="heading-icon">
                  <FileText size={21} />
                </div>
                <div>
                  <h2>Purchased items</h2>
                  <p>Review and edit the items detected on your receipt.</p>
                </div>
              </div>

              {items.length === 0 ? (
                <p className="scanner-footnote">
                  No individual items were detected. You can still save the receipt.
                </p>
              ) : (
                <div className="summary-list">
                  {items.map((item, index) => (
                    <div className="receipt-item-row" key={index}>
                      <label className="scanner-field">
                        <span>Item description</span>
                        <input
                          value={item.description}
                          disabled={savedId !== null}
                          onChange={(event) =>
                            updateItem(index, "description", event.target.value)
                          }
                        />
                      </label>

                      <label className="scanner-field">
                        <span>Qty</span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.quantity}
                          disabled={savedId !== null}
                          onChange={(event) =>
                            updateItem(index, "quantity", Number(event.target.value))
                          }
                        />
                      </label>

                      <label className="scanner-field">
                        <span>Unit price ($)</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          disabled={savedId !== null}
                          onChange={(event) =>
                            updateItem(index, "unit_price", Number(event.target.value))
                          }
                        />
                      </label>

                      <div className="scanner-field">
                        <span>Line total</span>
                        <strong>{money(item.line_total)}</strong>
                      </div>

                      {savedId === null && (
                        <button
                          type="button"
                          className="remove-item-button"
                          onClick={() =>
                            setItems((previous) =>
                              previous.filter((_, i) => i !== index)
                            )
                          }
                          aria-label="Remove item"
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="scanner-footnote">
                {items.length} item(s) detected.
              </p>
            </section>

            <section className="scanner-card">
              <div className="section-heading">
                <div className="heading-icon">
                  <Save size={21} />
                </div>
                <div>
                  <h2>Financial summary</h2>
                  <p>Review the amounts printed on your receipt.</p>
                </div>
              </div>

              <div className="summary-list">
                <label className="scanner-field summary-input">
                  <span>Printed subtotal ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.subtotal}
                    disabled={savedId !== null}
                    onChange={(event) =>
                      updateReceipt("subtotal", Number(event.target.value))
                    }
                  />
                </label>

                <label className="scanner-field summary-input">
                  <span>Tax ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.tax}
                    disabled={savedId !== null}
                    onChange={(event) =>
                      updateReceipt("tax", Number(event.target.value))
                    }
                  />
                </label>

                <label className="scanner-field summary-input">
                  <span>Printed total ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.total}
                    disabled={savedId !== null}
                    onChange={(event) =>
                      updateReceipt("total", Number(event.target.value))
                    }
                  />
                </label>

                <div className="summary-grand-total">
                  <span>Receipt total</span>
                  <strong>{money(receipt.total)}</strong>
                </div>
              </div>

              <button
                className="save-button"
                onClick={saveReceipt}
                disabled={saving || savedId !== null || categories.length === 0}
                type="button"
              >
                {saving ? (
                  <>
                    <Loader2 className="spin" size={19} />
                    Saving receipt...
                  </>
                ) : savedId !== null ? (
                  <>
                    <CheckCircle size={19} />
                    Saved · Receipt #{savedId}
                  </>
                ) : (
                  <>
                    <Save size={19} />
                    Save receipt to PostgreSQL
                  </>
                )}
              </button>
            </section>

            <section className="scanner-card raw-text-card">
              <button
                className="raw-text-toggle"
                onClick={() => setShowRawText((previous) => !previous)}
                type="button"
              >
                <Eye size={18} />
                View original OCR text
                <ChevronDown
                  size={18}
                  className={showRawText ? "chevron-open" : ""}
                />
              </button>

              {showRawText && (
                <pre className="raw-text-content">{rawText}</pre>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
