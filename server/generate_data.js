const fs = require('fs');
const path = require('path');

const TOTAL_RECORDS = 250000;
const OUTPUT_FILE = path.join(__dirname, '../data/transactions.csv');

// Constants
const TRANSACTION_TYPES = ['P2P', 'P2M', 'Bill Payment', 'Recharge'];
const MERCHANT_CATEGORIES = ['Retail', 'Food & Dining', 'Travel', 'Utilities', 'Entertainment', 'Healthcare', 'Electronics'];
const STATES = ['Maharashtra', 'Karnataka', 'Delhi', 'Uttar Pradesh', 'Tamil Nadu', 'Telangana', 'West Bengal', 'Gujarat', 'Rajasthan', 'Madhya Pradesh'];
const BANKS = ['HDFC', 'SBI', 'ICICI', 'Axis', 'Kotak', 'Punjab National Bank', 'Bank of Baroda'];
const DEVICES = ['Android', 'iOS', 'Web'];
const NETWORKS = ['4G', '5G', 'WiFi', '3G'];
const AGE_GROUPS = ['18-25', '26-35', '36-45', '46-55', '56+'];

// Helper to get random item
const getRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];
const getWeightedRandom = (items, weights) => {
    let total = weights.reduce((a, b) => a + b, 0);
    let random = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
        if (random < weights[i]) return items[i];
        random -= weights[i];
    }
    return items[0];
};

const writeStream = fs.createWriteStream(OUTPUT_FILE);

// Write Header
writeStream.write(
    'transaction_id,timestamp,transaction_type,merchant_category,amount_inr,transaction_status,sender_age_group,receiver_age_group,sender_state,sender_bank,receiver_bank,device_type,network_type,fraud_flag,hour_of_day,day_of_week,is_weekend\n'
);

console.log('Generating 250,000 transactions...');

for (let i = 0; i < TOTAL_RECORDS; i++) {
    const id = `TXN-${Math.floor(Math.random() * 1000000000)}`;

    // Time generation (random over last 30 days)
    const date = new Date(Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000));
    const timestamp = date.toISOString();
    const hour = date.getHours();
    const day = date.getDay(); // 0 is Sunday
    const isWeekend = (day === 0 || day === 6) ? 1 : 0;
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = days[day];

    // Transaction Details
    const type = getWeightedRandom(TRANSACTION_TYPES, [0.4, 0.3, 0.2, 0.1]); // P2P defined as most common

    let merchant = '';
    let receiverAge = '';

    if (type === 'P2P') {
        merchant = '';
        receiverAge = getWeightedRandom(AGE_GROUPS, [0.3, 0.3, 0.2, 0.1, 0.1]);
    } else {
        merchant = getRandom(MERCHANT_CATEGORIES);
        receiverAge = '';
    }

    const amount = Math.floor(Math.random() * 10000) + 1; // 1 to 10000 INR

    // Status Logic: Higher failure on weekends or specific networks if we want patterns?
    // Let's keep it mostly random but slightly correlated for "insight" potential
    // e.g. 3G has higher fail rate
    const network = getWeightedRandom(NETWORKS, [0.4, 0.3, 0.25, 0.05]);
    let failRate = 0.05;
    if (network === '3G') failRate = 0.15;
    if (isWeekend) failRate += 0.02;

    const status = Math.random() < failRate ? 'FAILED' : 'SUCCESS';

    const senderAge = getWeightedRandom(AGE_GROUPS, [0.35, 0.35, 0.15, 0.1, 0.05]);
    const sState = getRandom(STATES);
    const sBank = getRandom(BANKS);
    const rBank = getRandom(BANKS);

    const device = getWeightedRandom(DEVICES, [0.7, 0.25, 0.05]); // Android dominant

    // Fraud Flag: Higher for high amounts or specific conditions
    let fraud = 0;
    if (amount > 8000 && Math.random() < 0.1) fraud = 1; // 10% chance if high value
    if (status === 'FAILED' && Math.random() < 0.05) fraud = 1;
    // ensure base rate
    if (Math.random() < 0.001) fraud = 1;

    const row = [
        id, timestamp, type, merchant, amount, status,
        senderAge, receiverAge, sState, sBank, rBank,
        device, network, fraud, hour, dayName, isWeekend
    ].join(',');

    writeStream.write(row + '\n');
}

writeStream.end();

writeStream.on('finish', () => {
    console.log(`Successfully generated ${TOTAL_RECORDS} records in ${OUTPUT_FILE}`);
});
