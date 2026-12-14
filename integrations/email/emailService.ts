import nodemailer from 'nodemailer';
import { config } from '../../config/env';
import { logger } from '../../utils/logger';

// ─── Email Templates ──────────────────────────────────────────────────────────

const templates: Record<string, (vars: Record<string, string | number | boolean>) => { subject: string; html: string; text: string }> = {
  invitation: (vars) => ({
    subject: `You're invited to join ${vars.orgName} on WorkSphere`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #4F46E5; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #111827;">You've been invited!</h2>
          <p style="color: #6B7280;">${vars.inviterName} has invited you to join <strong>${vars.orgName}</strong> as a <strong>${vars.role}</strong>.</p>
          <a href="${vars.inviteUrl}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin: 16px 0;">Accept Invitation</a>
          <p style="color: #9CA3AF; font-size: 14px;">This invitation expires in 7 days. If you didn't expect this, you can ignore this email.</p>
        </div>
      </div>`,
    text: `${vars.inviterName} invited you to join ${vars.orgName}. Accept at: ${vars.inviteUrl}`,
  }),

  'task-assigned': (vars) => ({
    subject: `New task assigned: ${vars.taskTitle}`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #4F46E5; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #111827;">Task Assigned to You</h2>
          <p style="color: #6B7280;">You have been assigned a new task in <strong>${vars.projectName}</strong>.</p>
          <div style="background: white; border: 1px solid #E5E7EB; border-radius: 6px; padding: 16px; margin: 16px 0;">
            <strong style="color: #111827;">${vars.taskTitle}</strong>
            <p style="color: #6B7280; font-size: 14px; margin: 8px 0 0 0;">${vars.taskDescription || 'No description provided.'}</p>
            <div style="margin-top: 12px; font-size: 14px;">
              <span style="background: #FEF3C7; color: #92400E; padding: 2px 8px; border-radius: 9999px;">${vars.priority} Priority</span>
              ${vars.dueDate ? `<span style="color: #6B7280; margin-left: 8px;">Due: ${vars.dueDate}</span>` : ''}
            </div>
          </div>
          <a href="${vars.taskUrl}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">View Task</a>
        </div>
      </div>`,
    text: `New task assigned: "${vars.taskTitle}" in ${vars.projectName}. View at: ${vars.taskUrl}`,
  }),

  'task-overdue': (vars) => ({
    subject: `⚠️ Overdue task: ${vars.taskTitle}`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #DC2626; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere – Overdue Alert</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #DC2626;">Task Overdue</h2>
          <p style="color: #6B7280;">The following task in <strong>${vars.projectName}</strong> is overdue:</p>
          <div style="background: #FEF2F2; border: 1px solid #FECACA; border-radius: 6px; padding: 16px; margin: 16px 0;">
            <strong style="color: #991B1B;">${vars.taskTitle}</strong>
            <p style="color: #DC2626; font-size: 14px; margin: 8px 0 0 0;">Due: ${vars.dueDate} | Assignee: ${vars.assigneeName}</p>
          </div>
          <a href="${vars.taskUrl}" style="display: inline-block; background: #DC2626; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">View Task</a>
        </div>
      </div>`,
    text: `Overdue task: "${vars.taskTitle}" in ${vars.projectName}. Due: ${vars.dueDate}. View at: ${vars.taskUrl}`,
  }),

  'password-reset': (vars) => ({
    subject: 'Reset your WorkSphere password',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #4F46E5; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #111827;">Reset Your Password</h2>
          <p style="color: #6B7280;">Click the link below to reset your password. This link expires in 1 hour.</p>
          <a href="${vars.resetUrl}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin: 16px 0;">Reset Password</a>
          <p style="color: #9CA3AF; font-size: 14px;">If you didn't request this, please ignore this email.</p>
        </div>
      </div>`,
    text: `Reset your password at: ${vars.resetUrl}`,
  }),

  welcome: (vars) => ({
    subject: `Welcome to WorkSphere, ${vars.firstName}!`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #4F46E5; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #111827;">Welcome aboard, ${vars.firstName}!</h2>
          <p style="color: #6B7280;">Your account and organization <strong>${vars.orgName}</strong> have been created. Start managing your projects today.</p>
          <a href="${vars.dashboardUrl}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin: 16px 0;">Go to Dashboard</a>
        </div>
      </div>`,
    text: `Welcome to WorkSphere, ${vars.firstName}! Your organization ${vars.orgName} is ready.`,
  }),

  'milestone-completed': (vars) => ({
    subject: `🎉 Milestone completed: ${vars.milestoneName}`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #059669; padding: 20px; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">WorkSphere – Milestone Achieved!</h1>
        </div>
        <div style="background: #F9FAFB; padding: 32px; border-radius: 0 0 8px 8px;">
          <h2 style="color: #059669;">Milestone Completed 🎉</h2>
          <p style="color: #6B7280;">The milestone <strong>${vars.milestoneName}</strong> in project <strong>${vars.projectName}</strong> has been completed!</p>
          <a href="${vars.projectUrl}" style="display: inline-block; background: #059669; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin: 16px 0;">View Project</a>
        </div>
      </div>`,
    text: `Milestone "${vars.milestoneName}" in ${vars.projectName} completed!`,
  }),
};

// ─── Transporter Setup ────────────────────────────────────────────────────────

function createTransporter() {
  if (config.nodeEnv === 'test') {
    // Use ethereal.email for test environment
    return nodemailer.createTransport({ host: 'localhost', port: 1025, ignoreTLS: true });
  }

  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
}

const transporter = createTransporter();

// ─── Email Service ────────────────────────────────────────────────────────────

export interface SendEmailOptions {
  to: string;
  template: keyof typeof templates;
  variables: Record<string, string | number | boolean>;
}

export async function sendEmail(options: SendEmailOptions): Promise<void> {
  const templateFn = templates[options.template];
  if (!templateFn) {
    throw new Error(`Unknown email template: ${options.template}`);
  }

  const { subject, html, text } = templateFn(options.variables);

  try {
    const info = await transporter.sendMail({
      from: config.smtp.from,
      to: options.to,
      subject,
      html,
      text,
    });

    logger.info('Email sent', {
      messageId: info.messageId,
      to: options.to,
      template: options.template,
      // Sandbox preview URL (Ethereal)
      previewUrl: nodemailer.getTestMessageUrl(info) || undefined,
    });
  } catch (err) {
    logger.error('Email send failed', { to: options.to, template: options.template, error: err });
    throw err; // Re-throw so BullMQ can retry
  }
}
