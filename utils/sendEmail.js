import nodemailer from 'nodemailer';

export const sendEmail = async ({ to, subject, text, html }) => {
  const { EMAIL_USER, EMAIL_PASS, EMAIL_HOST, EMAIL_PORT } = process.env;

  // Fallback if SMTP parameters are missing
  if (!EMAIL_USER || !EMAIL_PASS) {
    console.log('\n==================================================');
    console.log(`[DEVELOPER SMTP FALLBACK LOG]`);
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Message: ${text}`);
    console.log('==================================================\n');
    return true;
  }

  try {
    const isSecure = parseInt(EMAIL_PORT) === 465;
    const transporter = nodemailer.createTransport({
      host: EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(EMAIL_PORT) || 587,
      secure: isSecure,
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS
      }
    });

    const info = await transporter.sendMail({
      from: `"Solyug Energy Admin" <no-reply@solyug.com>`,
      to,
      subject,
      text,
      html
    });

    console.log(`Email successfully sent: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error(`Error sending email to ${to}: ${error.message}`);
    // Still log in console to not break local developer workflow
    console.log('\n==================================================');
    console.log(`[DEVELOPER SMTP FALLBACK LOG (FAILED TO SEND EMAIL)]`);
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Message: ${text}`);
    console.log('==================================================\n');
    return false;
  }
};
