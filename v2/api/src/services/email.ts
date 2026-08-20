import nodemailer from 'nodemailer';
import type { Config } from '../config.js';

type InvitationLanguage = 'tr' | 'en' | 'de';

interface InvitationEmail {
  to: string;
  inviterName: string;
  folderName: string;
  language?: InvitationLanguage;
}

const messages: Record<InvitationLanguage, { subject: string; heading: string; body: string; action: string }> = {
  tr: {
    subject: 'Scaninvo klasör daveti',
    heading: 'Bir Scaninvo klasörüne davet edildiniz',
    body: '{{inviter}} sizi “{{folder}}” klasörüne davet etti. Davet, bu e-posta adresiyle giriş yaptığınızda otomatik olarak etkinleşir.',
    action: 'Scaninvo’yu aç'
  },
  en: {
    subject: 'Scaninvo folder invitation',
    heading: 'You have been invited to a Scaninvo folder',
    body: '{{inviter}} invited you to “{{folder}}”. The invitation activates automatically when you sign in with this email address.',
    action: 'Open Scaninvo'
  },
  de: {
    subject: 'Einladung zu einem Scaninvo-Ordner',
    heading: 'Sie wurden zu einem Scaninvo-Ordner eingeladen',
    body: '{{inviter}} hat Sie zum Ordner „{{folder}}“ eingeladen. Die Einladung wird automatisch aktiviert, wenn Sie sich mit dieser E-Mail-Adresse anmelden.',
    action: 'Scaninvo öffnen'
  }
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export async function sendInvitationEmail(config: Config, invitation: InvitationEmail): Promise<boolean> {
  if (!config.SMTP_HOST || !config.SMTP_USER || !config.SMTP_PASS) return false;
  const language = invitation.language ?? 'tr';
  const template = messages[language];
  const inviter = escapeHtml(invitation.inviterName);
  const folder = escapeHtml(invitation.folderName);
  const body = template.body.replace('{{inviter}}', inviter).replace('{{folder}}', folder);
  const transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
    requireTLS: !config.SMTP_SECURE,
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true }
  });
  await transporter.sendMail({
    from: config.SMTP_FROM || config.SMTP_USER,
    to: invitation.to,
    subject: template.subject,
    text: `${template.heading}\n\n${template.body.replace('{{inviter}}', invitation.inviterName).replace('{{folder}}', invitation.folderName)}\n\n${config.APP_URL}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#172033"><h2>${template.heading}</h2><p style="line-height:1.6">${body}</p><p><a href="${escapeHtml(config.APP_URL)}" style="display:inline-block;background:#625bf6;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">${template.action}</a></p></div>`
  });
  return true;
}
