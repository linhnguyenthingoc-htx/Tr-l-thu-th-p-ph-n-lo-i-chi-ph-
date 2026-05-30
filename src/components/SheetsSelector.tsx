/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  Plus,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  FolderOpen,
  Info
} from "lucide-react";
import { fetchSpreadsheets, createTemplateSpreadsheet, getSpreadsheetMetadata } from "../lib/sheets";
import { GoogleSheetInfo } from "../types";

interface SheetsSelectorProps {
  token: string;
  activeSheetId: string | null;
  onSelectSheet: (sheet: GoogleSheetInfo | null) => void;
}

export default function SheetsSelector({
  token,
  activeSheetId,
  onSelectSheet,
}: SheetsSelectorProps) {
  const [sheets, setSheets] = useState<GoogleSheetInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customId, setCustomId] = useState("");
  const [activeSheetName, setActiveSheetName] = useState<string | null>(null);

  // Load spreadsheets from Drive
  const loadSheets = async () => {
    setLoading(true);
    setError(null);
    try {
      const driveSheets = await fetchSpreadsheets(token);
      setSheets(driveSheets);

      // If there's an active sheet but we don't have its name, fetch it
      if (activeSheetId) {
        const found = driveSheets.find((s) => s.id === activeSheetId);
        if (found) {
          setActiveSheetName(found.name);
        } else {
          // Fetch from API directly
          const meta = await getSpreadsheetMetadata(token, activeSheetId);
          setActiveSheetName(meta.title);
        }
      }
    } catch (err: any) {
      console.error(err);
      setError("Không thể tải danh sách tài liệu từ Google Drive. Bạn hãy nhập ID thủ công.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadSheets();
    }
  }, [token, activeSheetId]);

  // Handle template creation
  const handleCreateTemplate = async () => {
    setCreating(true);
    setError(null);
    try {
      const newSheet = await createTemplateSpreadsheet(
        token,
        "Trợ lý Phê duyệt & Quản lý Chi phí"
      );
      setSheets((prev) => [newSheet, ...prev]);
      onSelectSheet(newSheet);
      setActiveSheetName(newSheet.name);
    } catch (err: any) {
      console.error(err);
      setError("Khởi tạo bảng tính mẫu thất bại. Thử lại hoặc nhập ID bảng tính.");
    } finally {
      setCreating(false);
    }
  };

  // Setup custom sheet ID manually
  const handleSelectCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customId.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const cleanedId = customId.trim();
      const meta = await getSpreadsheetMetadata(token, cleanedId);
      const sheetInfo: GoogleSheetInfo = {
        id: cleanedId,
        name: meta.title,
        webViewLink: `https://docs.google.com/spreadsheets/d/${cleanedId}/edit`,
      };
      onSelectSheet(sheetInfo);
      setActiveSheetName(meta.title);
      setCustomId("");
    } catch (err: any) {
      console.error(err);
      setError("ID trang tính không khả dụng hoặc không có quyền truy cập. Hãy dùng file khác có sẵn hoặc tạo mới.");
    } finally {
      setLoading(false);
    }
  };

  const currentSheetUrl = activeSheetId
    ? `https://docs.google.com/spreadsheets/d/${activeSheetId}/edit`
    : null;

  return (
    <div className="bg-brand-cream rounded-2xl border border-brand-green/10 p-5 shadow-xs relative overflow-hidden">
      <div className="flex items-center justify-between mb-4 pb-2.5 border-b border-brand-green/10">
        <div className="flex items-center space-x-2">
          <FileSpreadsheet className="w-5 h-5 text-brand-green" />
          <h3 className="font-bold text-brand-green-dark text-sm">Kết nối Google Sheets mẫu</h3>
        </div>
        <button
          onClick={loadSheets}
          disabled={loading}
          className="p-1.5 hover:bg-brand-green-light rounded-lg text-brand-green transition-colors cursor-pointer"
          title="Tải lại danh sách"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {activeSheetId ? (
        <div className="mb-4 p-3.5 bg-brand-green-light border border-brand-green/20 rounded-xl">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-brand-green">
                Đã đồng bộ kết nối bảng tính:
              </span>
              <p className="font-bold text-brand-green-dark text-xs break-all">
                {activeSheetName || "Bảng tính chi phí"}
              </p>
              <p className="text-[10px] text-slate-400 break-all font-mono">
                ID: {activeSheetId.substring(0, 15)}...
              </p>
            </div>
            {currentSheetUrl && (
              <a
                href={currentSheetUrl}
                target="_blank"
                rel="noreferrer"
                className="p-2 bg-white hover:bg-brand-pink-light text-brand-pink rounded-xl border border-brand-pink/20 transition-all flex items-center justify-center shadow-xs"
                title="Mở tài liệu Google Sheets"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          <div className="mt-2 text-right">
            <button
              onClick={() => onSelectSheet(null)}
              className="text-[10px] text-brand-pink hover:text-brand-pink-dark font-extrabold hover:underline"
            >
              Đổi bảng tính khác
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-4 p-3.5 bg-brand-pink-light/60 border border-brand-pink/10 rounded-xl flex items-start space-x-2">
          <Info className="w-4.5 h-4.5 text-brand-pink shrink-0 mt-0.5" />
          <div className="text-[11px] text-brand-pink-dark leading-relaxed font-bold">
            HTX chưa cấu hình Google Sheets. Hãy nhấn nút khởi tạo file mẫu bên dưới ngay.
          </div>
        </div>
      )}

      {/* Choose Spreadsheet Selection */}
      {!activeSheetId && (
        <div className="space-y-3.5">
          <button
            onClick={handleCreateTemplate}
            disabled={creating}
            className="w-full h-10 bg-brand-green hover:bg-brand-green-dark text-white font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer text-xs"
          >
            {creating ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Đang tự tạo bảng tính mẫu...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-white" />
                <span>Nhấp tạo nhanh file Google Sheet mẫu</span>
              </>
            )}
          </button>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-brand-green/10"></div>
            <span className="flex-shrink mx-3 text-[10px] font-bold uppercase text-brand-green">HOẶC CHỌN TỆP CÓ SẴN</span>
            <div className="flex-grow border-t border-brand-green/10"></div>
          </div>

          {/* List existing sheets */}
          <div className="space-y-1.5">
            {loading ? (
              <div className="h-16 border border-dashed border-brand-green/20 bg-white rounded-xl flex items-center justify-center">
                <svg className="animate-spin h-4.5 w-4.5 text-brand-green" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
            ) : sheets.length > 0 ? (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-brand-green/10 rounded-xl p-1.5 bg-white">
                {sheets.map((sheet) => (
                  <button
                    key={sheet.id}
                    onClick={() => onSelectSheet(sheet)}
                    className="w-full text-left p-2 hover:bg-brand-green-light rounded-lg border border-transparent hover:border-brand-green/10 transition-all text-xs text-slate-700 flex items-center space-x-2 group cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-brand-green shrink-0" />
                    <span className="truncate flex-1 font-semibold group-hover:text-brand-green-dark">
                      {sheet.name}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 text-center py-4 border border-dashed border-brand-green/10 rounded-xl bg-white/50">
                Drive của bạn chưa có bảng tính nào có sẵn.
              </p>
            )}
          </div>

          <form onSubmit={handleSelectCustom} className="space-y-1.5 pt-1 border-t border-brand-green/10">
            <label className="text-[10px] font-bold text-brand-green-dark block">
              Dán trực tiếp Google Sheet ID khác
            </label>
            <div className="flex space-x-1.5">
              <input
                type="text"
                placeholder="Dán ID..."
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                className="flex-1 min-w-0 bg-white border border-brand-green/15 focus:border-brand-green rounded-xl px-2.5 text-xs outline-none font-semibold text-slate-800"
              />
              <button
                type="submit"
                disabled={loading || !customId.trim()}
                className="h-8 px-3 bg-brand-pink text-white font-bold rounded-xl text-[11px] hover:bg-brand-pink-dark transition-all flex items-center space-x-1 shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <span>Thêm</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {error && (
        <div className="mt-3 p-2.5 bg-brand-pink-light border border-brand-pink/20 text-[10px] font-bold text-brand-pink-dark rounded-xl">
          {error}
        </div>
      )}
    </div>
  );
}
