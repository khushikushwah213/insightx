class NLPEngine {
    constructor() {
        // Entities dictionary
        this.entityMap = {
            'p2p': { type: 'transaction_type', value: 'P2P' },
            'p2m': { type: 'transaction_type', value: 'P2M' },
            'bill': { type: 'transaction_type', value: 'Bill Payment' }, // generic
            'bill payment': { type: 'transaction_type', value: 'Bill Payment' },
            'recharge': { type: 'transaction_type', value: 'Recharge' },
            'android': { type: 'device_type', value: 'Android' },
            'ios': { type: 'device_type', value: 'iOS' },
            'web': { type: 'device_type', value: 'Web' },
            '3g': { type: 'network_type', value: '3G' },
            '4g': { type: 'network_type', value: '4G' },
            '5g': { type: 'network_type', value: '5G' },
            'wifi': { type: 'network_type', value: 'WiFi' },
            'weekend': { type: 'is_weekend', value: 1 },
            'retail': { type: 'merchant_category', value: 'Retail' },
            'food': { type: 'merchant_category', value: 'Food & Dining' },
            'dining': { type: 'merchant_category', value: 'Food & Dining' },
            'travel': { type: 'merchant_category', value: 'Travel' }
        };
    }

    process(query, history = []) {
        const lowerQuery = query.toLowerCase();

        const isFollowUp = lowerQuery.startsWith('and') || lowerQuery.startsWith('what about') || lowerQuery.startsWith('how about') || lowerQuery.startsWith('also') || query.length < 15;

        let instruction;
        if (isFollowUp && history.length > 0) {
            instruction = JSON.parse(JSON.stringify(history[history.length - 1]));
            // We'll update this existing instruction with new info
        } else {
            instruction = {
                intent: 'DESCRIPTIVE',
                metric: 'count', // default
                group_by: [],
                filters: {},
                time_scope: '',
                comparison: false
            };
        }

        // 1. Detect Filters (Entities)
        for (const [key, entity] of Object.entries(this.entityMap)) {
            if (lowerQuery.includes(key)) {
                instruction.filters[entity.type] = entity.value;
            }
        }

        // Special case for "high-value"
        if (lowerQuery.includes('high-value') || lowerQuery.includes('high value')) {
            instruction.filters['amount_inr'] = { gt: 8000 };
        }

        // 2. Detect Metric & Intent
        if (lowerQuery.includes('failure rate') || lowerQuery.includes('fails most') || lowerQuery.includes('fail rate')) {
            instruction.metric = 'failure_rate';
            instruction.intent = 'COMPARATIVE';
        } else if (lowerQuery.includes('average') || lowerQuery.includes('avg')) {
            instruction.metric = 'average';
        } else if (lowerQuery.includes('peak') || lowerQuery.includes('busiest')) {
            instruction.metric = 'count';
            instruction.intent = 'TREND'; // imply grouping by time
        } else if (lowerQuery.includes('most frequently') || lowerQuery.includes('most common') || lowerQuery.includes('highest volume')) {
            instruction.metric = 'count';
            instruction.intent = 'COMPARATIVE';
            instruction.comparison = true;
        } else if (lowerQuery.includes('%') || lowerQuery.includes('percentage') || lowerQuery.includes('percent')) {
            // "What % ... are flagged"
            if (lowerQuery.includes('flagged') || lowerQuery.includes('review') || lowerQuery.includes('fraud')) {
                instruction.metric = 'percentage_flagged';
            } else {
                instruction.metric = 'percentage';
            }
        }

        // 3. Detect Grouping
        if (lowerQuery.includes('transaction type')) instruction.group_by.push('transaction_type');
        else if (lowerQuery.includes('age group')) instruction.group_by.push('sender_age_group');
        else if (lowerQuery.includes('network')) instruction.group_by.push('network_type');
        else if (lowerQuery.includes('device')) instruction.group_by.push('device_type');
        else if (lowerQuery.includes('merchant')) instruction.group_by.push('merchant_category');
        else if (lowerQuery.includes('hour')) instruction.group_by.push('hour_of_day');
        else if (lowerQuery.includes('day')) instruction.group_by.push('day_of_week');

        // Contextual Implied Grouping
        // "Compare failure rates between Android and iOS" -> Group by device if device mentioned??
        // Actually if "Android and iOS" are mentioned, we are filtering for them? 
        // Or we want to group by device_type?
        // If the user says "between Android and iOS", strictly speaking it's a filter (only those 2) + group by device.
        if ((lowerQuery.includes('android') && lowerQuery.includes('ios')) || lowerQuery.includes('between device')) {
            instruction.group_by = ['device_type'];
            // Remove specific filters if we are grouping by that category to show all? 
            // Or keep them to show just those two. Let's keep them if we can support multiple values.
            // My simple filter supports single value.
            // For simplicity: If grouping by X, remove single filters for X
            delete instruction.filters['device_type'];
        }

        // "Peak transaction hours" -> Group by hour
        if (lowerQuery.includes('peak transaction hours')) {
            instruction.group_by = ['hour_of_day'];
        }

        // "Which transaction type..." -> Group by transaction_type
        if (lowerQuery.startsWith('which transaction type') || lowerQuery.includes('by transaction type')) {
            instruction.group_by = ['transaction_type'];
            delete instruction.filters['transaction_type'];
        }

        // "Which age group..."
        if (lowerQuery.startsWith('which age group')) {
            instruction.group_by = ['sender_age_group'];
        }

        // Fallback?

        return instruction;
    }
}

module.exports = NLPEngine;
