import type { UserId } from '@pepper/shared';

export interface EmailData {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface WinBackEmailData {
  discountPercentage: number;
  discountedPrice: number;
  offerExpiresAt: Date;
}

export class EmailService {
  private readonly FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@pepper.app';
  private readonly SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || '';

  async sendOTP(email: string, otp: string): Promise<boolean> {
    // In production, integrate with SendGrid, AWS SES, etc.
    console.log(`[Email Mock] Sending OTP ${otp} to ${email}`);
    console.log(`Subject: Your Pepper Verification Code`);
    console.log(`Body: Your verification code is: ${otp}. Valid for 10 minutes.`);
    return true;
  }

  async sendEmail(data: EmailData): Promise<boolean> {
    // TODO: Implement actual email sending with SendGrid/SES
    console.log('Sending email:', {
      from: this.FROM_EMAIL,
      ...data,
    });

    return true;
  }

  async sendWinBackEmail(email: string, data: WinBackEmailData): Promise<boolean> {
    const subject = `Come back to Pepper! ${data.discountPercentage}% off waiting for you 🌶️`;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: -apple-system, sans-serif; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .logo { font-size: 48px; }
            .offer-box { 
              background: #FF6B6B; 
              color: white; 
              padding: 30px; 
              border-radius: 12px; 
              text-align: center;
              margin: 20px 0;
            }
            .offer-box h2 { margin: 0 0 10px 0; font-size: 32px; }
            .offer-box p { margin: 0; font-size: 18px; }
            .cta-button {
              display: inline-block;
              background: white;
              color: #FF6B6B;
              padding: 15px 30px;
              text-decoration: none;
              border-radius: 30px;
              font-weight: bold;
              margin-top: 20px;
            }
            .footer { text-align: center; color: #666; font-size: 14px; margin-top: 40px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <div class="logo">🌶️</div>
              <h1>We miss you at Pepper!</h1>
            </div>
            
            <div class="offer-box">
              <h2>${data.discountPercentage}% OFF</h2>
              <p>Pepper+ Annual Plan</p>
              <p style="font-size: 24px; margin-top: 10px;">
                Only $${data.discountedPrice.toFixed(2)}
              </p>
              <a href="https://pepper.app/subscription/win-back" class="cta-button">
                Claim Your Discount
              </a>
            </div>
            
            <p>Your exclusive offer expires on ${data.offerExpiresAt.toLocaleDateString()}.</p>
            
            <h3>What you're missing with Pepper+:</h3>
            <ul>
              <li>Unlimited Super Likes to show your interest</li>
              <li>See who liked you without limits</li>
              <li>Advanced filters to find your perfect match</li>
              <li>9 profile photos instead of 6</li>
              <li>60-second video bios</li>
              <li>Read receipts and incognito mode</li>
            </ul>
            
            <div class="footer">
              <p>This offer is exclusive to you and expires soon.</p>
              <p>Pepper Dating | <a href="https://pepper.app/unsubscribe">Unsubscribe</a></p>
            </div>
          </div>
        </body>
      </html>
    `;

    const text = `
We miss you at Pepper!

${data.discountPercentage}% OFF Pepper+ Annual Plan
Only $${data.discountedPrice.toFixed(2)}

Claim your discount: https://pepper.app/subscription/win-back

Your exclusive offer expires on ${data.offerExpiresAt.toLocaleDateString()}.

What you're missing with Pepper+:
- Unlimited Super Likes
- See who liked you without limits
- Advanced filters
- 9 profile photos
- 60-second video bios
- Read receipts and incognito mode

This offer is exclusive to you and expires soon.
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text,
    });
  }

  async sendSubscriptionConfirmation(
    email: string,
    planType: 'monthly' | 'annual',
    expiresAt: Date,
  ): Promise<boolean> {
    const subject = 'Welcome to Pepper+! 🌶️';

    const html = `
      <h1>Welcome to Pepper+!</h1>
      <p>Your ${planType} subscription is now active.</p>
      <p>Next renewal: ${expiresAt.toLocaleDateString()}</p>
      <p>Enjoy all your premium features!</p>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
    });
  }

  async sendPaymentFailedEmail(email: string, planType: 'monthly' | 'annual'): Promise<boolean> {
    const subject = 'Payment Issue - Action Required';

    const html = `
      <h1>Payment Issue</h1>
      <p>We couldn't process your payment for Pepper+ ${planType} plan.</p>
      <p>Please update your payment method to continue enjoying Pepper+ benefits.</p>
      <p><a href="https://pepper.app/subscription/payment">Update Payment Method</a></p>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
    });
  }
}
