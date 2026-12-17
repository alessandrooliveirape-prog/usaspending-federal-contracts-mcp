# USAspending Federal Contracts & Grants Intelligence (MCP Ready)

Extract structured **US Federal Contracts, Grants, Loans, and Direct Payments** directly from the official **USAspending.gov API v2** — fast, keyless, zero-proxy, and sorted by award size.

Built for **GovCon sales teams**, **B2B defense & IT contractors**, **grant researchers**, **market intelligence analysts**, and **AI agents (MCP)**.

## Why use this Actor?

- **4 Federal Spending Categories**: Switch between `contracts`, `grants`, `loans`, and `direct_payments` in one unified schema.
- **Official Federal JSON API**: Direct `POST` queries to `api.usaspending.gov` with zero proxy cost, zero HTML breakage, and sub-3-second runs.
- **Direct Permalinks**: Every record includes its exact `awardUrl` (`https://www.usaspending.gov/award/<generated_internal_id>`).
- **MCP & Automation Ready**: Normalized USD numbers, ISO dates, agency hierarchy, and clean descriptions for LLMs, n8n, Make, Zapier, and BI pipelines.

## Use Cases

- **GovCon Competitive Intelligence**: Track which prime contractors are winning the largest Department of Defense, HHS, or NASA contracts right now.
- **B2B Subcontracting Lead Gen**: Find newly funded prime recipients by keyword (e.g., `cybersecurity`, `cloud`, `construction`) and state (`VA`, `TX`, `CA`).
- **Grant & Research Monitoring**: Pull top federal grants by agency and dollar threshold.
- **AI Agent Tooling (MCP)**: Give autonomous research and sales agents instant access to live US federal spending data.

## Input Parameters

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `awardGroup` | string | `contracts` | `contracts`, `grants`, `loans`, or `direct_payments` |
| `searchQuery` | string | `""` | Optional keyword filter (e.g., `cybersecurity`, `AI`, `logistics`) |
| `agencyName` | string | `""` | Optional exact toptier US agency name (e.g., `Department of Defense`) |
| `state` | string | `""` | Optional 2-letter US state code for Place of Performance |
| `minAmount` | integer | — | Optional minimum obligated amount in USD |
| `dateFrom` | string | 90 days ago | Start date (`YYYY-MM-DD`, `action_date`) |
| `dateTo` | string | today | End date (`YYYY-MM-DD`, `action_date`) |
| `maxItems` | integer | `50` | Maximum awards to extract (`1` to `5000`) |

## Sample Output

```json
{
  "awardGroup": "contracts",
  "awardId": "W912DY26F0012",
  "recipientName": "EXAMPLE DEFENSE SYSTEMS INC",
  "awardAmountUsd": 14850000,
  "awardingAgency": "Department of Defense",
  "awardingSubAgency": "Department of the Army",
  "startDate": "2026-10-01",
  "endDate": "2028-09-30",
  "location": "VA, USA",
  "description": "ENTERPRISE CYBERSECURITY OPERATIONS AND ZERO-TRUST CLOUD MIGRATION SUPPORT",
  "awardUrl": "https://www.usaspending.gov/award/CONT_AWD_W912DY26F0012",
  "scrapedAt": "2026-12-17T07:00:00.000Z"
}
```

## Pricing & Data Source

Uses **Pay-Per-Event (PPE)** pricing so you only pay for the exact federal awards delivered. Data is retrieved live from the public US Treasury **USAspending.gov** API (`https://api.usaspending.gov`). This Actor is an independent tool and is not affiliated with the US Government.
