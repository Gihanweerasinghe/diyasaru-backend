// backend/controllers/adminController.js
const db = require('../config/database');

// @desc    Get dashboard statistics
// @route   GET /api/admin/dashboard/stats
// @access  Private (Admin)
exports.getDashboardStats = async (req, res) => {
    try {
        // Today's bookings
        const [todayBookings] = await db.query(
            'SELECT COUNT(*) as count, SUM(total_amount) as revenue FROM bookings WHERE DATE(created_at) = CURDATE() AND payment_status = "paid"'
        );

        // Today's visitors
        const [todayVisitors] = await db.query(
            'SELECT SUM(total_visitors) as count FROM bookings WHERE visit_date = CURDATE() AND booking_status = "confirmed"'
        );

        // Total bookings this month
        const [monthBookings] = await db.query(
            'SELECT COUNT(*) as count, SUM(total_amount) as revenue FROM bookings WHERE MONTH(created_at) = MONTH(CURDATE()) AND YEAR(created_at) = YEAR(CURDATE()) AND payment_status = "paid"'
        );

        // Pending bookings
        const [pendingBookings] = await db.query(
            'SELECT COUNT(*) as count FROM bookings WHERE payment_status = "pending"'
        );

        // Upcoming visits today
        const [upcomingVisits] = await db.query(
            'SELECT COUNT(*) as count, SUM(total_visitors) as visitors FROM bookings WHERE visit_date = CURDATE() AND booking_status = "confirmed"'
        );

        res.json({
            success: true,
            data: {
                today: {
                    bookings: todayBookings[0].count || 0,
                    revenue: todayBookings[0].revenue || 0,
                    visitors: todayVisitors[0].count || 0
                },
                month: {
                    bookings: monthBookings[0].count || 0,
                    revenue: monthBookings[0].revenue || 0
                },
                pending: pendingBookings[0].count || 0,
                upcomingToday: {
                    bookings: upcomingVisits[0].count || 0,
                    visitors: upcomingVisits[0].visitors || 0
                }
            }
        });

    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching dashboard statistics',
            error: error.message
        });
    }
};

// @desc    Get all bookings
// @route   GET /api/admin/bookings
// @access  Private (Admin)
exports.getAllBookings = async (req, res) => {
    try {
        const { date, status, search, page = 1, limit = 20 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
            SELECT b.*, 
                   u.first_name, u.last_name, u.email, u.phone_number,
                   GROUP_CONCAT(CONCAT(tt.type_name, ' x', bi.quantity) SEPARATOR ', ') as ticket_summary
            FROM bookings b
            JOIN users u ON b.user_id = u.user_id
            LEFT JOIN booking_items bi ON b.booking_id = bi.booking_id
            LEFT JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
            WHERE 1=1
        `;

        const params = [];

        if (date) {
            query += ' AND b.visit_date = ?';
            params.push(date);
        }

        if (status) {
            query += ' AND b.booking_status = ?';
            params.push(status);
        }

        if (search) {
            query += ' AND (b.booking_reference LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ?)';
            const searchTerm = `%${search}%`;
            params.push(searchTerm, searchTerm, searchTerm, searchTerm);
        }

        query += ' GROUP BY b.booking_id ORDER BY b.created_at DESC LIMIT ? OFFSET ?';
        params.push(parseInt(limit), offset);

        const [bookings] = await db.query(query, params);

        // Get total count
        let countQuery = 'SELECT COUNT(DISTINCT b.booking_id) as total FROM bookings b JOIN users u ON b.user_id = u.user_id WHERE 1=1';
        const countParams = [];

        if (date) {
            countQuery += ' AND b.visit_date = ?';
            countParams.push(date);
        }

        if (status) {
            countQuery += ' AND b.booking_status = ?';
            countParams.push(status);
        }

        if (search) {
            countQuery += ' AND (b.booking_reference LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ?)';
            const searchTerm = `%${search}%`;
            countParams.push(searchTerm, searchTerm, searchTerm, searchTerm);
        }

        const [countResult] = await db.query(countQuery, countParams);

        res.json({
            success: true,
            data: bookings,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: countResult[0].total,
                totalPages: Math.ceil(countResult[0].total / limit)
            }
        });

    } catch (error) {
        console.error('Get all bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching bookings',
            error: error.message
        });
    }
};

// backend/controllers/adminController.js
// Replace the getTodayBookings function with this:

// @desc    Get today's bookings
// @route   GET /api/admin/bookings/today
// @access  Private (Admin)
exports.getTodayBookings = async (req, res) => {
    try {
        // Get all bookings where visit_date is today
        const [bookings] = await db.query(
            `SELECT b.*, 
                    u.first_name, u.last_name, u.email, u.phone_number,
                    GROUP_CONCAT(CONCAT(tt.type_name, ' x', bi.quantity) SEPARATOR ', ') as ticket_summary
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             LEFT JOIN booking_items bi ON b.booking_id = bi.booking_id
             LEFT JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE DATE(b.visit_date) = CURDATE()
             GROUP BY b.booking_id
             ORDER BY b.created_at DESC`
        );

        // Calculate stats
        const stats = {
            totalBookings: bookings.length,
            totalVisitors: bookings.reduce((sum, booking) => sum + (booking.total_visitors || 0), 0),
            totalRevenue: bookings
                .filter(b => b.payment_status === 'paid')
                .reduce((sum, booking) => sum + parseFloat(booking.total_amount || 0), 0),
            pendingPayments: bookings.filter(b => b.payment_status === 'pending').length
        };

        res.json({
            success: true,
            data: {
                bookings: bookings,
                stats: stats
            }
        });

    } catch (error) {
        console.error('Get today bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching today\'s bookings',
            error: error.message
        });
    }
};

// @desc    Verify QR code
// @route   POST /api/admin/verify-qr
// @access  Private (Admin/Staff)
exports.verifyQRCode = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        const { qrData } = req.body;
        const scannedBy = req.user.id;

        if (!qrData) {
            return res.status(400).json({
                success: false,
                message: 'QR code data is required'
            });
        }

        // Parse QR data
        let parsedData;
        try {
            parsedData = JSON.parse(qrData);
        } catch (e) {
            return res.status(400).json({
                success: false,
                message: 'Invalid QR code format'
            });
        }

        const { bookingId, reference } = parsedData;

        // Get booking details
        const [booking] = await connection.query(
            `SELECT b.*, u.first_name, u.last_name
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             WHERE b.booking_id = ? AND b.booking_reference = ?`,
            [bookingId, reference]
        );

        if (booking.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Invalid QR code',
                status: 'invalid'
            });
        }

        const bookingData = booking[0];

        // Check if already scanned today
        const [previousScans] = await connection.query(
            'SELECT * FROM ticket_scans WHERE booking_id = ? AND DATE(scan_time) = CURDATE()',
            [bookingId]
        );

        let scanStatus = 'valid';
        let message = 'Valid ticket';

        if (previousScans.length > 0) {
            scanStatus = 'duplicate';
            message = 'This ticket has already been scanned today';
        }

        if (bookingData.booking_status === 'cancelled') {
            scanStatus = 'invalid';
            message = 'This booking has been cancelled';
        }

        if (bookingData.visit_date !== new Date().toISOString().split('T')[0]) {
            scanStatus = 'expired';
            message = 'This ticket is not valid for today';
        }

        if (bookingData.payment_status !== 'paid') {
            scanStatus = 'invalid';
            message = 'Payment not completed';
        }

        // Record scan
        await connection.query(
            'INSERT INTO ticket_scans (booking_id, scanned_by, scan_status) VALUES (?, ?, ?)',
            [bookingId, scannedBy, scanStatus]
        );

        // Update booking status if valid scan
        if (scanStatus === 'valid') {
            await connection.query(
                'UPDATE bookings SET booking_status = ? WHERE booking_id = ?',
                ['completed', bookingId]
            );
        }

        await connection.commit();

        res.json({
            success: scanStatus === 'valid',
            message: message,
            status: scanStatus,
            data: {
                bookingReference: bookingData.booking_reference,
                customerName: `${bookingData.first_name} ${bookingData.last_name}`,
                visitDate: bookingData.visit_date,
                totalVisitors: bookingData.total_visitors,
                scanTime: new Date()
            }
        });

    } catch (error) {
        await connection.rollback();
        console.error('Verify QR error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying QR code',
            error: error.message
        });
    } finally {
        connection.release();
    }
};

// @desc    Get revenue report
// @route   GET /api/admin/reports/revenue
// @access  Private (Admin)
exports.getRevenueReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let query = `
            SELECT 
                DATE(created_at) as date,
                COUNT(*) as total_bookings,
                SUM(total_visitors) as total_visitors,
                SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END) as total_revenue,
                SUM(CASE WHEN payment_method = 'online' THEN total_amount ELSE 0 END) as online_revenue,
                SUM(CASE WHEN payment_method = 'counter' THEN total_amount ELSE 0 END) as counter_revenue
            FROM bookings
            WHERE 1=1
        `;

        const params = [];

        if (startDate && endDate) {
            query += ' AND DATE(created_at) BETWEEN ? AND ?';
            params.push(startDate, endDate);
        } else {
            query += ' AND MONTH(created_at) = MONTH(CURDATE()) AND YEAR(created_at) = YEAR(CURDATE())';
        }

        query += ' GROUP BY DATE(created_at) ORDER BY date DESC';

        const [report] = await db.query(query, params);

        // Calculate totals
        const totals = report.reduce((acc, row) => ({
            total_bookings: acc.total_bookings + row.total_bookings,
            total_visitors: acc.total_visitors + row.total_visitors,
            total_revenue: acc.total_revenue + parseFloat(row.total_revenue),
            online_revenue: acc.online_revenue + parseFloat(row.online_revenue),
            counter_revenue: acc.counter_revenue + parseFloat(row.counter_revenue)
        }), { total_bookings: 0, total_visitors: 0, total_revenue: 0, online_revenue: 0, counter_revenue: 0 });

        res.json({
            success: true,
            data: report,
            summary: totals
        });

    } catch (error) {
        console.error('Revenue report error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating revenue report',
            error: error.message
        });
    }
};

// @desc    Update capacity
// @route   PUT /api/admin/capacity/:date
// @access  Private (Admin)
exports.updateCapacity = async (req, res) => {
    try {
        const { date } = req.params;
        const { maxCapacity, isAvailable } = req.body;

        await db.query(
            `INSERT INTO park_capacity (date, max_capacity, current_bookings, is_available)
             VALUES (?, ?, 0, ?)
             ON DUPLICATE KEY UPDATE 
                max_capacity = ?,
                is_available = ?`,
            [date, maxCapacity, isAvailable, maxCapacity, isAvailable]
        );

        res.json({
            success: true,
            message: 'Capacity updated successfully'
        });

    } catch (error) {
        console.error('Update capacity error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating capacity',
            error: error.message
        });
    }
};