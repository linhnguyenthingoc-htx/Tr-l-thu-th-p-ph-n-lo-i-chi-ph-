/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { initAuth, googleSignIn, logout } from "./lib/auth";
import { appendExpenseRow, fetchRecentRows } from "./lib/sheets";
import { ExpenseRow, GoogleSheetInfo } from "./types";
import SheetsSelector from "./components/SheetsSelector";
import ExpenseForm from "./components/ExpenseForm";
import ExpenseAnalytics from "./components/ExpenseAnalytics";
import {
  LogOut,
  Sparkles,
  Layers,
  FileSpreadsheet,
  AlertCircle,
  FileText,
  ShieldCheck,
  Check
} from "lucide-react";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Public connection stats
  const [publicMode, setPublicMode] = useState(false);
  const [publicConfig, setPublicConfig] = useState<{
    isConnected: boolean;
    expired: boolean;
    spreadsheetId: string | null;
    spreadsheetName: string | null;
  } | null>(null);

  // Active configurations
  const [activeSheet, setActiveSheet] = useState<GoogleSheetInfo | null>(null);
  const [recentRows, setRecentRows] = useState<ExpenseRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  // Fetch public config from server
  const fetchPublicConfig = async () => {
    try {
      const res = await fetch("/api/public/config");
      const data = await res.json();
      setPublicConfig(data);
      if (data.isConnected && !data.expired) {
        setPublicMode(true);
        setActiveSheet({
          id: data.spreadsheetId,
          name: data.spreadsheetName || "Bảng tính công cộng"
        });
      } else {
        setPublicMode(false);
      }
    } catch (e) {
      console.error("Failed to load public config:", e);
    }
  };

  useEffect(() => {
    fetchPublicConfig();
  }, []);

  // Save config to server
  const savePublicConfigOnServer = async (accessToken: string, sheetId: string, sheetName: string) => {
    try {
      const res = await fetch("/api/public/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken,
          spreadsheetId: sheetId,
          spreadsheetName: sheetName,
        }),
      });
      if (res.ok) {
        await fetchPublicConfig();
      }
    } catch (e) {
      console.error("Failed to sync proxy configuration:", e);
    }
  };

  // Initialize Auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      async (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setNeedsAuth(false);
        // Sync token with the server config if we are in admin mode or setting up
        if (activeSheet) {
          await savePublicConfigOnServer(accessToken, activeSheet.id, activeSheet.name);
        } else if (publicConfig?.spreadsheetId) {
          await savePublicConfigOnServer(accessToken, publicConfig.spreadsheetId, publicConfig.spreadsheetName || "");
        }
      },
      () => {
        setUser(null);
        setToken(null);
        // No login gate for public users!
        setNeedsAuth(false);
      }
    );

    return () => unsubscribe();
  }, [activeSheet, publicConfig?.spreadsheetId]);

  // Set up local storage spreadsheet cache as fallback
  useEffect(() => {
    const cached = localStorage.getItem("expense_active_sheet");
    if (cached && !publicMode) {
      try {
        setActiveSheet(JSON.parse(cached));
      } catch (e) {
        console.error("Failed to parse cached spreadsheet", e);
      }
    }
  }, [publicMode]);

  // Fetch recent rows whenever active sheet, token, or mode is refreshed
  const refreshRecentRows = async () => {
    setLoadingRows(true);
    setAppError(null);
    try {
      if (publicMode || (!token && activeSheet)) {
        const res = await fetch("/api/public/sheets/recent");
        if (res.status === 401) {
          setPublicMode(false);
          setAppError("Kết nối Google Sheets đã hết hạn. Admin vui lòng kết nối lại tài khoản.");
          return;
        }
        const data = await res.json();
        if (data.success) {
          setRecentRows(data.rows);
        } else {
          setAppError(data.error || "Không thể tải dữ liệu.");
        }
      } else if (token && activeSheet) {
        const rows = await fetchRecentRows(token, activeSheet.id);
        setRecentRows(rows);
      }
    } catch (err: any) {
      console.error(err);
      setAppError("Không thể nạp lịch sử đề xuất từ Google Sheets.");
    } finally {
      setLoadingRows(false);
    }
  };

  useEffect(() => {
    if (publicMode || (token && activeSheet)) {
      refreshRecentRows();
    } else {
      setRecentRows([]);
    }
  }, [token, activeSheet, publicMode]);

  const handleSelectSheet = async (sheet: GoogleSheetInfo | null) => {
    setActiveSheet(sheet);
    if (sheet) {
      localStorage.setItem("expense_active_sheet", JSON.stringify(sheet));
      if (token) {
        await savePublicConfigOnServer(token, sheet.id, sheet.name);
      }
    } else {
      localStorage.removeItem("expense_active_sheet");
      await fetch("/api/public/config/reset", { method: "POST" });
      await fetchPublicConfig();
    }
  };

  // Google Login click handler
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAppError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        // Sync immediately upon login
        if (activeSheet) {
          await savePublicConfigOnServer(result.accessToken, activeSheet.id, activeSheet.name);
        } else if (publicConfig?.spreadsheetId) {
          await savePublicConfigOnServer(result.accessToken, publicConfig.spreadsheetId, publicConfig.spreadsheetName || "");
        }
      }
    } catch (err: any) {
      console.error("Google Popup login blocked or failed:", err);
      const isPopupError = 
        err?.code === "auth/popup-closed-by-user" || 
        err?.code === "auth/cancelled-popup-request" || 
        err?.code === "auth/popup-blocked" || 
        err?.message?.includes("popup-closed-by-user") ||
        err?.message?.includes("popup");
        
      if (isPopupError) {
        setAppError("POPUP_BLOCKED_OR_CLOSED");
      } else {
        setAppError(err?.message || "Đăng nhập thất bại. Vui lòng kiểm tra cho phép pop-up và cấu hình.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Logout handler
  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setToken(null);
      setNeedsAuth(false); // keep view public!
    } catch (err: any) {
      console.error("Logout error", err);
    }
  };

  // Sync rows
  const handleSyncRow = async (row: ExpenseRow) => {
    try {
      if (publicMode || !token) {
        const res = await fetch("/api/public/sheets/append", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ row }),
        });
        if (res.status === 401) {
          setPublicMode(false);
          setAppError("Kết nối Google Sheets đã hết hạn. Vui lòng báo Admin kích hoạt lại.");
          throw new Error("Kết nối hiển thị Google Sheets đã hết hạn.");
        }
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || "Không thể lưu dòng.");
        }
      } else {
        if (!activeSheet) {
          throw new Error("Vui lòng cấu hình Google Sheet trước.");
        }
        await appendExpenseRow(token, activeSheet.id, row);
      }
      setTimeout(() => {
        refreshRecentRows();
      }, 500);
    } catch (err: any) {
      console.error("Append row error in App:", err);
      throw err;
    }
  };

  // Dashboard Page / Empty State Layout
  if (!activeSheet && !token) {
    return (
      <div className="min-h-screen bg-brand-bg flex flex-col justify-center items-center p-4 font-sans antialiased text-slate-800 relative overflow-hidden">
        {/* Abstract Grapefruit Graphic Backdrops */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-brand-green/5 rounded-full blur-3xl -ml-20 -mt-20 pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-brand-pink/5 rounded-full blur-3xl -mr-20 -mb-20 pointer-events-none"></div>

        <div className="max-w-md w-full bg-brand-cream rounded-3xl border border-brand-green/10 p-8 shadow-md space-y-6 text-center animate-scale-in relative">
          <div className="space-y-3.5">
            {/* Styled Brand Logo Header */}
            <div className="flex flex-col items-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-brand-green-light border border-brand-green/20 flex items-center justify-center relative shadow-xs">
                {/* Visual Grapefruit representer */}
                <div className="w-10 h-10 rounded-full bg-brand-green flex items-center justify-center text-brand-pink font-extrabold text-sm relative">
                  B
                  <div className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-brand-pink border-2 border-brand-cream flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-white stroke-[3px]" />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <h2 className="text-[10px] uppercase tracking-widest font-black text-brand-green">
                  Hợp Tác Xã Bưởi Da Xanh Bến Tre
                </h2>
                <h1 className="text-xl font-black tracking-tight text-brand-green-dark">
                  CÔ GÁI BƯỞI HỒNG
                </h1>
                <p className="text-[11px] text-brand-pink font-extrabold tracking-wide italic">
                  "Ngọt ngào hơn mật ong"
                </p>
              </div>
            </div>

            <div className="border-t border-brand-green/10 pt-4">
              <h3 className="text-sm font-bold text-brand-green-dark">
                Trợ lý Số hóa & Phê duyệt Chi phí
              </h3>
              <p className="text-[11px] text-slate-400 font-medium leading-relaxed mt-1">
                Bốc tách OCR thông tin hóa đơn mua bưởi, quản lý đề xuất chi phí, tạm ứng sản xuất và cập nhật trực tiếp lên file Google Sheets của Hợp tác xã công cộng.
              </p>
            </div>
          </div>

          <div className="border border-brand-green/10 p-4 rounded-2xl bg-white/60 space-y-2 text-left">
            <h4 className="text-xs font-bold text-brand-green-dark flex items-center space-x-1">
              <ShieldCheck className="w-4 h-4 text-brand-green" />
              <span>Cấu hình ban đầu bắt buộc:</span>
            </h4>
            <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
              Để ứng dụng có thể ghi dữ liệu tự động, Ban điều hành (Quản trị viên) cần bấm Kết nối tài khoản Google lần đầu dưới đây để liên kết/tạo file Google Sheets lưu trữ chi phí.
            </p>
          </div>

          <div className="pt-2">
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="w-full flex items-center justify-center space-x-3 h-12 bg-white hover:bg-slate-50 text-slate-700 font-bold rounded-xl border border-brand-green/10 transition-all shadow-xs disabled:opacity-50 select-none cursor-pointer hover:border-brand-green"
            >
              <svg className="w-5 h-5 shrink-0" version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
              </svg>
              <span className="text-xs font-sans tracking-tight font-extrabold text-brand-green-dark">
                {isLoggingIn ? "Đang kết nối Google..." : "Kết nối Google Sheets HTX"}
              </span>
            </button>
          </div>

          {appError && (
            <div className="text-left">
              {appError === "POPUP_BLOCKED_OR_CLOSED" ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 space-y-2.5 shadow-2xs">
                  <div className="flex items-start space-x-2 font-bold text-amber-950">
                    <span className="text-sm shrink-0">⚠️</span>
                    <span>Cửa Sổ Đăng Nhập Bị Chặn Hoặc Bị Đóng</span>
                  </div>
                  <p className="text-[11px] leading-relaxed font-medium">
                    Do cơ chế bảo mật nghiêm ngặt của trình duyệt trong môi trường xem trước (iframe/sandbox), Google Pop-up có thể bị chặn hoặc không thể kết nối cookie. Bạn hãy thử làm theo các bước sau để đăng nhập thành công:
                  </p>
                  <ul className="text-[11px] leading-relaxed space-y-1.5 font-semibold text-amber-900 list-decimal pl-4">
                    <li>
                      <span className="text-amber-950">Mở ứng dụng trong tab mới (KHUYÊN DÙNG)</span>: Hãy nhấn nút <span className="underline decoration-wavy decoration-amber-500">Mở trong tab mới</span> (ở góc trên cùng bên phải giao diện AI Studio). Chạy tab độc lập sẽ loại bỏ tất cả giới hạn bảo mật của iframe.
                    </li>
                    <li>
                      <span className="text-amber-950">Bỏ chặn Cửa sổ bật lên</span>: Quan sát góc phải thanh địa chỉ trình duyệt xem có biểu tượng <span className="bg-amber-100 px-1 rounded">Chặn Pop-up</span> không, nhấp vào đó và chọn <strong className="text-amber-950">"Luôn cho phép"</strong>.
                    </li>
                    <li>
                      <span className="text-amber-950">Đồng ý Cookie bên thứ 3</span>: Bảo đảm không bật chế độ ẩn danh quá nghiêm ngặt ngăn chặn cookie của Google Authentication.
                    </li>
                  </ul>
                  <div className="pt-1">
                    <button 
                      onClick={handleLogin}
                      disabled={isLoggingIn}
                      className="w-full text-center py-1.5 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-extrabold text-[10px] rounded-lg transition-colors cursor-pointer"
                    >
                      {isLoggingIn ? "Đang thử lại..." : "Thử mở lại liên kết đăng nhập 🔑"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-red-55/10 border border-brand-pink/20 rounded-xl text-[11px] text-red-800 font-medium leading-relaxed">
                  {appError}
                </div>
              )}
            </div>
          )}

          <div className="text-[10px] text-slate-400 font-sans leading-relaxed">
            HTX ứng dụng công nghệ số bách chiến bách thắng. Giao thức an toàn, tin cậy.
          </div>
        </div>
      </div>
    );
  }

  // Dashboard Page Layout
  return (
    <div className="min-h-screen bg-brand-bg flex flex-col font-sans text-slate-800">
      {/* EXPIRED OR MISSING WARNING BANNER FOR PUBLIC USERS */}
      {publicConfig?.expired && (
        <div className="bg-amber-500 text-white px-6 py-2 flex items-center justify-between shadow-sm text-xs font-bold leading-relaxed relative z-50 animate-fade-in">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 animate-pulse text-white" />
            <span>Kết nối Google Sheets của Hợp tác xã đã hết hạn (Access Token hết hiệu lực 1 giờ). Bạn có thể bấm Kết nối lại để tiếp tục đồng bộ tự động.</span>
          </div>
          <button
            onClick={handleLogin}
            disabled={isLoggingIn}
            className="px-3 py-1 bg-white hover:bg-amber-50 text-amber-700 rounded-lg text-[11px] font-extrabold border border-transparent transition-all shrink-0 ml-4 shadow-xs"
          >
            {isLoggingIn ? "Đang kết nối..." : "Kích hoạt lại ngay 🔑"}
          </button>
        </div>
      )}

      {/* HEADER SECTION */}
      <header className="sticky top-0 z-40 bg-brand-cream border-b border-brand-green/10 px-4 sm:px-6 h-16 flex items-center justify-between shadow-xs">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-full bg-brand-green flex items-center justify-center font-bold text-xs text-brand-cream shadow-xs">
            B
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-black text-brand-pink tracking-tight uppercase">Cô Gái Bưởi Hồng</span>
              <span className="px-1.5 py-0.5 bg-brand-green text-brand-cream rounded text-[8px] font-bold">HTX</span>
              {publicMode && (
                <span className="px-1.5 py-0.5 bg-brand-green-light border border-brand-green/20 text-brand-green-dark rounded text-[8px] font-extrabold">
                  Công cộng 🟢
                </span>
              )}
            </div>
            <h1 className="text-xs font-bold text-brand-green-dark uppercase tracking-tight leading-tight">
              Trợ lý Thu thập & Tổ chức Chi phí Da Xanh
            </h1>
          </div>
        </div>

        {/* Profile info & Switch Setup */}
        <div className="flex items-center space-x-3">
          {user ? (
            <div className="flex items-center space-x-2 sm:space-x-3">
              <div className="hidden sm:flex flex-col text-right justify-center">
                <p className="text-xs font-bold text-brand-green-dark leading-none">{user.displayName || "Quản trị viên"}</p>
                <p className="text-[9px] text-slate-400 font-mono mt-0.5">{user.email}</p>
              </div>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Avatar"
                  className="w-8 h-8 rounded-full border border-brand-green/20"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-brand-green/10 border border-brand-green/20 flex items-center justify-center text-[10px] font-bold text-brand-green-dark">
                  AD
                </div>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-bold text-brand-pink hover:text-brand-pink-dark hover:bg-brand-pink-light rounded-lg border border-transparent transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Thoát</span>
              </button>
            </div>
          ) : (
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-brand-green-dark hover:bg-brand-green-light border border-brand-green/15 rounded-xl transition-all cursor-pointer shadow-2xs"
            >
              🔑
              <span>{isLoggingIn ? "Đang nạp..." : "Quản trị kết nối"}</span>
            </button>
          )}
        </div>
      </header>

      {/* DASHBOARD CONTENT BODY */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: CONTROL & INPUT */}
        <section className="lg:col-span-5 space-y-6">
          {/* Only show sheets list selector to authenticated administrators */}
          {token && (
            <div className="animate-fade-in pr-0 relative">
              <SheetsSelector
                token={token}
                activeSheetId={activeSheet?.id || null}
                onSelectSheet={handleSelectSheet}
              />
            </div>
          )}

          {/* Connected sheet overview metadata card for public view */}
          {activeSheet && (
            <div className="bg-brand-cream/70 border border-brand-green/10 p-4 rounded-2xl flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="p-2 bg-brand-green/10 text-brand-green rounded-xl">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[9px] font-bold text-brand-pink uppercase tracking-wide">Bảng tính liên kết</span>
                  <p className="text-xs font-bold text-brand-green-dark truncate">{activeSheet.name}</p>
                </div>
              </div>
              {/* Optional external link */}
              {activeSheet.id && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${activeSheet.id}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 text-[10px] font-bold text-brand-pink hover:underline shrink-0"
                >
                  Mở tệp ↗
                </a>
              )}
            </div>
          )}

          <ExpenseForm
            onSync={handleSyncRow}
            isSheetConnected={!!activeSheet?.id}
          />
        </section>

        {/* RIGHT COLUMN: RECENT ROWS & ANALYTICS */}
        <section className="lg:col-span-7">
          {activeSheet ? (
            <div className="space-y-6">
              <ExpenseAnalytics
                rows={recentRows}
                loading={loadingRows}
                onRefresh={refreshRecentRows}
              />
            </div>
          ) : (
            <div className="bg-brand-cream rounded-3xl border border-brand-green/10 p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-4 h-[440px] relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-brand-pink/5 rounded-full blur-2xl pointer-events-none"></div>
              
              <div className="p-4 bg-brand-green-light border border-brand-green/20 rounded-2xl animate-pulse">
                <FileSpreadsheet className="w-8 h-8 text-brand-green" />
              </div>
              <div className="space-y-2 max-w-sm">
                <h3 className="font-bold text-brand-green-dark text-sm">Chưa kết nối cấu hình bảng tính</h3>
                <p className="text-xs text-brand-green leading-relaxed font-sans font-medium">
                  Chào mừng đến với hệ thống quản lý chi tiêu <span className="text-brand-pink font-bold">Cô Gái Bưởi Hồng</span>. Trước mắt hãy tạo hoặc chọn một tệp Google Sheets ở cột bên trái để nạp cơ cấu biểu đồ và nhật ký hành trình thanh toán!
                </p>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
