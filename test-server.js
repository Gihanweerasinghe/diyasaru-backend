// backend/test-server.js
// Run this to test if your backend is properly set up

const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';

async function testBackend() {
    console.log('🧪 Testing Diyasaru Park Backend...\n');

    try {
        // Test 1: Server health check
        console.log('✓ Test 1: Server Health Check');
        const health = await axios.get('http://localhost:5000/health');
        console.log('  Status:', health.data.status);
        console.log('  ✅ Server is running!\n');

        // Test 2: Get ticket types
        console.log('✓ Test 2: Get Ticket Types');
        const tickets = await axios.get(`${BASE_URL}/tickets/types`);
        console.log(`  Found ${tickets.data.count} ticket types`);
        console.log('  ✅ Ticket types loaded!\n');

        // Test 3: Get available dates
        console.log('✓ Test 3: Get Available Dates');
        const dates = await axios.get(`${BASE_URL}/tickets/available-dates`);
        console.log(`  Found ${dates.data.count} available dates`);
        console.log('  ✅ Available dates loaded!\n');

        // Test 4: Register a test user
        console.log('✓ Test 4: User Registration');
        try {
            const register = await axios.post(`${BASE_URL}/auth/register`, {
                email: 'test@diyasaru.com',
                password: 'Test123!',
                firstName: 'Test',
                lastName: 'User',
                phoneNumber: '0771234567',
                userType: 'local'
            });
            console.log('  User registered:', register.data.user.email);
            console.log('  ✅ Registration works!\n');
        } catch (error) {
            if (error.response && error.response.status === 400) {
                console.log('  User already exists (this is OK)');
                console.log('  ✅ Registration endpoint works!\n');
            } else {
                throw error;
            }
        }

        // Test 5: Login
        console.log('✓ Test 5: User Login');
        const login = await axios.post(`${BASE_URL}/auth/login`, {
            email: 'test@diyasaru.com',
            password: 'Test123!'
        });
        console.log('  Login successful:', login.data.user.email);
        console.log('  Token received:', login.data.token.substring(0, 20) + '...');
        console.log('  ✅ Login works!\n');

        console.log('🎉 ALL TESTS PASSED! Your backend is ready!\n');
        console.log('Next steps:');
        console.log('1. Start building your frontend');
        console.log('2. Test the booking flow');
        console.log('3. Set up payment gateway\n');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.response) {
            console.error('   Response:', error.response.data);
        }
        console.log('\nMake sure:');
        console.log('1. Server is running (npm run dev)');
        console.log('2. Database is connected');
        console.log('3. All tables are created\n');
    }
}

// Run tests
testBackend();