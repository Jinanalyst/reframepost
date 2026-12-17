import nodemailer from "nodemailer";
import { Resend } from "resend";

const from = () => process.env.EMAIL_FROM || "Reframe <hello@reframepost.net>";

// Hostinger Email over SMTP when SMTP_* is set, else Resend, else no-op.
// Credentials come only from environment variables (set in hPanel).
export async function sendMail(to: string, subject: string, text: string) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  try {
    if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
      const port = Number(process.env.SMTP_PORT || 465);
      await nodemailer
        .createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
        .sendMail({ from: from(), to, subject, text });
    } else if (process.env.RESEND_API_KEY) {
      await new Resend(process.env.RESEND_API_KEY).emails.send({ from: from(), to, subject, text });
    }
  } catch (e) { console.error("mail failed", e); }
}
