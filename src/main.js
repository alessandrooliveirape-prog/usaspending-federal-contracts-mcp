import { Actor, log } from 'apify';

const API_URL = 'https://api.usaspending.gov/api/v2/search/spending_by_award/';

const AWARD_GROUPS = {
    contracts: ['A', 'B', 'C', 'D'],
    grants: ['02', '03', '04', '05'],
    loans: ['07', '08'],
    direct_payments: ['06', '10'],
};

const REQUEST_FIELDS = [
    'Award ID',
    'Recipient Name',
    'Description',
    'Start Date',
    'End Date',
    'Award Amount',
    'Awarding Agency',
    'Awarding Sub Agency',
    'Funding Agency',
    'Place of Performance State Code',
    'Place of Performance Country Code',
];

function cleanText(value, maxLen = 0) {
    if (value === null || value === undefined) return '';
    const cleaned = String(value).replace(/\s+/g, ' ').trim();
    if (maxLen > 0 && cleaned.length > maxLen) {
        return `${cleaned.slice(0, maxLen - 1).trim()}…`;
    }
    return cleaned;
}

function isoDateDaysAgo(days) {
    const d = new Date(Date.now() - days * 86400 * 1000);
    return d.toISOString().slice(0, 10);
}

function isValidIsoDate(s) {
    return /^\d{4}-\d{2}-\d{2}$/.test(cleanText(s));
}

async function postJsonWithRetry(url, body, maxRetries = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'User-Agent': 'b2bdataforge-usaspending-actor/0.1 (+https://apify.com/b2bdataforge)',
                },
                body: JSON.stringify(body),
            });

            if (response.status === 429 || response.status >= 500) {
                const waitMs = 1000 * attempt * attempt;
                log.warning(`USAspending returned HTTP ${response.status}. Retrying in ${waitMs}ms (${attempt}/${maxRetries}).`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }

            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`USAspending HTTP ${response.status}: ${text.slice(0, 400)}`);
            }

            return await response.json();
        } catch (err) {
            lastError = err;
            if (attempt < maxRetries) {
                const waitMs = 800 * attempt;
                log.warning(`Request error (${attempt}/${maxRetries}): ${err.message}. Retrying in ${waitMs}ms.`);
                await new Promise((r) => setTimeout(r, waitMs));
            }
        }
    }
    throw lastError || new Error('Failed to query USAspending API after retries.');
}

await Actor.init();

const startedAt = Date.now();
const input = (await Actor.getInput()) || {};

const awardGroup = AWARD_GROUPS[input.awardGroup] ? input.awardGroup : 'contracts';
const awardTypeCodes = AWARD_GROUPS[awardGroup];
const maxItems = Math.min(Math.max(Number(input.maxItems) || 50, 1), 5000);
const searchQuery = cleanText(input.searchQuery);
const agencyName = cleanText(input.agencyName);
const stateCode = cleanText(input.state).toUpperCase();
const minAmount = Number.isFinite(Number(input.minAmount)) && Number(input.minAmount) > 0 ? Number(input.minAmount) : null;

const endDate = isValidIsoDate(input.dateTo) ? cleanText(input.dateTo) : isoDateDaysAgo(0);
const startDate = isValidIsoDate(input.dateFrom) ? cleanText(input.dateFrom) : isoDateDaysAgo(90);

const filters = {
    award_type_codes: awardTypeCodes,
    time_period: [
        {
            start_date: startDate,
            end_date: endDate,
            date_type: 'action_date',
        },
    ],
};

if (searchQuery) {
    filters.keywords = [searchQuery];
}
if (agencyName) {
    filters.agencies = [
        {
            type: 'awarding',
            tier: 'toptier',
            name: agencyName,
        },
    ];
}
if (/^[A-Z]{2}$/.test(stateCode)) {
    filters.place_of_performance_locations = [
        {
            country: 'USA',
            state: stateCode,
        },
    ];
}
if (minAmount !== null) {
    filters.award_amounts = [{ lower_bound: minAmount }];
}

log.info('Starting USAspending federal awards extraction.', {
    awardGroup,
    maxItems,
    startDate,
    endDate,
    searchQuery: searchQuery || null,
    agencyName: agencyName || null,
    stateCode: stateCode || null,
    minAmount,
});

let page = 1;
let totalSaved = 0;
let requestsMade = 0;
let hasNext = true;
const seenInternalIds = new Set();

while (totalSaved < maxItems && hasNext && page <= 100) {
    const remaining = maxItems - totalSaved;
    const limit = Math.min(100, remaining);

    const payload = {
        fields: REQUEST_FIELDS,
        filters,
        limit,
        page,
        sort: 'Award Amount',
        order: 'desc',
        subawards: false,
    };

    requestsMade += 1;
    const data = await postJsonWithRetry(API_URL, payload);
    const results = Array.isArray(data?.results) ? data.results : [];
    hasNext = Boolean(data?.page_metadata?.hasNext);

    if (results.length === 0) {
        break;
    }

    const batch = [];
    for (const row of results) {
        if (totalSaved + batch.length >= maxItems) break;

        const internalId = cleanText(row.generated_internal_id);
        const dedupKey = internalId || `${cleanText(row['Award ID'])}:${cleanText(row['Recipient Name'])}:${row['Award Amount']}`;
        if (seenInternalIds.has(dedupKey)) continue;
        seenInternalIds.add(dedupKey);

        const popState = cleanText(row['Place of Performance State Code']);
        const popCountry = cleanText(row['Place of Performance Country Code']);
        const location = [popState, popCountry].filter(Boolean).join(', ') || 'United States';
        const amount = Number(row['Award Amount']);

        batch.push({
            awardGroup,
            awardId: cleanText(row['Award ID']) || 'N/A',
            recipientName: cleanText(row['Recipient Name']) || 'Unknown Recipient',
            awardAmountUsd: Number.isFinite(amount) ? amount : 0,
            awardingAgency: cleanText(row['Awarding Agency']) || 'US Federal Government',
            awardingSubAgency: cleanText(row['Awarding Sub Agency']) || cleanText(row['Awarding Agency']) || 'N/A',
            fundingAgency: cleanText(row['Funding Agency']) || null,
            startDate: cleanText(row['Start Date']) || startDate,
            endDate: cleanText(row['End Date']) || null,
            location,
            state: popState || null,
            country: popCountry || null,
            description: cleanText(row['Description'], 500) || 'Federal award record',
            awardUrl: internalId
                ? `https://www.usaspending.gov/award/${encodeURIComponent(internalId)}`
                : 'https://www.usaspending.gov/search',
            generatedInternalId: internalId || null,
            scrapedAt: new Date().toISOString(),
        });
    }

    if (batch.length > 0) {
        await Actor.pushData(batch);
        totalSaved += batch.length;
    }

    page += 1;
}

const metrics = {
    awardGroup,
    itemsSaved: totalSaved,
    requestsMade,
    durationMs: Date.now() - startedAt,
    dateWindow: { startDate, endDate },
    filtersApplied: {
        searchQuery: searchQuery || null,
        agencyName: agencyName || null,
        state: stateCode || null,
        minAmount,
    },
};

await Actor.setValue('RUN_METRICS', metrics);
log.info('USAspending extraction completed.', metrics);

await Actor.exit();
