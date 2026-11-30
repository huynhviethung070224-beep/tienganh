export function aiConfigured() {
  return Boolean(process.env.AI_API_KEY);
}

export async function aiJson(system: string, user: string): Promise<{ ok: true; data: unknown } | { ok: false; message: string }> {
  const key = process.env.AI_API_KEY;
  if (!key) return { ok: false, message: "Chưa cấu hình khóa AI. Nội dung em đã nhập vẫn được giữ." };
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, message: "Dịch vụ AI chưa trả được kết quả. Nội dung đã nhập vẫn được giữ." };
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const text = payload?.choices?.[0]?.message?.content;
    if (!text) return { ok: false, message: "Dịch vụ AI trả về thiếu nội dung. Em có thể làm tiếp bằng tay." };
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, message: "Dịch vụ AI chưa trả được kết quả. Nội dung đã nhập vẫn được giữ." };
  } finally {
    clearTimeout(timer);
  }
}
