import nodemailer from 'nodemailer';
import { env } from '../env.js';

export interface IndividualTaskEmailPayload {
  toEmail: string;
  recipientName: string;
  meetingTitle: string;
  meetingDate: string;
  summarySnippet: string;
  task: {
    task: string;
    due: string | null;
  };
}

export interface EmailSendResult {
  ok: boolean;
  mode: 'smtp' | 'mock';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTransporter() {
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
    });
  }
  return null;
}

function logMockEmail(payload: IndividualTaskEmailPayload): void {
  console.log('\n=================== ✉️ MOCK EMAIL SENT ✉️ ===================');
  console.log(`TO      : ${payload.recipientName} <${payload.toEmail}>`);
  console.log(`SUBJECT : [Action Required] Task Assigned: ${payload.task.task}`);
  console.log(`MEETING : ${payload.meetingTitle} (${payload.meetingDate})`);
  console.log(`TASK    : ${payload.task.task} (Due: ${payload.task.due || 'N/A'})`);
  console.log('=============================================================\n');
}

export async function sendIndividualTaskEmail(
  payload: IndividualTaskEmailPayload
): Promise<EmailSendResult> {
  const transporter = createTransporter();

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; }
          .card { background: #ffffff; border-radius: 8px; padding: 30px; max-width: 600px; margin: auto; box-shadow: 0 4px 10px rgba(0,0,0,0.05); }
          .header { border-bottom: 2px solid #6366f1; padding-bottom: 12px; margin-bottom: 20px; }
          .title { color: #1e293b; font-size: 20px; font-weight: bold; margin: 0; }
          .badge { background-color: #e0e7ff; color: #4338ca; padding: 4px 10px; border-radius: 4px; font-size: 12px; font-weight: 600; display: inline-block; margin-top: 5px; }
          .task-box { background-color: #f8fafc; border-left: 4px solid #6366f1; padding: 15px; margin: 20px 0; border-radius: 0 6px 6px 0; }
          .task-title { font-size: 16px; font-weight: bold; color: #0f172a; margin: 0 0 5px 0; }
          .task-due { font-size: 13px; color: #64748b; margin: 0; }
          .footer { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 30px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h2 class="title">Action Item Assigned: ${escapeHtml(payload.meetingTitle)}</h2>
            <div class="badge">Vinxa Live Automated Brief</div>
          </div>
          <p>Hi <strong>${escapeHtml(payload.recipientName)}</strong>,</p>
          <p>During the meeting on <em>${escapeHtml(payload.meetingDate)}</em>, the following task was assigned specifically to you:</p>

          <div class="task-box">
            <p class="task-title">📌 ${escapeHtml(payload.task.task)}</p>
            ${
              payload.task.due
                ? `<p class="task-due">⏰ Deadline: <strong>${escapeHtml(payload.task.due)}</strong></p>`
                : ''
            }
          </div>

          <h3>Meeting Context Summary</h3>
          <p style="color: #475569; font-size: 14px; line-height: 1.6;">${escapeHtml(payload.summarySnippet)}</p>

          <div class="footer">
            Sent automatically by Vinxa Live Enterprise Intelligence Engine.<br/>
            No reply is required.
          </div>
        </div>
      </body>
    </html>
  `;

  if (transporter) {
    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: payload.toEmail,
        subject: `[Action Required] Task Assigned: ${payload.task.task.slice(0, 60)}`,
        html: htmlContent
      });
      console.log(`[email] Successfully sent individual task email to ${payload.toEmail}`);
      return { ok: true, mode: 'smtp' };
    } catch (err) {
      console.error(`[email] SMTP failed for ${payload.toEmail}, logging mock instead:`, err);
      logMockEmail(payload);
      return { ok: true, mode: 'mock' };
    }
  }

  logMockEmail(payload);
  return { ok: true, mode: 'mock' };
}
