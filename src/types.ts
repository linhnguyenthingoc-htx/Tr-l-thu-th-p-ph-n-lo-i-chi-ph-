/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ExpenseRow {
  date: string;
  requester: string;
  category: string;
  details: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  receiptStatus: string;
  approvalStatus: "Chờ duyệt" | "Đã duyệt" | "Từ chối";
  notes: string;
}

export interface GoogleSheetInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface ExtractionResult {
  requester: string;
  date: string;
  details: string;
  amount: number;
  category: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  supplier: string;
  receiptStatus: string;
  notes: string;
}
