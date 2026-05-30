import express from "express";
import path from "path";
import dotenv from "dotenv";
import fs from "fs";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

// Configure body-parser with higher limits for base64 image uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Initialize public sheet configuration store
const CONFIG_FILE = path.join(process.cwd(), "public-config.json");
interface PublicConfig {
  accessToken: string | null;
  spreadsheetId: string | null;
  spreadsheetName: string | null;
}

let publicConfig: PublicConfig = {
  accessToken: null,
  spreadsheetId: null,
  spreadsheetName: null,
};

// Seed config from file if present
try {
  if (fs.existsSync(CONFIG_FILE)) {
    publicConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
    console.log("Loaded persistent public sheet configuration:", {
      spreadsheetId: publicConfig.spreadsheetId,
      spreadsheetName: publicConfig.spreadsheetName,
      hasToken: !!publicConfig.accessToken
    });
  }
} catch (e) {
  console.error("Failed to read persistent public-config.json:", e);
}

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Categories definition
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

// POST /api/extract
app.post("/api/extract", async (req, res) => {
  try {
    const { text, image, imageType } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
    }

    if (!text && !image) {
      return res.status(400).json({ error: "Vui lòng cung cấp văn bản hoặc hình ảnh chứng từ." });
    }

    console.log("Processing cost extraction request...");

    const parts: any[] = [];

    if (text) {
      parts.push({ text: `Văn bản/Khách hàng gửi: \n${text}` });
    }

    if (image) {
      parts.push({
        inlineData: {
          mimeType: imageType || "image/jpeg",
          data: image,
        },
      });
    }

    parts.push({
      text: `Nhiệm vụ: Trích xuất thông tin đề nghị phê duyệt chi và chứng từ thanh toán.
Hãy trả về một đối tượng JSON chuẩn hóa chứa các trường thông tin theo đúng yêu cầu dưới đây.

LƯU Ý CỰC KỲ QUAN TRỌNG VỀ SỐ TIỀN TRONG CHỨNG TỪ VIỆT NAM:
- Dấu chấm '.' là dấu phân tách hàng nghìn (ví dụ: '40.000' nghĩa là bốn mươi nghìn tức là 40000; '1.500.000' nghĩa là một triệu năm trăm nghìn tức là 1500000). Tuyệt đối KHÔNG được bỏ các số 0 phía sau hay biến đổi '40.000' thành 40 hay '1.500.000' thành 1.5, vì điều này sẽ gây thiệt hại khôn lường!
- Số tiền trả về trong trường 'amount' phải là số nguyên đầy đủ không chứa dấu chấm hay dấu phẩy phân tách, ví dụ: 40000 hoặc 1500000.

Danh sách các trường cần trích xuất:
1. 'requester': Tên người đề xuất (Tên chủ quản hoặc nhân viên gửi yêu cầu chi, nếu không thấy hãy chọn tên của người thụ hưởng hoặc để trống).
2. 'date': Ngày phát sinh (Độ dài tối đa 10 kí tự, định dạng DD/MM/YYYY, ví dụ: 30/05/2026. Nếu không tìm thấy, hãy lấy ngày hiện tại: 30/05/2026).
3. 'details': Nội dung chi tiết (Mô tả chi tiết và làm rõ lý do chi, mua sắm sản phẩm/dịch vụ gì dựa trên nội dung đề nghị).
4. 'amount': Số tiền đề nghị chi dưới dạng SỐ NGUYÊN ĐẦY ĐỦ (Ví dụ: 40000 hoặc 1500000, không có dấu chấm phân tách).
5. 'category': Phân loại một trong các khoản mục (Category) cố định sau:
${CATEGORIES.map(c => `   - "${c}"`).join("\n")}
Hãy phân tích nội dung chi tiết đề xuất chi và chọn đúng 1 danh mục phù hợp nhất trong các danh mục trên.
6. 'bankName': Tên ngân hàng nhận tiền (Ví dụ: Techcombank, Vietcombank...).
7. 'accountNumber': Số tài khoản nhận tiền (Chuỗi kí tự số).
8. 'accountName': Tên người thụ hưởng nhận tiền (Cách viết viết hoa không dấu hoặc có dấu tùy chứng từ, ví dụ: NGUYEN VAN A).
9. 'supplier': Đơn vị cung cấp dịch vụ hoặc nơi bán hàng.
10. 'receiptStatus': Tình trạng chứng từ. Hãy so sánh số tiền nhân viên viết đề nghị (hoặc nói trong văn bản) với số tiền trên ảnh hóa đơn đính kèm. Đánh giá nhanh và trả về 1 trong 3 trạng thái: "Khớp chứng từ", "Thiếu chứng từ" (nếu không có hình ảnh hóa đơn), "Lệch số tiền [chi tiết lệch]" (nếu số tiền trên ảnh hóa đơn khác số tiền ghi đề xuất chi).
11. 'notes': Ghi chú khác (Bất kỳ điểm nghi vấn hay lưu ý đặc biệt nào về chứng từ cần nhắc sếp).`
    });

    // Invoke Gemini Content Generation API with schema constraint
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            requester: { type: Type.STRING, description: "Tên nhân viên gửi yêu cầu" },
            date: { type: Type.STRING, description: "Ngày phát sinh DD/MM/YYYY" },
            details: { type: Type.STRING, description: "Nội dung chi tiết của hoạt động chi" },
            amount: { type: Type.INTEGER, description: "Số tiền đề nghị chi (số nguyên đầy đủ ví dụ 40000)" },
            category: { type: Type.STRING, description: "Khoản mục chi phí cố định được ánh xạ" },
            bankName: { type: Type.STRING, description: "Tên ngân hàng chuyển nhận tiền" },
            accountNumber: { type: Type.STRING, description: "Số tài khoản người thụ hưởng" },
            accountName: { type: Type.STRING, description: "Tên chủ tài khoản thụ hưởng" },
            supplier: { type: Type.STRING, description: "Nhà cung cấp hàng hóa/dịch vụ" },
            receiptStatus: { type: Type.STRING, description: "Đánh giá đối chiếu chứng từ" },
            notes: { type: Type.STRING, description: "Ghi chú, lưu ý bổ sung" },
          },
          required: ["requester", "date", "details", "amount", "category", "bankName", "accountNumber", "accountName", "receiptStatus", "notes"],
        },
      },
    });

    const parsedData = JSON.parse(response.text || "{}");
    return res.json({ success: true, data: parsedData });
  } catch (error: any) {
    console.error("AI extraction error:", error);
    return res.status(500).json({ error: error.message || "Lỗi xử lý trích xuất thông tin." });
  }
});

// GET /api/public/config
app.get("/api/public/config", async (req, res) => {
  if (!publicConfig.spreadsheetId || !publicConfig.accessToken) {
    return res.json({ isConnected: false });
  }

  // Validate token with a fast Google Sheets title check
  try {
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${publicConfig.spreadsheetId}?fields=properties.title`,
      {
        headers: { Authorization: `Bearer ${publicConfig.accessToken}` },
      }
    );

    if (metaRes.status === 401) {
      return res.json({
        isConnected: true,
        expired: true,
        spreadsheetId: publicConfig.spreadsheetId,
        spreadsheetName: publicConfig.spreadsheetName,
      });
    }

    if (!metaRes.ok) {
      throw new Error(`Google Sheet status: ${metaRes.status}`);
    }

    const data: any = await metaRes.json();
    return res.json({
      isConnected: true,
      expired: false,
      spreadsheetId: publicConfig.spreadsheetId,
      spreadsheetName: data.properties?.title || publicConfig.spreadsheetName,
    });
  } catch (error: any) {
    console.warn("Public config verification failed:", error.message);
    return res.json({
      isConnected: true,
      expired: true,
      spreadsheetId: publicConfig.spreadsheetId,
      spreadsheetName: publicConfig.spreadsheetName,
    });
  }
});

// POST /api/public/config
app.post("/api/public/config", async (req, res) => {
  try {
    const { accessToken, spreadsheetId, spreadsheetName } = req.body;
    if (!accessToken || !spreadsheetId) {
      return res.status(400).json({ error: "Thiếu accessToken hoặc spreadsheetId." });
    }

    publicConfig = {
      accessToken,
      spreadsheetId,
      spreadsheetName: spreadsheetName || "Bảng tính chi phí",
    };

    // Save to persistent file
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(publicConfig, null, 2), "utf-8");
    console.log("Saved new public sheet configuration:", publicConfig);

    return res.json({ success: true, config: publicConfig });
  } catch (error: any) {
    console.error("Error saving public config:", error);
    return res.status(500).json({ error: "Không thể lưu cấu hình trang tính công cộng." });
  }
});

// POST /api/public/config/reset
app.post("/api/public/config/reset", (req, res) => {
  publicConfig = {
    accessToken: null,
    spreadsheetId: null,
    spreadsheetName: null,
  };
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fs.unlinkSync(CONFIG_FILE);
    }
  } catch (e) {
    console.error("Failed to delete config file", e);
  }
  return res.json({ success: true });
});

// GET /api/public/sheets/recent
app.get("/api/public/sheets/recent", async (req, res) => {
  if (!publicConfig.spreadsheetId || !publicConfig.accessToken) {
    return res.status(400).json({ error: "Bảng tính công cộng chưa được liên kết." });
  }

  try {
    // 1. Get first sheet title dynamically
    const sheetMetaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${publicConfig.spreadsheetId}?fields=sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${publicConfig.accessToken}` },
      }
    );

    if (sheetMetaRes.status === 401) {
      return res.status(401).json({ error: "token_expired", message: "Kết nối Google Sheets đã hết hạn." });
    }

    if (!sheetMetaRes.ok) {
      throw new Error(`Sheets API metadata error: ${sheetMetaRes.status}`);
    }

    const metaData: any = await sheetMetaRes.json();
    const sheetTitle = metaData.sheets?.[0]?.properties?.title || "Sheet1";

    // 2. Fetch rows
    const range = `'${sheetTitle}'!A2:K100`;
    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${publicConfig.spreadsheetId}/values/${encodeURIComponent(range)}`;
    const readRes = await fetch(readUrl, {
      headers: { Authorization: `Bearer ${publicConfig.accessToken}` },
    });

    if (!readRes.ok) {
      throw new Error(`Sheets API read error: ${readRes.status}`);
    }

    const readData: any = await readRes.json();
    const values = readData.values || [];

    const rows = values.map((val: any[]) => {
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

    return res.json({ success: true, rows });
  } catch (err: any) {
    console.error("Public fetch rows error:", err);
    return res.status(500).json({ error: err.message || "Lỗi nạp danh sách từ Google Sheets." });
  }
});

// POST /api/public/sheets/append
app.post("/api/public/sheets/append", async (req, res) => {
  if (!publicConfig.spreadsheetId || !publicConfig.accessToken) {
    return res.status(400).json({ error: "Bảng tính công cộng chưa được liên kết." });
  }

  try {
    const { row } = req.body;
    if (!row) {
      return res.status(400).json({ error: "Yêu cầu cung cấp thông tin dòng cần ghi." });
    }

    // 1. Get first sheet title dynamically
    const sheetMetaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${publicConfig.spreadsheetId}?fields=sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${publicConfig.accessToken}` },
      }
    );

    if (sheetMetaRes.status === 401) {
      return res.status(401).json({ error: "token_expired", message: "Kết nối Google Sheets đã hết hạn." });
    }

    if (!sheetMetaRes.ok) {
      throw new Error(`Sheets API metadata error: ${sheetMetaRes.status}`);
    }

    const metaData: any = await sheetMetaRes.json();
    const sheetTitle = metaData.sheets?.[0]?.properties?.title || "Sheet1";

    // 2. Append row
    const range = `'${sheetTitle}'!A:K`;
    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${publicConfig.spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

    // Ensure numeric amount is safe
    const numAmount = Number(row.amount) || 0;
    const formattedAmount = numAmount.toLocaleString("vi-VN");

    const appendRes = await fetch(appendUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${publicConfig.accessToken}`,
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

    if (!appendRes.ok) {
      const errorText = await appendRes.text();
      throw new Error(`Sheets API append failure: ${errorText}`);
    }

    return res.json({ success: true });
  } catch (err: any) {
    console.error("Public append row error:", err);
    return res.status(500).json({ error: err.message || "Lỗi đồng bộ lên Google Sheets." });
  }
});

// Setup Vite middleware or static server
async function initServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server starting on port ${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

initServer().catch((err) => {
  console.error("Failed to start server:", err);
});
