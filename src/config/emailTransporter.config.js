const nodemailer = require("nodemailer");

// Transporter instance
let transporter = null;

// Initialize transporter once
const initialize = () => {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || "smtp.gmail.com",
            port: process.env.SMTP_PORT || 587,
            secure: true,
            auth: {
                user: process.env.NODE_MAILER_USER,
                pass: process.env.NODE_MAILER_PASSWORD,
            },
        });
    }
    return transporter;
};

// Send custom email with {to, subject, html}
const sendEmail = async ({ to, subject, html }) => {
    try {
        if (!transporter) {
            throw new Error('Email transporter not initialized. Call initialize() first.');
        }

        const info = await transporter.sendMail({
            from: process.env.NODE_MAILER_USER,
            to,
            subject,
            html
        });

        return {
            success: true,
            messageId: info.messageId,
            to,
            subject
        };
    } catch (error) {
        throw new Error(`Email sending failed: ${error.message}`);
    }
};


module.exports = {
    initialize,
    sendEmail
};