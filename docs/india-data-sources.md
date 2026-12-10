# India data: what each source permits

Recorded 2026-12-11, when the India series the API docs had promised were either
built or ruled out. Nothing here is a substitute for legal advice; it is what each
publisher's own terms say, with the link.

## GSTN / GST Council: used

Gross GST revenue for the month, published on the first of the following month.
Public government data, no redistribution restriction found.
Stored as `IN_GST_COLLECTIONS_INR_CR` (INR crore), one row per month, each row
carrying the release it came from.

## S&P Global PMI: not ingested

India Manufacturing PMI is produced by S&P Global under licence; the index is
proprietary and redistribution requires a licence. The site must not publish it,
and must not publish a free series under a PMI label.
Free substitute: MoSPI Index of Industrial Production, manufacturing
(`IN_IIP_YOY` already exists, monthly, official). It is a production index, not a
purchasing managers' survey, and any label must say so.

## RBI: used for the credit series

The series the docs called `india_cd_ratio` is the **credit-deposit ratio** from
RBI, not BIS credit-to-GDP. RBI publishes bank credit and aggregate deposits
fortnightly and the ratio in DBIE. Public data, no redistribution restriction.
Still to ingest: levels of bank credit and aggregate deposits so the ratio can be
computed and shown with its inputs.

## BIS credit-to-GDP: permitted, but a different series

BIS "Terms of permitted use of BIS statistics"
(https://www.bis.org/about/legal/permitted-use-statistics) allow use provided the
BIS is cited as the source, no endorsement is implied, and, for a commercial
product, inclusion does not result in any additional charge to subscribers. So
BIS credit-to-GDP can be stored with the BIS named on the card, provided the
subscription price is not attributable to that data. It is not one of the series
the docs promised, so nothing depends on it.
