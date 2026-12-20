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
      const receivedAt = new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
      }).format(new Date());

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
            <body style="margin:0;padding:0;background:#080b12;font-family:Tahoma,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#080b12;background-image:linear-gradient(135deg,#080b12 0%,#111827 55%,#080b12 100%);padding:44px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#111827;border-radius:24px;overflow:hidden;border:1px solid #263244;box-shadow:0 24px 80px rgba(0,0,0,.42);">
                      <tr>
                        <td style="padding:0;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0d111b;">
                            <tr>
                              <td style="height:5px;background:#dca43a;font-size:0;line-height:0;"></td>
                            </tr>
                          </table>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td style="padding:34px 38px 28px;">
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                  <tr>
                                    <td align="right" style="vertical-align:middle;">
                                      <div style="color:#dca43a;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">AL-AHAD INDUSTRIAL</div>
                                      <div style="color:#f8fafc;font-size:30px;font-weight:800;line-height:1.35;margin-top:8px;">طلب مشروع جديد</div>
                                    </td>
                                    <td width="78" align="left" style="vertical-align:top;">
                                      <div style="display:inline-block;width:58px;height:58px;background:#dca43a;border-radius:18px;text-align:center;color:#111827;font-size:26px;font-weight:800;line-height:58px;">ع</div>
                                    </td>
                                  </tr>
                                </table>
                                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:22px;">
                                  <tr>
                                    <td style="background:#182235;border:1px solid #2b374a;border-radius:999px;padding:8px 13px;color:#f3c969;font-size:12px;font-weight:700;">● طلب وارد</td>
                                    <td width="10"></td>
                                    <td style="color:#94a3b8;font-size:12px;">${escapeHtml(receivedAt)}</td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:0 38px 30px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td width="49%" style="padding:18px;background:#182235;border:1px solid #263244;border-radius:16px;vertical-align:top;">
                                <div style="color:#8090a5;font-size:11px;font-weight:700;margin-bottom:8px;">الاسم الكامل</div>
                                <div style="color:#f8fafc;font-size:16px;font-weight:800;">${safeName}</div>
                              </td>
                              <td width="2%"></td>
                              <td width="49%" style="padding:18px;background:#182235;border:1px solid #263244;border-radius:16px;vertical-align:top;">
                                <div style="color:#8090a5;font-size:11px;font-weight:700;margin-bottom:8px;">رقم التواصل</div>
                                <div style="color:#f8fafc;font-size:16px;font-weight:800;direction:ltr;text-align:right;">${safePhone}</div>
                              </td>
                            </tr>
                            <tr><td height="12" colspan="3"></td></tr>
                            <tr>
                              <td width="49%" style="padding:18px;background:#182235;border:1px solid #263244;border-radius:16px;vertical-align:top;">
                                <div style="color:#8090a5;font-size:11px;font-weight:700;margin-bottom:8px;">البريد الإلكتروني</div>
                                <div style="color:#f8fafc;font-size:14px;">${safeEmail}</div>
                              </td>
                              <td width="2%"></td>
                              <td width="49%" style="padding:18px;background:#182235;border:1px solid #263244;border-radius:16px;vertical-align:top;">
                                <div style="color:#8090a5;font-size:11px;font-weight:700;margin-bottom:8px;">نوع المشروع</div>
                                <div style="color:#f3c969;font-size:15px;font-weight:800;">${safeProjectType}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:0 38px 38px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border-radius:18px;border:1px solid #e2e8f0;">
                            <tr>
                              <td style="padding:22px 24px;">
                                <div style="color:#a16207;font-size:12px;font-weight:800;margin-bottom:10px;">تفاصيل الطلب</div>
                                <div style="color:#1e293b;font-size:15px;line-height:2;">${safeMessage}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:18px 38px;background:#0d111b;border-top:1px solid #263244;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td align="right" style="color:#64748b;font-size:11px;">العهد الصناعي</td>
                              <td align="left" style="color:#dca43a;font-size:11px;font-weight:700;">طلب تواصل رسمي</td>
                            </tr>
                          </table>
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