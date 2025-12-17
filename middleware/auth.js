// backend/middleware/auth.js
const jwt = require('jsonwebtoken');

// Middleware to verify JWT token
exports.protect = async (req, res, next) => {
    try {
        let token;

        // Check for token in Authorization header
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            token = req.headers.authorization.split(' ')[1];
        }

        // Check if token exists
        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Not authorized to access this route'
            });
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Add user info to request
        req.user = {
            id: decoded.id,
            email: decoded.email,
            userType: decoded.userType
        };

        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Not authorized to access this route',
            error: error.message
        });
    }
};

// Middleware to check if user is admin
exports.adminOnly = (req, res, next) => {
    if (req.user.userType !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin privileges required.'
        });
    }
    next();
};

// Middleware to check if user is staff or admin
exports.staffOnly = (req, res, next) => {
    if (!['admin', 'staff', 'super_admin', 'gate_keeper'].includes(req.user.userType)) {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Staff privileges required.'
        });
    }
    next();
};