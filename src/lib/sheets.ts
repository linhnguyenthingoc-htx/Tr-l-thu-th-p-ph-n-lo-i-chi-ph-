/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ExpenseRow, GoogleSheetInfo } from "../types";

// Helper to get the top sheet title dynamically to prevent sheet reference mismatches
export const getFirstSheetTitle = async (
  accessToken: string,
  spreadsheetId: string
): Promise<string> => {
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) throw new Error("Could not retrieve spreadsheet properties");
    const data = await res.json();
    return data.sheets?.[0]?.properties?.title || "Sheet1";
  } catch (error) {
    console.warn("Using default sheet title 'Sheet1' due to:", error);
    return "Sheet1";
  }
};

// Fetch list of spreadsheets from Google Drive
export const fetchSpreadsheets = async (
  accessToken: string
): Promise<GoogleSheetInfo[]> => {
  const query = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink)&pageSize=25`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Lỗi tải danh sách file từ Drive (${res.status})`);
  }

  const data = await res.json();
  return (data.files || []).map((file: any) => ({
    id: file.id,
    name: file.name,
    webViewLink: file.webViewLink,
  }));
};

// Create a new boilerplate spreadsheet with standardized headers
export const createTemplateSpreadsheet = async (
  accessToken: string,
  title: string = "Trợ lý Phê duyệt & Quản lý Chi phí"
): Promise<GoogleSheetInfo> => {
  const createUrl = "https://sheets.googleapis.com/v4/spreadsheets";

  const res = await fetch(createUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: "Danh sách Chi phí",
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Không thể khởi tạo file Google Sheets mới (${res.status})`);
  }

  const sheetData = await res.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const webViewLink = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Write exact standard Vietnam headers:
  // "Ngày", "Người đề xuất", "Khoản mục", "Nội dung chi tiết", "Số tiền", "Ngân Hàng", "Số Tài Khoản", "Tên người hưởng thụ", "Tình trạng chứng từ", "Trạng thái duyệt", "Ghi chú"
  const headers = [
    "Ngày",
    "Người đề xuất",
    "Khoản mục",
    "Nội dung chi tiết",
    "Số tiền",
    "Ngân Hàng",
    "Số Tài Khoản",
    "Tên người hưởng thụ",
    "Tình trạng chứng từ",
    "Trạng thái duyệt",
    "Ghi chú",
  ];

  const headerRange = "'Danh sách Chi phí'!A1:K1";
  const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(headerRange)}?valueInputOption=RAW`;

  const writeRes = await fetch(writeUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      values: [headers],
    }),
  });

  if (!writeRes.ok) {
    console.error("Failed to write headers to new Google Sheet");
  }

  return {
    id: spreadsheetId,
    name: title,
    webViewLink,
  };
};

// Append a cost row directly into the Google Sheet
export const appendExpenseRow = async (
  accessToken: string,
  spreadsheetId: string,
  row: ExpenseRow
): Promise<void> => {
  const sheetTitle = await getFirstSheetTitle(accessToken, spreadsheetId);
  const range = `'${sheetTitle}'!A:K`;
  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

  // Number format: format amount to custom Vietnamese dotted string (e.g. 185.000)
  const formattedAmount = row.amount.toLocaleString("vi-VN");

  const res = await fetch(appendUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      values: [
        [
          row.date,
          row.requester,
          row.category,
          row.details,
          formattedAmount,
          row.bankName,
          row.accountNumber,
          row.accountName,
          row.receiptStatus,
          row.approvalStatus,
          row.notes,
        ],
      ],
    }),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Lỗi cập nhật dữ liệu vào Google Sheets (${res.status}): ${errorBody}`);
  }
};

// Fetch recent rows of costs for simple stats
export const fetchRecentRows = async (
  accessToken: string,
  spreadsheetId: string
): Promise<ExpenseRow[]> => {
  try {
    const sheetTitle = await getFirstSheetTitle(accessToken, spreadsheetId);
    const range = `'${sheetTitle}'!A2:K100`; // Fetch up to 100 recent rows
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) return [];

    const data = await res.json();
    const values = data.values || [];

    return values.map((val: any[]) => {
      // Parse amount string like "185.000" back to standard clean number
      let rawAmount = 0;
      if (val[4]) {
        rawAmount = parseFloat(val[4].toString().replace(/\./g, "").replace(/,/g, ""));
      }

      return {
        date: val[0] || "",
        requester: val[1] || "",
        category: val[2] || "C13-Chi Khác",
        details: val[3] || "",
        amount: isNaN(rawAmount) ? 0 : rawAmount,
        bankName: val[5] || "",
        accountNumber: val[6] || "",
        accountName: val[7] || "",
        receiptStatus: val[8] || "",
        approvalStatus: val[9] || "Chờ duyệt",
        notes: val[10] || "",
      };
    });
  } catch (err) {
    console.error("Error fetching recent rows:", err);
    return [];
  }
};
export const getSpreadsheetMetadata = async (
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string }> => {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error("Không thể truy cập dữ liệu trang tính.");
  }
  const data = await res.json();
  return { title: data.properties.title };
};
