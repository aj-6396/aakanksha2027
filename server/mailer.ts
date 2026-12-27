import nodemailer from 'nodemailer';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT?.trim() || '587');
  const secure = process.env.SMTP_SECURE?.trim().toLowerCase() === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!host || !Number.isFinite(port) || port <= 0 || !from) {
    return null;
  }
  if ((user && !pass) || (!user && pass)) {
    return null;
  }
  return { host, port, secure, user, pass, from };
}

export function getSmtpConfigError(): string | null {
  if (!getSmtpConfig()) {
    return 'Email delivery is not configured (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).';
  }
  return null;
}

export async function sendVerificationOtpEmail(params: {
  to: string;
  code: string;
  eventTitle: string;
}): Promise<void> {
  const cfg = getSmtpConfig();
  if (!cfg) {
    throw new Error(getSmtpConfigError() || 'SMTP is not configured.');
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    ...(cfg.user ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
  });

  const safeTitle = params.eventTitle.replace(/[<>]/g, '');
  await transporter.sendMail({
    from: cfg.from,
    to: params.to,
    subject: `AAKANKSHA 2027 Verification Code: ${params.code}`,
    text: [
      `AAKANKSHA 2027 — Institute of Science, BHU`,
      ``,
      `Your one-time verification code for ${safeTitle} is: ${params.code}`,
      ``,
      `This code expires in 10 minutes. Do not share it with anyone.`,
      `If you did not request this registration code, you can ignore this email.`,
    ].join('\n'),
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0d0e1b;color:#f1f5f9;border-radius:12px;border:1px solid #272742;">
        <p style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#fbbf24;margin:0 0 8px;">AAKANKSHA 2027 · Institute of Science, BHU</p>
        <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Confirm Your @bhu.ac.in Email</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#cbd5e1;line-height:1.5;">
          Use this one-time code to complete your registration for <strong>${safeTitle}</strong>:
        </p>
        <div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.25em;text-align:center;padding:16px;background:#16172d;border:1px solid #4c1d95;border-radius:10px;color:#fcd34d;margin:0 0 16px;">
          ${params.code}
        </div>
        <p style="margin:0;font-size:12px;color:#94a3b8;">
          Expires in 10 minutes. If you did not request this code, ignore this message.
        </p>
      </div>
    `,
  });
}
