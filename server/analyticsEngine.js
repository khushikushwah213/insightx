// simple analytics engine

class AnalyticsEngine {
    constructor(data) {
        this.data = data;
    }

    execute(instruction) {
        let filteredData = this.data;

        // 1. Filter
        if (instruction.filters) {
            for (const [key, value] of Object.entries(instruction.filters)) {
                filteredData = filteredData.filter(row => {
                    // specific handling for loose matching or exact matching
                    // Data is strings mostly
                    if (key === 'is_weekend' || key === 'fraud_flag') {
                        return parseInt(row[key]) == value;
                    }
                    if (key === 'amount_inr') {
                        // value might be object {gt: 1000} or just value
                        if (typeof value === 'object') {
                            let match = true;
                            if (value.gt) match = match && parseInt(row.amount_inr) > value.gt;
                            if (value.lt) match = match && parseInt(row.amount_inr) < value.lt;
                            return match;
                        }
                    }
                    return row[key] === value;
                });
            }
        }

        // 2. Group By
        let groups = {};
        if (instruction.group_by && instruction.group_by.length > 0) {
            const groupKey = instruction.group_by[0]; // Support single level for now
            // Grouping
            filteredData.forEach(row => {
                const k = row[groupKey] || 'Unknown';
                if (!groups[k]) groups[k] = [];
                groups[k].push(row);
            });
        } else {
            groups['All'] = filteredData;
        }

        // 3. Calculate Metric
        const results = [];
        for (const [groupName, rows] of Object.entries(groups)) {
            let value = 0;

            switch (instruction.metric) {
                case 'count':
                    value = rows.length;
                    break;
                case 'average':
                    const sum = rows.reduce((s, r) => s + parseFloat(r.amount_inr), 0);
                    value = rows.length ? (sum / rows.length).toFixed(2) : 0;
                    break;
                case 'percentage':
                    // Usually percentage of total? Or percentage matching a condition?
                    // "What % of high-value transactions are flagged?"
                    // This implies the filter was "high value", and we check % flagged.
                    // Or "percentage" of specific sub-condition.
                    // Let's assume the instruction implies a subset calculation if 'percentage' is metric?
                    // Actually, usually it's "percentage of X that are Y".
                    // The instruction generator should probably handle this by filtering for X, then we count Y?
                    // Let's look at the prompt: "What percentage of high-value transactions are flagged for review?"
                    // Filter: amount > X. Metric: percentage (of what? flagged).
                    // We might need a target for percentage.
                    // For now, let's assume 'percentage' metric usually refers to 'fraud_flag' or 'success' if context implies, 
                    // OR the NLP engine handles it. 
                    // Let's generalize: If metric is 'percentage_flagged', we do it.
                    // Or if metric is 'failure_rate', we do headers.
                    break;
                case 'failure_rate':
                    const failed = rows.filter(r => r.transaction_status === 'FAILED').length;
                    value = rows.length ? ((failed / rows.length) * 100).toFixed(2) : 0;
                    break;
                case 'percentage_flagged':
                    const flagged = rows.filter(r => parseInt(r.fraud_flag) === 1).length;
                    value = rows.length ? ((flagged / rows.length) * 100).toFixed(2) : 0;
                    break;
                default:
                    value = rows.length;
            }

            results.push({ name: groupName, value: parseFloat(value), count: rows.length });
        }

        // 4. Sort
        if (instruction.comparison || instruction.intent === 'COMPARATIVE') {
            results.sort((a, b) => b.value - a.value);
        }

        return {
            summary: results,
            total_analyzed: filteredData.length
        };
    }
    getGlobalStats() {
        const total = this.data.length;
        const failed = this.data.filter(r => r.transaction_status === 'FAILED').length;
        const flagged = this.data.filter(r => parseInt(r.fraud_flag) === 1).length;
        const sum = this.data.reduce((s, r) => s + parseFloat(r.amount_inr), 0);

        return {
            total_volume: total,
            avg_transaction_value: total ? (sum / total).toFixed(0) : 0,
            failure_rate: total ? ((failed / total) * 100).toFixed(2) : 0,
            fraud_percentage: total ? ((flagged / total) * 100).toFixed(2) : 0
        };
    }
}

module.exports = AnalyticsEngine;
