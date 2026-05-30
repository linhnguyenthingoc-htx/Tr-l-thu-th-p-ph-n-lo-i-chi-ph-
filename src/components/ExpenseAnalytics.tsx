/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  TrendingUp,
  Receipt,
  Layers,
  ChevronDown,
  Search,
  Filter,
  CheckCircle,
  Clock,
  HelpCircle,
  FileSpreadsheet,
  AlertCircle,
  TrendingDown as TrendingDownIcon,
  PiggyBank,
  CheckCircle2,
  Hourglass
} from "lucide-react";
import { ExpenseRow } from "../types";

interface ExpenseAnalyticsProps {
  rows: ExpenseRow[];
  loading: boolean;
  onRefresh: () => void;
}

export default function ExpenseAnalytics({
  rows,
  loading,
  onRefresh,
}: ExpenseAnalyticsProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [approvalFilter, setApprovalFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");

  // Calculations for Phần 2: Báo cáo tóm tắt
  const totalAmount = rows.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const totalRequests = rows.length;

  // Chi phí đã chi: Rows matching approvalStatus === "Đã duyệt"
  const totalDaChi = rows
    .filter((row) => row.approvalStatus === "Đã duyệt")
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);

  // Chi phí chưa chi: Rows matching approvalStatus !== "Đã duyệt" (e.g. "Chờ duyệt", "Từ chối")
  const totalChuaChi = rows
    .filter((row) => row.approvalStatus !== "Đã duyệt")
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);

  // Category values mapping
  const categoryAggregation = rows.reduce((acc: { [key: string]: number }, curr) => {
    const cat = curr.category || "C13-Chi Khác";
    acc[cat] = (acc[cat] || 0) + (curr.amount || 0);
    return acc;
  }, {});

  const categoriesWithSums = Object.keys(categoryAggregation).map((key) => ({
    name: key.length > 30 ? `${key.substring(0, 30)}...` : key,
    fullName: key,
    value: categoryAggregation[key],
  })).sort((a, b) => b.value - a.value);

  // Maximum value for scaling custom visual bars
  const maxCategoryValue = categoriesWithSums.reduce(
    (max, item) => (item.value > max ? item.value : max),
    0
  );

  // Filter rows
  const filteredRows = rows.filter((row) => {
    const matchesSearch =
      row.requester.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.bankName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (row.accountName || "").toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory =
      categoryFilter === "ALL" || row.category === categoryFilter;

    const matchesApproval =
      approvalFilter === "ALL" ||
      (approvalFilter === "CHO_DUYET" && row.approvalStatus === "Chờ duyệt") ||
      (approvalFilter === "DA_DUYET" && row.approvalStatus === "Đã duyệt") ||
      (approvalFilter === "TU_CHOI" && row.approvalStatus === "Từ chối");

    const matchesPayment =
      paymentFilter === "ALL" ||
      (paymentFilter === "CHUA_CHI" && row.approvalStatus !== "Đã duyệt") ||
      (paymentFilter === "DA_CHI" && row.approvalStatus === "Đã duyệt");

    return matchesSearch && matchesCategory && matchesApproval && matchesPayment;
  });

  return (
    <div className="space-y-6">
      {/* SECTION 2: PHẦN 2 BÁO CÁO TÓM TẮT */}
      <div className="bg-brand-cream rounded-2xl border border-brand-green/10 p-6 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-brand-pink/5 rounded-full blur-2xl -mr-12 -mt-12 pointer-events-none"></div>

        {/* Header Title with Numbered Prefix */}
        <div className="flex items-center justify-between mb-5 border-b border-brand-green/10 pb-4">
          <div className="flex items-center space-x-2.5">
            <span className="flex items-center justify-center w-7 h-7 bg-brand-pink text-white rounded-lg text-xs font-bold">
              02
            </span>
            <div>
              <h3 className="font-bold text-brand-green-dark text-base tracking-tight leading-tight">
                Phần 2: Báo cáo tóm tắt chi phí
              </h3>
              <p className="text-[11px] text-brand-green font-medium tracking-wide mt-0.5">
                Chỉ định dòng tiền phát sinh cập nhật trực tiếp theo thời gian thực
              </p>
            </div>
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="text-xs text-brand-pink hover:text-brand-pink-dark font-bold hover:underline"
          >
            Làm mới
          </button>
        </div>

        {/* 4 Summary Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {/* Card 1: Tổng đề xuất */}
          <div className="bg-white rounded-xl p-3.5 border border-brand-green/10 shadow-xs flex flex-col justify-between h-28 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Tổng đề xuất</span>
              <Receipt className="w-4 h-4 text-brand-pink" />
            </div>
            <div>
              <p className="text-xl font-black text-brand-green-dark leading-tight">{totalRequests}</p>
              <p className="text-[9px] text-slate-400 font-medium leading-none mt-1">Yêu cầu phát sinh</p>
            </div>
          </div>

          {/* Card 2: Tổng chi phí phát sinh */}
          <div className="bg-brand-green rounded-xl p-3.5 text-brand-cream shadow-xs flex flex-col justify-between h-28 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-brand-cream/80">Tổng chi phí</span>
              <TrendingUp className="w-4 h-4 text-brand-pink" />
            </div>
            <div>
              <p className="text-sm sm:text-base font-black leading-tight tracking-tight">
                {totalAmount.toLocaleString("vi-VN")}
              </p>
              <p className="text-[9px] text-brand-cream/60 font-medium leading-none mt-1">VND phát sinh</p>
            </div>
          </div>

          {/* Card 3: Chi phí chưa chi */}
          <div className="bg-white rounded-xl p-3.5 border border-brand-green/10 shadow-xs flex flex-col justify-between h-28 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Chưa chi</span>
              <Hourglass className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-amber-600 truncate leading-tight">
                {totalChuaChi.toLocaleString("vi-VN")}
              </p>
              <p className="text-[9px] text-slate-400 font-medium leading-none mt-1">Đang chờ duyệt</p>
            </div>
          </div>

          {/* Card 4: Chi phí đã chi */}
          <div className="bg-white rounded-xl p-3.5 border border-brand-green/10 shadow-xs flex flex-col justify-between h-28 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Đã chi</span>
              <CheckCircle2 className="w-4 h-4 text-brand-green animate-pulse" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-brand-green truncate leading-tight">
                {totalDaChi.toLocaleString("vi-VN")}
              </p>
              <p className="text-[9px] text-slate-400 font-medium leading-none mt-1">Sếp đã duyệt & chi</p>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: PHẦN 3 CƠ CẤU CHI PHÍ THEO DANH MỤC */}
      <div className="bg-brand-cream rounded-2xl border border-brand-green/10 p-6 shadow-xs relative overflow-hidden">
        <div className="flex items-center space-x-2.5 mb-5 border-b border-brand-green/10 pb-4">
          <span className="flex items-center justify-center w-7 h-7 bg-brand-green text-white rounded-lg text-xs font-bold shrink-0">
            03
          </span>
          <div>
            <h3 className="font-bold text-brand-green-dark text-base tracking-tight leading-tight">
              Phần 3: Cơ cấu chi phí theo danh mục
            </h3>
            <p className="text-[11px] text-brand-green font-medium tracking-wide mt-0.5">
              Phần trăm phân bổ nguồn lực theo 14 khoản mục sản xuất của Hợp tác xã
            </p>
          </div>
        </div>

        {categoriesWithSums.length > 0 ? (
          <div className="space-y-4">
            {categoriesWithSums.map((item, idx) => {
              const pct = maxCategoryValue > 0 ? (item.value / maxCategoryValue) * 100 : 0;
              const formattedItemName = item.fullName.split("-")[1] || item.fullName;

              // Alternating brand colors: greens & pinks to create dynamic brand contrast
              const barColors = [
                "bg-brand-pink",
                "bg-brand-green",
                "bg-brand-pink-dark",
                "bg-slate-700",
              ];
              const activeColor = barColors[idx % barColors.length];

              return (
                <div key={item.fullName} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-brand-green-dark truncate max-w-[280px]" title={item.fullName}>
                      {item.fullName}
                    </span>
                    <span className="font-mono text-brand-pink font-bold whitespace-nowrap">
                      {item.value.toLocaleString("vi-VN")} <span className="text-[10px] text-slate-400">VND</span>
                    </span>
                  </div>
                  <div className="w-full bg-white border border-brand-green/5 rounded-full h-2.5 overflow-hidden">
                    <div
                      className={`${activeColor} h-full rounded-full transition-all duration-700`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 bg-white rounded-xl border border-dashed border-brand-green/15 text-[11px] text-slate-400 font-semibold">
            Không tìm thấy dữ liệu thống kê danh mục chi phí. Hãy kết nối bảng tính để nạp dữ liệu.
          </div>
        )}
      </div>

      {/* SECTION 4: PHẦN 4 DANH SÁCH YÊU CẦU THANH TOÁN */}
      <div className="bg-brand-cream rounded-2xl border border-brand-green/10 p-6 shadow-xs space-y-4 relative overflow-hidden">
        <div className="flex items-center justify-between pb-3 border-b border-brand-green/10">
          <div className="flex items-center space-x-2.5">
            <span className="flex items-center justify-center w-7 h-7 bg-brand-pink text-white rounded-lg text-xs font-bold shrink-0">
              04
            </span>
            <div>
              <h3 className="font-bold text-brand-green-dark text-base tracking-tight leading-tight">
                Phần 4: Danh sách Yêu cầu thanh toán
              </h3>
              <p className="text-[11px] text-brand-green font-medium tracking-wide mt-0.5">
                Nhật ký 100 dòng chi tiêu gần nhất được đồng bộ trực tiếp từ Google Sheets
              </p>
            </div>
          </div>
        </div>

        {/* Quick Search and Filters */}
        <div className="space-y-2">
          {/* Text input search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-green/60 w-3.5 h-3.5" />
            <input
              type="text"
              placeholder="Gõ tên người, ngân hàng, nội dung chi tiết..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-9 bg-white focus:bg-brand-green-light border border-brand-green/10 focus:border-brand-green focus:ring-0 rounded-xl pl-9 pr-3 text-xs outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium"
            />
          </div>

          {/* Three Dropdown Selectors Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* Categories dropdown */}
            <div className="relative">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full h-9 pl-3 pr-8 bg-white hover:bg-slate-50 text-brand-green-dark rounded-xl border border-brand-green/10 outline-none text-[11px] font-bold cursor-pointer appearance-none"
              >
                <option value="ALL">📂 Tất cả mục chi</option>
                {Array.from(new Set(rows.map((r) => r.category))).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.split("-")[1] || cat}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-brand-green pointer-events-none" />
            </div>

            {/* Approval Status Filter */}
            <div className="relative">
              <select
                value={approvalFilter}
                onChange={(e) => setApprovalFilter(e.target.value)}
                className="w-full h-9 pl-3 pr-8 bg-white hover:bg-slate-50 text-brand-green-dark rounded-xl border border-brand-green/10 outline-none text-[11px] font-bold cursor-pointer appearance-none"
              >
                <option value="ALL">⚖️ Duyệt: Tất cả</option>
                <option value="CHO_DUYET">Chờ sếp duyệt</option>
                <option value="DA_DUYET">Đã duyệt</option>
                <option value="TU_CHOI">Từ chối</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-brand-green pointer-events-none" />
            </div>

            {/* Payment Status Filter */}
            <div className="relative">
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="w-full h-9 pl-3 pr-10 bg-white hover:bg-slate-50 text-brand-green-dark rounded-xl border border-brand-green/10 outline-none text-[11px] font-bold cursor-pointer appearance-none"
              >
                <option value="ALL">💰 Chi: Tất cả</option>
                <option value="CHUA_CHI">Chưa chi</option>
                <option value="DA_CHI">Đã chi</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-brand-green pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Transactions Table */}
        {loading ? (
          <div className="py-12 flex items-center justify-center">
            <svg className="animate-spin h-5 w-5 text-brand-green" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          </div>
        ) : filteredRows.length > 0 ? (
          <div className="overflow-x-auto max-h-[340px] border border-brand-green/5 rounded-xl bg-white">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs text-slate-600">
              <thead className="bg-brand-green-light text-brand-green-dark border-b border-brand-green/10 top-0 sticky z-10">
                <tr className="uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">Ngày</th>
                  <th className="py-3 px-3">Người đề xuất</th>
                  <th className="py-3 px-3">Nội dung chi tiết</th>
                  <th className="py-3 px-3">Thụ Hưởng</th>
                  <th className="py-3 px-3">Số tiền</th>
                  <th className="py-3 px-3">Khoản mục</th>
                  <th className="py-3 px-3">Duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {filteredRows.map((row, idx) => {
                  const cleanedCategory = row.category.split("-")[1] || row.category;

                  return (
                    <tr key={idx} className="hover:bg-brand-green-light/30 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-slate-500 whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-3 px-3 font-bold text-brand-green-dark">
                        {row.requester}
                      </td>
                      <td className="py-3 px-3 max-w-[180px] truncate" title={row.details}>
                        {row.details}
                      </td>
                      <td className="py-3 px-3 max-w-[160px] truncate" title={`${row.accountName} (${row.bankName} - ${row.accountNumber})`}>
                        <div className="font-semibold text-slate-800">{row.accountName || "N/A"}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{row.bankName || "N/A"} - {row.accountNumber || "N/A"}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-extrabold text-brand-pink text-sm whitespace-nowrap">
                        {row.amount.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-brand-green-light border border-brand-green/10 text-brand-green max-w-[150px] truncate">
                          {cleanedCategory}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {row.approvalStatus === "Đã duyệt" ? (
                          <span className="text-[10px] font-bold text-brand-green bg-brand-green-light border border-brand-green/20 rounded-full px-2.5 py-0.5">
                            Đã duyệt
                          </span>
                        ) : row.approvalStatus === "Từ chối" ? (
                          <span className="text-[10px] font-bold text-brand-pink bg-brand-pink-light border border-brand-pink/20 rounded-full px-2.5 py-0.5">
                            Từ chối
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-100 rounded-full px-2.5 py-0.5 select-none">
                            Chờ sếp duyệt
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 bg-white border border-dashed border-brand-green/10 rounded-xl text-slate-400 text-xs font-semibold">
            Không tìm thấy dòng yêu cầu nào thỏa mãn tìm kiếm của bạn.
          </div>
        )}
      </div>
    </div>
  );
}
