import { describe, it, expect, beforeEach } from 'vitest';
import { EmailService, MockEmailSender } from '../email.service.js';

describe('EmailService', () => {
  let sender: MockEmailSender;
  let emailService: EmailService;

  beforeEach(() => {
    sender = new MockEmailSender();
    emailService = new EmailService(sender, 'https://app.texly.example/');
  });

  it('sends verification email pointing to /verify-email without double slashes', async () => {
    await emailService.sendVerificationEmail('ada@example.com', 'Ada', 'tok+123');

    expect(sender.sentEmails).toHaveLength(1);
    const email = sender.sentEmails[0]!;
    expect(email.to).toBe('ada@example.com');
    expect(email.text).toContain('https://app.texly.example/verify-email?token=tok%2B123');
    expect(email.html).toContain('https://app.texly.example/verify-email?token=tok%2B123');
    expect(email.text).not.toContain('/auth/verify-email');
  });

  it('sends password reset email pointing to /reset-password without double slashes', async () => {
    await emailService.sendPasswordResetEmail('ada@example.com', 'Ada', 'rst+456');

    expect(sender.sentEmails).toHaveLength(1);
    const email = sender.sentEmails[0]!;
    expect(email.to).toBe('ada@example.com');
    expect(email.text).toContain('https://app.texly.example/reset-password?token=rst%2B456');
    expect(email.html).toContain('https://app.texly.example/reset-password?token=rst%2B456');
    expect(email.text).not.toContain('/auth/reset-password');
  });

  it('sends project invite email pointing to /invites/accept', async () => {
    await emailService.sendProjectInviteEmail('bob@example.com', 'Paper', 'EDITOR', 'inv 789');

    expect(sender.sentEmails).toHaveLength(1);
    const email = sender.sentEmails[0]!;
    expect(email.text).toContain('https://app.texly.example/invites/accept?token=inv%20789');
    expect(email.html).toContain('https://app.texly.example/invites/accept?token=inv%20789');
  });
});
