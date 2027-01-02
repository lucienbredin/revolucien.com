# Page view analytics

revolucien.com records anonymous HTML page views on the server. Pages stay free of JavaScript, cookies, and third-party requests. The Worker writes one Analytics Engine data point per successful HTML response and stores no IP address, full User-Agent, or visitor identifier.

Dataset: `revolucien_pageviews`  
Binding: `PAGEVIEWS`  
Retention: three months

Analytics Engine samples high-volume indexes. Count views with `SUM(_sample_interval)`, never `COUNT()`.

## Schema

| Field | Meaning |
| --- | --- |
| `index1` | Request path, used as the sampling key |
| `blob1` | Path |
| `blob2` | Referrer host only. Empty when the Referer is missing, invalid, or same-site (`revolucien.com` or `lucienbredin.com`) |
| `blob3` | Country from `request.cf.country` |
| `blob4` | Device class: `mobile`, `desktop`, or `tablet` |
| `blob5` | Browser family: `chrome`, `safari`, `firefox`, `edge`, `opera`, or `other` |
| `blob6` | `utm_source` query value, or empty |
| `blob7` | `bot` or `human` |
| `double1` | `1` (count) |
| `timestamp` | Event time, filled in by Analytics Engine |

A view is recorded only for `GET` requests that return status `200` with a `text/html` content type. Redirects, 404 pages, CSS, images, RSS, and other non-HTML files are not counted.

Bots are recorded with `blob7 = 'bot'` rather than dropped. Detection uses Cloudflare `verifiedBotCategory` and `botManagement.verifiedBot` when the plan provides them, a User-Agent match for crawlers and automation tools, and missing User-Agent or `Accept-Language` as bot signals.

## Querying

Create an API token with **Account | Account Analytics | Read**, then:

```bash
curl "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/analytics_engine/sql" \
  --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  --data @- <<'SQL'
SELECT
  toStartOfDay(timestamp) AS day,
  SUM(_sample_interval) AS views
FROM revolucien_pageviews
WHERE timestamp > NOW() - INTERVAL '30' DAY
  AND blob7 = 'human'
GROUP BY day
ORDER BY day
SQL
```

### Human page views per day (last 30 days)

```sql
SELECT
  toStartOfDay(timestamp) AS day,
  SUM(_sample_interval) AS views
FROM revolucien_pageviews
WHERE timestamp > NOW() - INTERVAL '30' DAY
  AND blob7 = 'human'
GROUP BY day
ORDER BY day
```

### Top pages (last 30 days)

```sql
SELECT
  blob1 AS path,
  SUM(_sample_interval) AS views
FROM revolucien_pageviews
WHERE timestamp > NOW() - INTERVAL '30' DAY
  AND blob7 = 'human'
GROUP BY path
ORDER BY views DESC
LIMIT 20
```

### Top referrers (last 30 days)

```sql
SELECT
  blob2 AS referrer,
  SUM(_sample_interval) AS views
FROM revolucien_pageviews
WHERE timestamp > NOW() - INTERVAL '30' DAY
  AND blob7 = 'human'
  AND blob2 != ''
GROUP BY referrer
ORDER BY views DESC
LIMIT 20
```

### Countries (last 30 days)

```sql
SELECT
  blob3 AS country,
  SUM(_sample_interval) AS views
FROM revolucien_pageviews
WHERE timestamp > NOW() - INTERVAL '30' DAY
  AND blob7 = 'human'
GROUP BY country
ORDER BY views DESC
```

## Dashboard

Workers Analytics Engine datasets are created automatically the first time the Worker writes a data point. No extra dataset needs to be created by hand. The account can already query the Analytics Engine SQL API. After the first production page view, `revolucien_pageviews` appears in those queries.
