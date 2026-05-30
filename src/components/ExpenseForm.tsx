/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  FileText,
  Sparkles,
  ClipboardList,
  AlertCircle,
  CheckCircle,
  CreditCard,
  DollarSign,
  User,
  Calendar,
  Layers,
  StickyNote,
  Send,
  X,
  Plus
} from "lucide-react";
import { ExpenseRow, ExtractionResult } from "../types";

interface ExpenseFormProps {
  onSync: (row: ExpenseRow) => Promise<void>;
  isSheetConnected: boolean;
}

const CATEGORIES = [
  "C0-Tạm Ứng (ko hoạch toán)",
  "C10-Thuế & khoản phải nộp Nhà nước",
  "C11-Phúc lợi & Hoạt động nội bộ",
  "C12_Khấu Hao TSCD",
  "C13-Chi Khác",
  "C1-CP Giá vốn hàng hóa",
  "C2-CP Văn Phòng Cố Định",
  "C3-CP Hoạt động Kinh Doanh",
  "C4-CP Công cụ Dụng cụ",
  "C5-Nguyên Vật Liệu Sản Xuất",
  "C6-Lương Nhân Công Sơ Chế",
  "C7-Lương HĐ chính thức, BHXH",
  "C8-Bảo trì, sửa chữa TS & Thiết bị",
  "C9_CP IQF Research&Development"
];

export default function ExpenseForm({ onSync, isSheetConnected }: ExpenseFormProps) {
  // submissionOption: 1 = Gửi Yêu cầu thanh toán kèm chứng từ, 2 = Gửi đề xuất tạm ứng chưa có chứng từ
  const [submissionOption, setSubmissionOption] = useState<1 | 2>(1);

  // Input fields state (editable anytime)
  const [requester, setRequester] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  const [date, setDate] = useState(() => {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, "0");
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const y = now.getFullYear();
    return `${d}/${m}/${y}`;
  });
  const [category, setCategory] = useState("C13-Chi Khác");
  const [details, setDetails] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [rawAmountInput, setRawAmountInput] = useState(""); // Raw input for typing dots like 40.000 safely
  const [supplier, setSupplier] = useState("");
  const [receiptStatus, setReceiptStatus] = useState("Khớp chứng từ");
  const [notes, setNotes] = useState("");

  // Raw source state
  const [inputText, setInputText] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);

  // State flags
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [hasAIAnalyzed, setHasAIAnalyzed] = useState(false);

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync category default when submissionOption changes (for advances we can default to C0)
  useEffect(() => {
    if (submissionOption === 2) {
      setCategory("C0-Tạm Ứng (ko hoạch toán)");
      setReceiptStatus("Chưa có chứng từ");
    } else {
      setCategory("C13-Chi Khác");
      setReceiptStatus("Khớp chứng từ");
    }
  }, [submissionOption]);

  // Handle formatted amount typing
  const handleAmountChange = (val: string) => {
    setRawAmountInput(val);
    const cleaned = val.replace(/\./g, "").replace(/,/g, "");
    if (cleaned === "") {
      setAmount("");
    } else {
      const parsed = parseFloat(cleaned);
      setAmount(isNaN(parsed) ? "" : parsed);
    }
  };

  // File upload processing
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setExtractError("Vui lòng chỉ chọn các tệp hình ảnh (JPEG, PNG, v.v.).");
        return;
      }
      setImageFile(file);

      const reader = new FileReader();
      reader.onloadstart = () => setImageLoading(true);
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
        setImageLoading(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const getBase64Raw = (dataUrl: string): string => dataUrl.split(",")[1];
  const getMimeType = (dataUrl: string): string => {
    const match = dataUrl.match(/data:([^;]+);/);
    return match ? match[1] : "image/jpeg";
  };

  // Perform AI Extraction using top-level backend API
  const handleAIExtract = async () => {
    setIsExtracting(true);
    setExtractError(null);
    setSyncStatus(null);
    try {
      let base64Image = undefined;
      let mimeType = undefined;

      if (imagePreview) {
        base64Image = getBase64Raw(imagePreview);
        mimeType = getMimeType(imagePreview);
      }

      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: inputText,
          image: base64Image,
          imageType: mimeType,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Gặp lỗi khi xử lý dữ liệu.");
      }

      const outcome = await res.json();
      if (outcome.success && outcome.data) {
        const d = outcome.data;
        // Autofill state
        if (d.requester) setRequester(d.requester);
        if (d.date) setDate(d.date);
        if (d.category) setCategory(d.category);
        if (d.details) setDetails(d.details);
        if (d.amount) {
          const numAmt = Number(d.amount);
          setAmount(numAmt);
          setRawAmountInput(numAmt.toLocaleString("vi-VN"));
        }
        if (d.bankName) setBankName(d.bankName);
        if (d.accountNumber) setAccountNumber(d.accountNumber);
        if (d.accountName) setAccountName(d.accountName);
        if (d.supplier) setSupplier(d.supplier);
        if (d.receiptStatus) setReceiptStatus(d.receiptStatus);
        if (d.notes) setNotes(d.notes);

        setHasAIAnalyzed(true);
      } else {
        throw new Error("Không thể trích xuất thông tin, vui lòng điền tay.");
      }
    } catch (err: any) {
      console.error(err);
      setExtractError(err.message || "Không thể kết nối đến hệ thống AI. Bạn có thể tự điền tay.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handlePreSync = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requester.trim()) {
      setExtractError("Tên người yêu cầu không được để trống.");
      return;
    }
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      if (submissionOption === 1) {
        setExtractError("Vui lòng tải ảnh hóa đơn/bản ghi và bấm nút 'Giải mã chứng từ & Phân loại bằng AI' để bốc tách số tiền tự động.");
      } else {
        setExtractError("Vui lòng nhập số tiền đề nghị tạm ứng phù hợp.");
      }
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmSync = async () => {
    setShowConfirmModal(false);
    setIsSyncing(true);
    setSyncStatus(null);

    const syncRow: ExpenseRow = {
      date,
      requester,
      category,
      details: details || `${submissionOption === 1 ? "Yêu cầu thanh toán" : "Đề xuất tạm ứng"}`,
      amount: Number(amount),
      bankName: bankName || "N/A",
      accountNumber: accountNumber || "N/A",
      accountName: accountName || "N/A",
      receiptStatus: submissionOption === 2 ? "Chưa có chứng từ" : (receiptStatus || "Khớp chứng từ"),
      approvalStatus: "Chờ duyệt",
      notes: notes || ""
    };

    try {
      await onSync(syncRow);
      setSyncStatus({
        type: "success",
        message: `${submissionOption === 1 ? "Yêu cầu thanh toán" : "Đề xuất tạm ứng"} đã được đồng bộ trực tiếp lên Google Sheets!`,
      });
      // Clear fields on success to make way for new requests
      setRequester("");
      setDetails("");
      setAmount("");
      setRawAmountInput("");
      setBankName("");
      setAccountNumber("");
      setAccountName("");
      setSupplier("");
      setNotes("");
      setInputText("");
      setImageFile(null);
      setImagePreview(null);
      setHasAIAnalyzed(false);
    } catch (err: any) {
      console.error(err);
      setSyncStatus({
        type: "error",
        message: err.message || "Gặp sự cố đồng bộ, dữ liệu chưa đưa lên Google Sheets.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const clearFile = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: PHẦN 1 CARD */}
      <div className="bg-brand-cream rounded-2xl border border-brand-green/10 p-6 shadow-xs relative overflow-hidden transition-all duration-300">
        <div className="absolute top-0 right-0 w-32 h-32 bg-brand-pink/5 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>
        
        {/* Title Section */}
        <div className="flex items-start justify-between mb-5 border-b border-brand-green/10 pb-4">
          <div className="flex items-center space-x-2.5">
            <span className="flex items-center justify-center w-7 h-7 bg-brand-green text-white rounded-lg text-xs font-bold shrink-0">
              01
            </span>
            <div>
              <h2 className="font-bold text-brand-green-dark text-base tracking-tight leading-tight">
                Phần 1: Gửi yêu cầu thanh toán và chứng từ
              </h2>
              <p className="text-[11px] text-brand-green font-medium tracking-wide mt-0.5">
                Điền thông tin đề xuất và đính kèm hóa đơn đối chiếu
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handlePreSync} className="space-y-5">
          {/* LỰA CHỌN PHƯƠNG THỨC GỬI (ĐÁP ỨNG THIẾT KẾ PHẦN 1 THEO OPTION) */}
          <div className="bg-brand-green/5 p-1 rounded-xl flex gap-1 border border-brand-green/10">
            <button
              type="button"
              onClick={() => setSubmissionOption(1)}
              className={`flex-1 py-2 px-1.5 text-[10.5px] font-extrabold rounded-lg transition-all cursor-pointer ${
                submissionOption === 1
                  ? "bg-brand-green text-white shadow-2xs"
                  : "text-brand-green-dark hover:bg-brand-green/10"
              }`}
            >
              1. Có Chứng Từ Thanh Toán
            </button>
            <button
              type="button"
              onClick={() => setSubmissionOption(2)}
              className={`flex-1 py-2 px-1.5 text-[10.5px] font-extrabold rounded-lg transition-all cursor-pointer ${
                submissionOption === 2
                  ? "bg-brand-green text-white shadow-2xs"
                  : "text-brand-green-dark hover:bg-brand-green/10"
              }`}
            >
              2. Đề Xuất Tạm Ứng (Không Chứng Từ)
            </button>
          </div>

          {/* Main Info Inputs Block */}
          <div className="space-y-3.5">
            {/* Requester name */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                <User className="w-3.5 h-3.5 text-brand-pink" />
                <span>Người yêu cầu <span className="text-brand-pink">*</span></span>
              </label>
              <input
                type="text"
                placeholder="Nhập tên nhân viên đề xuất..."
                required
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
                className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-green focus:ring-1 focus:ring-brand-green rounded-xl px-3 text-xs outline-none transition-all placeholder:text-slate-400 font-medium text-slate-800"
              />
            </div>

            {/* Recipient Bank Information Block */}
            <div className="p-4 bg-brand-green-light border border-brand-green/10 rounded-xl space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-brand-green-dark">
                <CreditCard className="w-4 h-4 text-brand-pink" />
                <span>Thông tin tài khoản thụ hưởng <span className="text-brand-pink-dark">(nhận tiền)</span></span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Bank Name */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider font-semibold text-brand-green opacity-90 block">
                    Ngân hàng
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: MB Bank, VCB..."
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full h-9 bg-white border border-brand-green/10 focus:border-brand-green rounded-lg px-2.5 text-xs outline-none transition-all font-semibold text-slate-800"
                  />
                </div>

                {/* Account Number */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider font-semibold text-brand-green opacity-90 block">
                    Số tài khoản
                  </label>
                  <input
                    type="text"
                    placeholder="Nhập số tài khoản..."
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="w-full h-9 bg-white border border-brand-green/10 focus:border-brand-green rounded-lg px-2.5 text-xs outline-none transition-all font-mono text-slate-800"
                  />
                </div>

                {/* Beneficiary Name */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider font-semibold text-brand-green opacity-90 block">
                    Tên thụ hưởng
                  </label>
                  <input
                    type="text"
                    placeholder="VIET HOANG..."
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full h-9 bg-white border border-brand-green/10 focus:border-brand-green rounded-lg px-2.5 text-xs outline-none transition-all font-semibold text-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Structured details parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {submissionOption === 2 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                      <Calendar className="w-3.5 h-3.5 text-brand-green" />
                      <span>Ngày phát sinh (DD/MM/YYYY) <span className="text-brand-pink">*</span></span>
                    </label>
                    <input
                      type="text"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-green rounded-xl px-3 text-xs outline-none focus:ring-0 transition-colors font-mono font-medium text-slate-800"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-brand-pink" />
                      <span>Số tiền (VND) <span className="text-brand-pink">*</span></span>
                    </label>
                    <input
                      type="text"
                      placeholder="Nhập số tiền (ví dụ: 40.000)..."
                      required
                      value={rawAmountInput}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-pink font-mono font-bold text-brand-pink rounded-xl px-3 text-xs outline-none transition-all"
                    />
                    {amount !== "" && (
                      <div className="text-[10px] text-brand-green font-bold bg-brand-green-light border border-brand-green/10 px-2 py-0.5 rounded-md mt-1 animate-fade-in inline-block font-mono">
                        Số chuyển: {Number(amount).toLocaleString("vi-VN")} VND
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className={submissionOption === 2 ? "sm:col-span-2 space-y-1" : "space-y-1"}>
                <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                  <Layers className="w-3.5 h-3.5 text-brand-green" />
                  <span>Khoản mục chi phí</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-green rounded-xl px-3 text-xs outline-none transition-all font-semibold text-slate-800"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {submissionOption === 2 && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-green" />
                    <span>Nội dung chi tiết <span className="text-brand-pink">*</span></span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Đề xuất xin tạm ứng kinh phí sản xuất, mua bưởi da xanh..."
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-green rounded-xl px-3 text-xs outline-none transition-all text-slate-800"
                  />
                </div>
              )}

              {/* Conditional options for payment request WITH documents */}
              {submissionOption === 1 && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-brand-green-dark flex items-center space-x-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-green" />
                    <span>Đối chiếu chứng từ</span>
                  </label>
                  <input
                    type="text"
                    value={receiptStatus}
                    onChange={(e) => setReceiptStatus(e.target.value)}
                    className="w-full h-10 bg-white border border-brand-green/15 focus:border-brand-green rounded-xl px-3 text-xs outline-none tracking-wide text-brand-green font-semibold"
                  />
                </div>
              )}
            </div>

            {/* Notes field */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-brand-green-dark">Ghi chú bổ sung</label>
              <input
                type="text"
                placeholder="Nhập ghi chú hoặc nhắc nhở phục vụ phê duyệt..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full h-10 bg-white border border-brand-green/15 rounded-xl px-3 text-xs outline-none text-slate-800"
              />
            </div>
          </div>

          {/* AI Extraction Sources container - SHOWS ONLY IF SUBMISSIONOPTION === 1 */}
          {submissionOption === 1 && (
            <div className="p-4 bg-white/70 border border-brand-green/10 rounded-xl space-y-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green-dark block">
                Trợ lý Trích xuất thông tin thông minh (AI Scanner)
              </span>

              {/* Text details box */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500">Nội dung yêu cầu / Tin nhắn chat:</label>
                <textarea
                  placeholder="Dán tin nhắn Zalo, chat của nhân viên để AI tự động bốc tách và điền các ô phía trên, ví dụ: 'Nguyễn Hồng Đào ứng lương bưởi hồng 1.500.000 VND tài khoản ACB 8493...'"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="w-full h-20 bg-brand-cream/50 hover:bg-brand-cream/85 focus:bg-white border border-brand-green/10 rounded-lg p-2.5 text-xs outline-none transition-all placeholder:text-slate-400 font-sans"
                />
              </div>

              {/* Photo receipt drop */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500">Hình ảnh chứng từ đính kèm:</label>

                {!imagePreview ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border border-dashed border-brand-green/20 hover:border-brand-green/45 cursor-pointer rounded-lg p-3 text-center bg-brand-cream/20 hover:bg-brand-cream/40 transition-all flex items-center justify-center space-x-2"
                  >
                    <Upload className="w-4 h-4 text-brand-green/70" />
                    <span className="text-[11px] font-bold text-brand-green">Nhấp tải ảnh hóa đơn thanh toán</span>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                ) : (
                  <div className="relative border border-brand-green/10 rounded-lg p-2 bg-brand-cream/30 flex items-center justify-between">
                    <div className="flex items-center space-x-2 min-w-0">
                      <img
                        src={imagePreview}
                        alt="Preview"
                        className="w-10 h-10 object-cover rounded-md border border-slate-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="truncate text-[10px]">
                        <p className="font-semibold text-slate-700 truncate">{imageFile?.name}</p>
                        <p className="text-slate-400">{((imageFile?.size || 0) / 1024 / 1024).toFixed(2)} MB</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearFile}
                      className="p-1 text-brand-pink hover:bg-brand-pink-light rounded-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Action Trigger */}
              <button
                type="button"
                onClick={handleAIExtract}
                disabled={isExtracting || (!inputText.trim() && !imagePreview)}
                className="w-full h-9 bg-brand-green hover:bg-brand-green-dark text-white font-bold rounded-lg transition-all text-xs flex items-center justify-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isExtracting ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Trợ lý AI đang điền phom...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-brand-pink-light fill-brand-pink-light/20" />
                    <span>Giải mã chứng từ & Phân loại bằng AI</span>
                  </>
                )}
              </button>
            </div>
          )}

          {extractError && (
            <div className="p-3 bg-red-55/10 border border-brand-pink/20 text-[11px] text-red-800 rounded-xl flex items-start space-x-1.5 leading-relaxed font-normal animate-fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-brand-pink" />
              <span>{extractError}</span>
            </div>
          )}

          {/* AI Extracted Result Card */}
          {submissionOption === 1 && hasAIAnalyzed && (
            <div className="p-4 bg-brand-green-light border border-brand-green/20 rounded-xl space-y-3 shadow-2xs animate-fade-in">
              <div className="flex items-center space-x-1.5 text-xs font-bold text-brand-green-dark">
                <Sparkles className="w-4 h-4 text-brand-pink shrink-0 animate-pulse" />
                <span>KẾT QUẢ TRÍCH XUẤT CHỨNG TỪ BẰNG AI</span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-brand-green/10">
                  <span className="text-[10px] text-slate-400 font-bold block">Ngày phát sinh</span>
                  <span className="text-brand-green-dark font-mono font-bold leading-relaxed">{date || "N/A"}</span>
                </div>

                <div className="p-2.5 bg-white rounded-lg border border-brand-green/10">
                  <span className="text-[10px] text-slate-400 font-bold block">Số tiền thanh toán</span>
                  <span className="text-brand-pink font-mono font-extrabold leading-relaxed text-sm">
                    {amount ? Number(amount).toLocaleString("vi-VN") + " VND" : "0 VND"}
                  </span>
                </div>

                <div className="sm:col-span-2 p-2.5 bg-white rounded-lg border border-brand-green/10">
                  <span className="text-[10px] text-slate-400 font-bold block">Đối tác / Nhà cung cấp</span>
                  <span className="text-brand-green-dark font-bold leading-relaxed">{supplier || "N/A"}</span>
                </div>

                <div className="sm:col-span-2 p-2.5 bg-white rounded-lg border border-brand-green/10">
                  <span className="text-[10px] text-slate-400 font-bold block">Nội dung chi tiết</span>
                  <span className="text-brand-green-dark font-medium leading-relaxed">{details || "N/A"}</span>
                </div>
              </div>
            </div>
          )}

          {/* Form sync dispatcher */}
          <div className="pt-2">
            {!isSheetConnected ? (
              <div className="p-3.5 bg-brand-pink-light text-brand-pink-dark border border-brand-pink/20 text-xs rounded-xl text-center font-bold">
                Cảnh báo: Hệ thống chưa được Quản trị viên kết nối tệp Google Sheets cấu hình. Hãy liên hệ Ban điều hành để liên kết tệp.
              </div>
            ) : (
              <button
                type="submit"
                disabled={isSyncing}
                className="w-full h-11 bg-brand-pink hover:bg-brand-pink-dark text-white font-bold rounded-xl transition-all shadow-sm flex items-center justify-center space-x-2 cursor-pointer text-xs font-sans uppercase tracking-wide"
              >
                {isSyncing ? (
                  <span>Đang đưa lên Google Sheets...</span>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-white font-black" />
                    <span>{submissionOption === 1 ? "Lưu & Đưa lên Google Sheets" : "Gửi Đề xuất Tạm ứng"}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Sync Operation Feedback */}
      {syncStatus && (
        <div
          className={`p-4 border rounded-xl flex items-start space-x-2.5 ${
            syncStatus.type === "success"
              ? "bg-brand-green-light border-brand-green/20 text-brand-green-dark"
              : "bg-brand-pink-light border-brand-pink/20 text-brand-pink-dark"
          }`}
        >
          {syncStatus.type === "success" ? (
            <CheckCircle className="w-5 h-5 text-brand-green shrink-0 animate-bounce" />
          ) : (
            <AlertCircle className="w-5 h-5 text-brand-pink shrink-0" />
          )}
          <div className="text-xs">
            <p className="font-bold">{syncStatus.type === "success" ? "Tuyệt vời" : "Lỗi đồng bộ"}</p>
            <p className="mt-0.5 leading-relaxed">{syncStatus.message}</p>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG MODAL (MANDATORY POLICY) */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-green-dark/60 backdrop-blur-xs p-4">
          <div className="bg-brand-cream rounded-2xl max-w-md w-full border border-brand-pink/10 shadow-2xl overflow-hidden p-6 space-y-4 animate-scale-in">
            <div className="space-y-1 text-center">
              <h4 className="text-lg font-bold text-brand-green-dark">Xác nhận đưa lên Google Sheets?</h4>
              <p className="text-xs text-slate-400">
                Ghi thêm yêu cầu thanh toán đã chuẩn hóa vào dòng cuối cùng của bảng tính Google Sheets.
              </p>
            </div>

            <div className="p-4 bg-brand-green-light/40 border border-brand-green/10 rounded-xl space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-semibold font-sans">Người yêu cầu:</span>
                <span className="text-brand-green-dark font-bold">{requester}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-semibold font-sans">Nội dung chi:</span>
                <span className="text-slate-700 font-bold truncate max-w-[200px]" title={details}>
                  {details || "Không ghi cụ thể"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-semibold font-sans">Khoản mục:</span>
                <span className="text-slate-700 font-medium">
                  {category.split("-")[1] || category}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-semibold font-sans">Tài khoản thụ hưởng:</span>
                <span className="text-slate-700 font-semibold font-mono">
                  {bankName} - {accountNumber}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs border-t border-brand-green/10 pt-2.5 mt-2.5">
                <span className="text-brand-green-dark font-bold">Tổng tiền:</span>
                <span className="text-brand-pink font-bold text-base">
                  {Number(amount).toLocaleString("vi-VN")} VND
                </span>
              </div>
            </div>

            <div className="flex space-x-3 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 h-10 border border-brand-green/20 hover:bg-slate-50 text-slate-500 font-bold rounded-xl text-xs transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmSync}
                className="flex-1 h-10 bg-brand-pink hover:bg-brand-pink-dark text-white font-bold rounded-xl text-xs transition-transform transform active:scale-95 shadow-sm"
              >
                Xác nhận lưu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
