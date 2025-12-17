// backend/utils/reminderScheduler.js
const cron = require('node-cron');
const db = require('../config/database');
const { sendVisitReminder } = require('./emailService');

// Run every day at 9 AM to send reminders for tomorrow's visits
const scheduleReminders = () => {
    // Schedule: '0 9 * * *' = Every day at 9:00 AM
    cron.schedule('0 9 * * *', async () => {
        console.log('🔔 Running reminder scheduler...');
        
        try {
            // Get bookings for tomorrow
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const tomorrowDate = tomorrow.toISOString().split('T')[0];

            const [bookings] = await db.query(
                `SELECT b.*, u.first_name, u.last_name, u.email, u.phone_number
                 FROM bookings b
                 JOIN users u ON b.user_id = u.user_id
                 WHERE b.visit_date = ? 
                 AND b.booking_status = 'confirmed'
                 AND b.payment_status = 'paid'`,
                [tomorrowDate]
            );

            console.log(`Found ${bookings.length} bookings for tomorrow`);

            // Send reminder for each booking
            for (const booking of bookings) {
                // Get booking items
                const [items] = await db.query(
                    `SELECT bi.*, tt.type_name
                     FROM booking_items bi
                     JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
                     WHERE bi.booking_id = ?`,
                    [booking.booking_id]
                );

                // Send reminder
                const result = await sendVisitReminder(booking, items);
                
                if (result.success) {
                    console.log(`✅ Reminder sent for booking ${booking.booking_reference}`);
                    
                    // Log notification
                    await db.query(
                        `INSERT INTO notifications (booking_id, user_id, notification_type, recipient, subject, message_body, status, sent_at)
                         VALUES (?, ?, 'email', ?, 'Visit Reminder', 'Reminder email sent', 'sent', NOW())`,
                        [booking.booking_id, booking.user_id, booking.email]
                    );
                } else {
                    console.error(`❌ Failed to send reminder for ${booking.booking_reference}`);
                }
            }

            console.log('✅ Reminder scheduler completed');
        } catch (error) {
            console.error('❌ Error in reminder scheduler:', error);
        }
    });

    console.log('✅ Reminder scheduler started (runs daily at 9 AM)');
};

// For testing - send reminders immediately for tomorrow's bookings
const sendTestReminders = async () => {
    console.log('📧 Sending test reminders...');
    
    try {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowDate = tomorrow.toISOString().split('T')[0];

        const [bookings] = await db.query(
            `SELECT b.*, u.first_name, u.last_name, u.email, u.phone_number
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             WHERE b.visit_date = ? 
             AND b.booking_status = 'confirmed'
             LIMIT 1`,
            [tomorrowDate]
        );

        if (bookings.length === 0) {
            console.log('No bookings found for tomorrow');
            return;
        }

        const booking = bookings[0];
        const [items] = await db.query(
            `SELECT bi.*, tt.type_name
             FROM booking_items bi
             JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE bi.booking_id = ?`,
            [booking.booking_id]
        );

        const result = await sendVisitReminder(booking, items);
        console.log('Test reminder result:', result);
    } catch (error) {
        console.error('Error sending test reminder:', error);
    }
};

module.exports = { scheduleReminders, sendTestReminders };