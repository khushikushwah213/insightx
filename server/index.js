const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

const NLPEngine = require('./nlpEngine');
const AnalyticsEngine = require('./analyticsEngine');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());

let transactions = [];
const dataPath = path.join(__dirname, '../data/transactions.csv');

console.log('Loading dataset...');
fs.createReadStream(dataPath)
    .pipe(csv())
    .on('data', (row) => transaction_in_memory(row))
    .on('end', () => {
        console.log(`Dataset loaded. ${transactions.length} records.`);
        startServer();
    });

function transaction_in_memory(row) {
    // Basic type conversion for optimized properties if needed
    // Keeping strings is safer for now, handled in engine
    transactions.push(row);
}

function startServer() {
    const nlp = new NLPEngine();
    const analytics = new AnalyticsEngine(transactions);

    app.post('/api/chat', (req, res) => {
        const { query, history } = req.body;

        try {
            // 1. NLP
            console.log(`Received Query: ${query}`);
            const instruction = nlp.process(query, history);
            console.log('Instruction:', JSON.stringify(instruction));

            // 2. Analytics
            const result = analytics.execute(instruction);

            // 3. Explainability (Template Generation)
            const response = generateNaturalResponse(query, instruction, result);

            res.json({
                instruction,
                data: result,
                response: response
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    });

    app.get('/api/stats', (req, res) => {
        try {
            const stats = analytics.getGlobalStats();
            res.json(stats);
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    });

    app.listen(PORT, () => {
        console.log(`InsightX Server running on http://localhost:${PORT}`);
    });
}

function generateNaturalResponse(query, instruction, result) {
    const { summary } = result;
    if (!summary || summary.length === 0) return "No data found matching your specific criteria.";

    // Sort finding the top
    const sorted = [...summary].sort((a, b) => b.value - a.value);
    const top = sorted[0];
    const bottom = sorted[sorted.length - 1];

    let answer = "";
    let stats = "";
    let insight = "";
    let explanation = "Analysis based on 250k transaction dataset.";
    let recommendation = "";

    const metricName = instruction.metric.replace('_', ' ');

    // Construct Answer
    if (instruction.comparison || summary.length > 1) {
        answer = `${top.name} has the highest ${metricName} at ${top.value}${getUnit(instruction.metric)}.`;
        insight = `There is a significant variance between ${top.name} and ${bottom.name} (${(top.value - bottom.value).toFixed(2)}${getUnit(instruction.metric)} difference).`;
    } else {
        answer = `The ${metricName} for the selected criteria is ${top.value}${getUnit(instruction.metric)}.`;
        insight = "Performance is within expected operational ranges.";
    }

    // specific intent tweaks
    if (instruction.metric === 'failure_rate') {
        recommendation = `Investigate root causes for ${top.name} failures. Consider optimizing routing or vendor partners.`;
        if (top.value > 10) explanation += " Failure rates above 10% are critical.";
    } else if (instruction.metric === 'percentage_flagged') {
        recommendation = `Review risk rules for ${top.name}. High flag rates may indicate false positives or targeted attacks.`;
        answer = `${top.name} has the highest flag rate at ${top.value}%.`;
    }

    // Stats
    stats = summary.slice(0, 3).map(s => `- ${s.name}: ${s.value}${getUnit(instruction.metric)}`).join('\n');

    return `
Answer: ${answer}

Key Statistics:
${stats}

Insight: ${insight}

Explanation: ${explanation}

Recommendation: ${recommendation || "Monitor for weekly trends."}
    `.trim();
}

function getUnit(metric) {
    if (metric.includes('rate') || metric.includes('percentage')) return '%';
    if (metric === 'average') return ' INR';
    return '';
}
