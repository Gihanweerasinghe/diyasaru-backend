// backend/server.js
const { scheduleReminders } = require('./utils/reminderScheduler');
const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Import database connection
require('./config/database');

const app = express();

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files (QR codes, uploads)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/payment', require('./routes/paymentRoutes'));
app.use('/api/tickets', require('./routes/ticketRoutes'));

// Start reminder scheduler
if (process.env.NODE_ENV === 'production') {
    scheduleReminders();
}

// Root route
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Diyasaru Park E-Ticketing API',
        version: '1.0.0',
        endpoints: {
            auth: '/api/auth',
            bookings: '/api/bookings',
            admin: '/api/admin',
            payment: '/api/payment',
            tickets: '/api/tickets'
        }
    });
});

// Health check route
app.get('/health', (req, res) => {
    res.json({
        success: true,
        status: 'running',
        timestamp: new Date().toISOString()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});

// Test email route (remove in production)
app.get('/test-email', async (req, res) => {
    const { sendBookingConfirmation } = require('./utils/emailService');
    const db = require('./config/database');
    
    try {
        // Get latest booking
        const [bookings] = await db.query(
            `SELECT b.*, u.first_name, u.last_name, u.email, u.phone_number
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             ORDER BY b.created_at DESC
             LIMIT 1`
        );
        
        if (bookings.length === 0) {
            return res.json({ message: 'No bookings found' });
        }
        
        const booking = bookings[0];
        const [items] = await db.query(
            `SELECT bi.*, tt.type_name
             FROM booking_items bi
             JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE bi.booking_id = ?`,
            [booking.booking_id]
        );
        
        const result = await sendBookingConfirmation(booking, items);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    
    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.stack : {}
    });
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════╗
║   🎫 Diyasaru Park E-Ticketing System       ║
║   Server running on port ${PORT}                ║
║   Environment: ${process.env.NODE_ENV || 'development'}                   ║
║   URL: http://localhost:${PORT}                  ║
╚═══════════════════════════════════════════════╝
    `);
});