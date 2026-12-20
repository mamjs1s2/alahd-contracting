import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { isValidContactName, normalizeContactName, normalizeEgyptianMobile } from "@/lib/contact-validation";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const smtpPort = Number(process.env.SMTP_PORT || "465");
const smtpSecure = smtpPort === 465;
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: smtpPort,
  secure: smtpSecure,
  auth: process.env.SMTP_USER && process.env.SMTP_PASS
    ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    : undefined,
});

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "missing-fields" }, { status: 400 });
    }

    const fields = body as Record<string, unknown>;
    const name = typeof fields.name === "string" ? normalizeContactName(fields.name) : "";
    const phone = typeof fields.phone === "string" ? normalizeEgyptianMobile(fields.phone) : null;
    const email = typeof fields.email === "string" ? fields.email.trim() : "";
    const projectType = typeof fields.projectType === "string" ? fields.projectType.trim() : "";
    const message = typeof fields.message === "string" ? fields.message.trim() : "";

    if (!name || !projectType) {
      return NextResponse.json({ error: "missing-fields" }, { status: 400 });
    }
    if (!isValidContactName(name)) {
      return NextResponse.json({ error: "invalid-name" }, { status: 400 });
    }
    if (!phone) {
      return NextResponse.json({ error: "invalid-phone" }, { status: 400 });
    }

    // 1. تخزين الطلب في قاعدة البيانات (Supabase)
    const { error: dbError } = await supabase.from("contact_messages").insert([
      {
        name,
        phone,
        email: email || null,
        project_type: projectType,
        message: message || null,
      },
    ]);

    if (dbError) {
      console.error("Database insert error:", dbError.message);
      return NextResponse.json({ error: "send-failed" }, { status: 500 });
    }

    // 2. إرسال البريد الإلكتروني عبر SMTP
    try {
      const safeName = escapeHtml(name);
      const safePhone = escapeHtml(phone);
      const safeEmail = escapeHtml(email || "غير محدد");
      const safeProjectType = escapeHtml(projectType);
      const safeMessage = escapeHtml(message || "لا توجد تفاصيل إضافية").replace(/\n/g, "<br>");

      await transporter.sendMail({
        from: `Al-Ahad Contact <${process.env.SMTP_USER || "levinhomahmoud@gmail.com"}>`,
        to: process.env.CONTACT_TO || "levinhomahmoud@gmail.com",
        replyTo: email || undefined,
        subject: `طلب مشروع جديد من الموقع: ${name}`,
        text: [
          "طلب تواصل جديد - موقع العهد الصناعي",
          "",
          `الاسم: ${name}`,
          `الهاتف: ${phone}`,
          `البريد الإلكتروني: ${email || "غير محدد"}`,
          `نوع المشروع: ${projectType}`,
          `تفاصيل الطلب: ${message || "لا توجد تفاصيل إضافية"}`,
        ].join("\n"),
        html: `
          <!doctype html>
          <html lang="ar" dir="rtl">
            <body style="margin:0;padding:0;background:#f3f4f6;font-family:Tahoma,Arial,sans-serif;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:32px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
                      <tr>
                        <td style="background:#111827;padding:28px 32px;border-bottom:4px solid #d97706;">
                          <div style="color:#fbbf24;font-size:13px;font-weight:700;letter-spacing:1px;">العهد الصناعي</div>
                          <div style="color:#ffffff;font-size:24px;font-weight:700;margin-top:8px;">طلب تواصل جديد</div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:28px 32px 20px;color:#111827;">
                          <p style="margin:0 0 20px;color:#6b7280;font-size:14px;line-height:1.8;">تم استلام طلب جديد من نموذج التواصل بالموقع.</p>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                            <tr>
                              <td width="34%" style="padding:13px 14px;background:#f9fafb;border:1px solid #e5e7eb;color:#6b7280;font-size:13px;font-weight:700;">الاسم</td>
                              <td style="padding:13px 14px;border:1px solid #e5e7eb;color:#111827;font-size:14px;">${safeName}</td>
                            </tr>
                            <tr>
                              <td style="padding:13px 14px;background:#f9fafb;border:1px solid #e5e7eb;color:#6b7280;font-size:13px;font-weight:700;">الهاتف</td>
                              <td style="padding:13px 14px;border:1px solid #e5e7eb;color:#111827;font-size:14px;direction:ltr;text-align:right;">${safePhone}</td>
                            </tr>
                            <tr>
                              <td style="padding:13px 14px;background:#f9fafb;border:1px solid #e5e7eb;color:#6b7280;font-size:13px;font-weight:700;">البريد الإلكتروني</td>
                              <td style="padding:13px 14px;border:1px solid #e5e7eb;color:#111827;font-size:14px;">${safeEmail}</td>
                            </tr>
                            <tr>
                              <td style="padding:13px 14px;background:#f9fafb;border:1px solid #e5e7eb;color:#6b7280;font-size:13px;font-weight:700;">نوع المشروع</td>
                              <td style="padding:13px 14px;border:1px solid #e5e7eb;color:#111827;font-size:14px;">${safeProjectType}</td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:0 32px 28px;color:#111827;">
                          <div style="padding:16px 18px;background:#fffbeb;border-right:4px solid #d97706;border-radius:8px;">
                            <div style="margin-bottom:8px;color:#92400e;font-size:13px;font-weight:700;">تفاصيل الطلب</div>
                            <div style="color:#374151;font-size:14px;line-height:1.9;">${safeMessage}</div>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px;text-align:center;">
                          رسالة آلية من نموذج التواصل بموقع العهد الصناعي
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
          </html>
        `,
      });
    } catch (emailErr) {
      console.error("SMTP email failed, but data saved to DB:", emailErr);
      // لن نوقف العملية لو فشل الإرسال لأن البيانات خُزنت في القاعدة بنجاح
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("contact form submission failed", err);
    return NextResponse.json({ error: "send-failed" }, { status: 500 });
  }
}