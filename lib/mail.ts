import { Resend } from "resend";
export async function sendMail(to: string, subject: string, text: string) {
  if (!process.env.RESEND_API_KEY) return;
  try { await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM || "Reframe <hello@reframeposts.site>", to, subject, text }); }
  catch (e) { console.error("mail failed", e); }
}
