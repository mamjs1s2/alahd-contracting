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
    if (typeof fields.website === "string" && fields.website.trim()) {
      return NextResponse.json({ ok: true });
    }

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
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>طلب مشروع جديد - العهد الصناعي</title>
            </head>
            <body style="margin:0;padding:0;background:#05070d;font-family:Tahoma,Arial,sans-serif;color:#f4f4f5;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#05070d;padding:32px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="760" cellspacing="0" cellpadding="0" style="width:100%;max-width:760px;background:#1d2430;border:1px solid #293445;border-radius:16px;overflow:hidden;box-shadow:0 18px 55px rgba(0,0,0,.55);">
                      <tr>
                        <td style="height:5px;background:#d4a72c;font-size:0;line-height:0;">&nbsp;</td>
                      </tr>
                      <tr>
                        <td style="padding:36px 56px 34px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:26px;">
                            <tr>
                              <td align="right" style="vertical-align:middle;">
                                <div style="color:#f8fafc;font-size:24px;font-weight:800;line-height:1.3;">العهد الصناعي للمقاولات العامة</div>
                                <div style="color:#98a0b3;font-size:13px;margin-top:7px;letter-spacing:.4px;">AL AHD Industrial General Contracting</div>
                              </td>
                              <td width="150" align="left" style="vertical-align:middle;">
                                <div style="display:inline-block;background:#493311;border:1px solid #8a6720;border-radius:999px;padding:8px 12px;color:#f0c24a;font-size:11px;font-weight:800;">طلب مشروع جديد</div>
                              </td>
                            </tr>
                          </table>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:26px;">
                            <tr>
                              <td align="center">
                                <div style="color:#ffffff;font-size:26px;font-weight:800;line-height:1.55;">أرسل تفاصيل مشروعك وسنتواصل معك</div>
                                <div style="color:#9aa2b2;font-size:13px;margin-top:8px;">${escapeHtml(receivedAt)}</div>
                              </td>
                            </tr>
                          </table>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td width="48%" style="padding-left:7px;padding-bottom:10px;">
                                <div style="background:#2b3544;border:1px solid #354154;border-radius:10px;padding:16px 18px;">
                                  <div style="font-size:12px;color:#b2b7c5;margin-bottom:8px;">الاسم</div>
                                  <div style="font-size:16px;font-weight:800;color:#f8fafc;">${safeName}</div>
                                </div>
                              </td>
                              <td width="48%" style="padding-right:7px;padding-bottom:10px;">
                                <div style="background:#2b3544;border:1px solid #354154;border-radius:10px;padding:16px 18px;">
                                  <div style="font-size:12px;color:#b2b7c5;margin-bottom:8px;">رقم التواصل</div>
                                  <div style="font-size:16px;font-weight:800;color:#f8fafc;direction:ltr;text-align:right;">${safePhone}</div>
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td width="48%" style="padding-left:7px;padding-bottom:18px;">
                                <div style="background:#2b3544;border:1px solid #354154;border-radius:10px;padding:16px 18px;">
                                  <div style="font-size:12px;color:#b2b7c5;margin-bottom:8px;">البريد الإلكتروني</div>
                                  <div style="font-size:15px;color:#dbe1eb;word-break:break-all;">${safeEmail}</div>
                                </div>
                              </td>
                              <td width="48%" style="padding-right:7px;padding-bottom:18px;">
                                <div style="background:#2b3544;border:1px solid #354154;border-radius:10px;padding:16px 18px;">
                                  <div style="font-size:12px;color:#b2b7c5;margin-bottom:8px;">نوع المشروع المطلوب</div>
                                  <div style="font-size:16px;font-weight:800;color:#e0bd54;">${safeProjectType}</div>
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td colspan="2">
                                <div style="background:#2b3544;border:1px solid #354154;border-right:3px solid #d4b03f;border-radius:10px;padding:18px 20px;">
                                  <div style="font-size:13px;color:#e0bd54;font-weight:800;margin-bottom:9px;">تفاصيل الطلب أو المشروع</div>
                                  <div style="font-size:15px;line-height:1.95;color:#e4e7ed;">${safeMessage}</div>
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="height:12px;background-color:#09090b;border-top:1px solid #1f1f24;font-size:0;line-height:0;">&nbsp;</td>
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