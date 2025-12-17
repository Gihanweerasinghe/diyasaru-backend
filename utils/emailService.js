// backend/utils/emailService.js
const nodemailer = require('nodemailer');
const fs = require('fs').promises;
const path = require('path');

// Create transporter
const transporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

// Verify transporter
transporter.verify((error, success) => {
    if (error) {
        console.error('❌ Email service error:', error);
    } else {
        console.log('✅ Email service is ready');
    }
});

// Generate ticket HTML
const generateTicketHTML = (booking, items) => {
    const itemsHTML = items.map(item => `
        <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee;">${item.type_name}</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">LKR ${parseFloat(item.unit_price).toFixed(2)}</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">LKR ${parseFloat(item.subtotal).toFixed(2)}</td>
        </tr>
    `).join('');

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; }
            .ticket-box { background: white; border: 2px solid #667eea; border-radius: 10px; padding: 20px; margin: 20px 0; }
            .qr-section { text-align: center; padding: 20px; background: white; border-radius: 10px; margin: 20px 0; }
            .info-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #eee; }
            .total { font-size: 24px; color: #667eea; font-weight: bold; text-align: right; margin-top: 20px; }
            .footer { background: #333; color: white; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; }
            .status-badge { display: inline-block; padding: 5px 15px; border-radius: 20px; font-size: 12px; font-weight: bold; }
            .status-confirmed { background: #4caf50; color: white; }
            .status-pending { background: #ff9800; color: white; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1 style="margin: 0;">🎫 Diyasaru Park E-Ticket</h1>
                <p style="margin: 10px 0 0 0;">Your booking is confirmed!</p>
            </div>
            
            <div class="content">
                <h2>Hello ${booking.first_name}!</h2>
                <p>Thank you for booking with Diyasaru Park. Your e-ticket is ready!</p>
                
                <div class="ticket-box">
                    <h3 style="color: #667eea; margin-top: 0;">Booking Details</h3>
                    <div style="padding: 10px 0; border-bottom: 1px solid #eee;">
                        <strong>Booking Reference:</strong> ${booking.booking_reference}
                    </div>
                    <div style="padding: 10px 0; border-bottom: 1px solid #eee;">
                        <strong>Visit Date:</strong> ${booking.visit_date}
                    </div>
                    <div style="padding: 10px 0; border-bottom: 1px solid #eee;">
                        <strong>Total Visitors:</strong> ${booking.total_visitors}
                    </div>
                    <div style="padding: 10px 0; border-bottom: 1px solid #eee;">
                        <strong>Status:</strong> 
                        <span class="status-badge status-${booking.booking_status}">${booking.booking_status.toUpperCase()}</span>
                    </div>
                </div>

                <h3>Ticket Breakdown</h3>
                <table style="background: white; border-radius: 10px; overflow: hidden;">
                    <thead>
                        <tr style="background: #667eea; color: white;">
                            <th style="padding: 10px; text-align: left;">Ticket Type</th>
                            <th style="padding: 10px; text-align: center;">Quantity</th>
                            <th style="padding: 10px; text-align: right;">Price</th>
                            <th style="padding: 10px; text-align: right;">Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHTML}
                    </tbody>
                </table>
                <div class="total">
                    Total Amount: LKR ${parseFloat(booking.total_amount).toFixed(2)}
                </div>

                <div class="qr-section">
                    <h3 style="color: #667eea;">Your Entry QR Code</h3>
                    <p>Show this QR code at the park entrance</p>
                    <img src="cid:qrcode" alt="QR Code" style="max-width: 250px; border: 2px solid #667eea; padding: 10px; border-radius: 10px;">
                    <p style="font-size: 12px; color: #666; margin-top: 10px;">Reference: ${booking.booking_reference}</p>
                </div>

                <div style="background: #fff3cd; border: 1px solid #ffc107; border-radius: 10px; padding: 15px; margin-top: 20px;">
                    <strong>📌 Important Information:</strong>
                    <ul style="margin: 10px 0; padding-left: 20px;">
                        <li>Please arrive at least 15 minutes before your visit</li>
                        <li>Bring a printed or digital copy of this QR code</li>
                        <li>This ticket is valid only for ${booking.visit_date}</li>
                        <li>No refunds for no-shows or late arrivals</li>
                    </ul>
                </div>
            </div>
            
            <div class="footer">
                <p><strong>Diyasaru Park</strong></p>
                <p>Thalawathugoda, Sri Lanka</p>
                <p>Email: info@diyasarupark.lk | Phone: +94 11 234 5678</p>
                <p style="margin-top: 10px; font-size: 11px;">
                    This is an automated email. Please do not reply to this message.
                </p>
            </div>
        </div>
    </body>
    </html>
    `;
};

// Send booking confirmation email
const sendBookingConfirmation = async (booking, items) => {
    try {
        const qrCodePath = path.join(__dirname, '..', 'uploads', booking.qr_code_path);
        
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: booking.email,
            subject: `🎫 Booking Confirmed - ${booking.booking_reference}`,
            html: generateTicketHTML(booking, items),
            attachments: [
                {
                    filename: 'qrcode.png',
                    path: qrCodePath,
                    cid: 'qrcode'
                }
            ]
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✅ Booking confirmation email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Error sending booking confirmation:', error);
        return { success: false, error: error.message };
    }
};

// Send reminder email (1 day before visit)
const sendVisitReminder = async (booking, items) => {
    try {
        const qrCodePath = path.join(__dirname, '..', 'uploads', booking.qr_code_path);
        
        const reminderHTML = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #ff9800 0%, #ff5722 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; }
                .reminder-box { background: #fff3cd; border-left: 4px solid #ff9800; padding: 20px; margin: 20px 0; border-radius: 5px; }
                .footer { background: #333; color: white; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; font-size: 12px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1 style="margin: 0;">⏰ Visit Reminder</h1>
                    <p style="margin: 10px 0 0 0;">Your visit is tomorrow!</p>
                </div>
                
                <div class="content">
                    <h2>Hello ${booking.first_name}!</h2>
                    
                    <div class="reminder-box">
                        <h3 style="margin-top: 0; color: #ff9800;">📅 Tomorrow's Visit Details</h3>
                        <p><strong>Date:</strong> ${booking.visit_date}</p>
                        <p><strong>Booking Reference:</strong> ${booking.booking_reference}</p>
                        <p><strong>Total Visitors:</strong> ${booking.total_visitors}</p>
                    </div>

                    <h3>What to Bring:</h3>
                    <ul>
                        <li>✅ Your QR code (attached below)</li>
                        <li>✅ Valid ID card</li>
                        <li>✅ This email on your phone</li>
                    </ul>

                    <h3>Park Information:</h3>
                    <ul>
                        <li>🕐 Opening Time: 8:00 AM</li>
                        <li>🕔 Closing Time: 6:00 PM</li>
                        <li>📍 Location: Thalawathugoda, Sri Lanka</li>
                        <li>🚗 Free parking available</li>
                    </ul>

                    <div style="text-align: center; margin: 30px 0;">
                        <img src="cid:qrcode" alt="QR Code" style="max-width: 200px; border: 2px solid #ff9800; padding: 10px; border-radius: 10px;">
                    </div>

                    <p style="text-align: center; color: #666;">
                        Have a wonderful visit! 🌳
                    </p>
                </div>
                
                <div class="footer">
                    <p><strong>Diyasaru Park</strong></p>
                    <p>See you tomorrow!</p>
                </div>
            </div>
        </body>
        </html>
        `;

        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: booking.email,
            subject: `⏰ Reminder: Your Diyasaru Park visit is tomorrow!`,
            html: reminderHTML,
            attachments: [
                {
                    filename: 'qrcode.png',
                    path: qrCodePath,
                    cid: 'qrcode'
                }
            ]
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✅ Reminder email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Error sending reminder:', error);
        return { success: false, error: error.message };
    }
};

// Send payment confirmation
const sendPaymentConfirmation = async (booking) => {
    try {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: booking.email,
            subject: `✅ Payment Confirmed - ${booking.booking_reference}`,
            html: `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: linear-gradient(135deg, #4caf50 0%, #2196f3 100%); color: white; padding: 30px; text-align: center; border-radius: 10px; }
                    .content { padding: 30px; background: #f9f9f9; margin-top: 20px; border-radius: 10px; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1 style="margin: 0;">✅ Payment Confirmed</h1>
                    </div>
                    <div class="content">
                        <h2>Hello ${booking.first_name}!</h2>
                        <p>Your payment of <strong>LKR ${parseFloat(booking.total_amount).toFixed(2)}</strong> has been successfully processed.</p>
                        <p><strong>Booking Reference:</strong> ${booking.booking_reference}</p>
                        <p>Your e-ticket has been confirmed and is ready to use.</p>
                        <p style="margin-top: 30px;">Thank you for choosing Diyasaru Park!</p>
                    </div>
                </div>
            </body>
            </html>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✅ Payment confirmation email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Error sending payment confirmation:', error);
        return { success: false, error: error.message };
    }
};

// Send cancellation email
const sendCancellationEmail = async (booking) => {
    try {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: booking.email,
            subject: `❌ Booking Cancelled - ${booking.booking_reference}`,
            html: `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: #f44336; color: white; padding: 30px; text-align: center; border-radius: 10px; }
                    .content { padding: 30px; background: #f9f9f9; margin-top: 20px; border-radius: 10px; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1 style="margin: 0;">Booking Cancelled</h1>
                    </div>
                    <div class="content">
                        <h2>Hello ${booking.first_name},</h2>
                        <p>Your booking <strong>${booking.booking_reference}</strong> has been cancelled as requested.</p>
                        <p><strong>Visit Date:</strong> ${booking.visit_date}</p>
                        <p><strong>Amount:</strong> LKR ${parseFloat(booking.total_amount).toFixed(2)}</p>
                        <p>If you paid online, your refund will be processed within 7-10 business days.</p>
                        <p style="margin-top: 30px;">We hope to see you again soon!</p>
                    </div>
                </div>
            </body>
            </html>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✅ Cancellation email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Error sending cancellation email:', error);
        return { success: false, error: error.message };
    }
};

module.exports = {
    sendBookingConfirmation,
    sendVisitReminder,
    sendPaymentConfirmation,
    sendCancellationEmail
};