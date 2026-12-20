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
      const projectLabels: Record<string, string> = {
        silos: "صوامع ومطاحن",
        mep: "خطوط إنتاج و MEP",
        chemicals: "أحواض كيميائية",
        floors: "أرضيات صناعية",
        other: "أعمال إنشائية أخرى",
      };
      const safeProjectType = escapeHtml(projectLabels[projectType] || projectType);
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
              <title>طلب مشروع جديد — العهد الصناعي</title>
            </head>
            <body style="margin:0;padding:0;background-color:#050507;font-family:Tahoma,Arial,sans-serif;color:#f4f4f5;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050507;padding:36px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="width:100%;max-width:640px;background-color:#0c0c0f;border:1px solid #27272a;border-radius:18px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,0.6);">
                      <tr>
                        <td style="height:3px;background:linear-gradient(90deg,#3f3f46 0%,#d4af37 50%,#3f3f46 100%);font-size:0;line-height:0;">&nbsp;</td>
                      </tr>
                      <tr>
                        <td style="padding:28px 30px;border-bottom:1px solid #1f1f24;background-color:#09090b;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td align="right" style="vertical-align:middle;">
                                <div style="font-size:19px;font-weight:800;color:#ffffff;line-height:1.3;">العهد الصناعي للمقاولات العامة</div>
                                <div style="font-size:10px;letter-spacing:1.8px;color:#d4af37;margin-top:4px;font-weight:600;">AL AHD Industrial General Contracting</div>
                              </td>
                              <td align="left" style="vertical-align:middle;">
                                <span style="display:inline-block;padding:7px 14px;border-radius:999px;background-color:#18181b;border:1px solid #d4af37;color:#f3e5ab;font-size:11px;font-weight:700;">طلب مشروع جديد</span>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:26px 30px 10px;">
                          <div style="font-size:22px;font-weight:800;color:#ffffff;line-height:1.3;">أرسل تفاصيل مشروعك وسنتواصل معك</div>
                          <div style="font-size:12px;color:#71717a;margin-top:6px;">${escapeHtml(receivedAt)}</div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:14px 30px 30px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td width="50%" style="padding-left:6px;padding-bottom:12px;">
                                <div style="background-color:#131316;border:1px solid #27272a;border-radius:10px;padding:15px 17px;">
                                  <div style="font-size:10px;color:#71717a;margin-bottom:6px;">الاسم</div>
                                  <div style="font-size:14px;font-weight:700;color:#fafafa;">${safeName}</div>
                                </div>
                              </td>
                              <td width="50%" style="padding-right:6px;padding-bottom:12px;">
                                <div style="background-color:#131316;border:1px solid #27272a;border-radius:10px;padding:15px 17px;">
                                  <div style="font-size:10px;color:#71717a;margin-bottom:6px;">رقم الهاتف</div>
                                  <div style="font-size:14px;font-weight:700;color:#f3e5ab;direction:ltr;text-align:right;">${safePhone}</div>
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td width="50%" style="padding-left:6px;padding-bottom:12px;">
                                <div style="background-color:#131316;border:1px solid #27272a;border-radius:10px;padding:15px 17px;">
                                  <div style="font-size:10px;color:#71717a;margin-bottom:6px;">البريد الإلكتروني</div>
                                  <div style="font-size:13px;font-weight:600;color:#e4e4e7;word-break:break-all;">${safeEmail}</div>
                                </div>
                              </td>
                              <td width="50%" style="padding-right:6px;padding-bottom:12px;">
                                <div style="background-color:#131316;border:1px solid #27272a;border-radius:10px;padding:15px 17px;">
                                  <div style="font-size:10px;color:#71717a;margin-bottom:6px;">نوع المشروع المطلوب</div>
                                  <div style="font-size:14px;font-weight:700;color:#d4af37;">${safeProjectType}</div>
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td colspan="2">
                                <div style="background-color:#131316;border:1px solid #27272a;border-right:3px solid #d4af37;border-radius:10px;padding:18px 20px;">
                                  <div style="font-size:11px;color:#d4af37;font-weight:700;margin-bottom:8px;">تفاصيل الطلب أو المشروع</div>
                                  <div style="font-size:14px;line-height:1.9;color:#e4e4e7;">${safeMessage}</div>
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