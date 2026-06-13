# Event map

Kajabi webhook payloads vary by account and configuration. This connector uses flexible field extraction and maps known event types into a canonical shape.

## Supported mappings

| Kajabi event | Canonical `event_type` | Primary meaning |
|--------------|------------------------|-----------------|
| `purchase` | `purchase` | First offer purchase / access granted |
| `payment_succeeded` | `payment_succeeded` | Successful payment incl. recurring |
| `order_created` | `order_created` | Order record created |
| `form_submission` | `form_submission` | Lead / intake signal |
| `tag_added` | `tag_added` | Segment or status tag applied |
| `tag_removed` | `tag_removed` | Tag removed from contact |

Unknown types: logged as warnings, counted under `unhandled:<type>`, no crash.

## Canonical output shape

```json
{
  "source": "kajabi",
  "event_type": "payment_succeeded",
  "source_event_id": "pay_456",
  "occurred_at": "2026-06-11T13:00:00.000Z",
  "contact": {
    "email_hash": "sha256-with-salt",
    "email_domain": "acme.org"
  },
  "commerce": {
    "offer_id": "off_99",
    "offer_title": "Monthly Membership",
    "order_id": "ord_1",
    "transaction_id": "pay_456",
    "amount_cents": 4900,
    "currency": "USD",
    "status": "succeeded"
  },
  "metadata": {
    "raw_type": "payment_succeeded",
    "mapper_version": "v1",
    "form_id": null,
    "form_title": null,
    "tag_name": null
  }
}
```

## Field extraction notes

| Canonical field | Kajabi source candidates |
|-----------------|-------------------------|
| `source_event_id` | `id`, `data.id`, `data.transaction_id`, `data.order_id` |
| `occurred_at` | `occurred_at`, `created_at`, `timestamp`, `data.created_at` |
| Contact email | `data.email`, `data.contact.email`, `data.member.email` |
| Offer | `data.offer_id`, `data.offer_title`, `data.offer_name` |
| Amount | `data.amount_cents`, `data.amount`, `data.total` (dollars → cents) |
| Form | `data.form_id`, `data.form_title` |
| Tag | `data.tag`, `data.tag_name` |

## Purchase vs payment_succeeded

Kajabi distinguishes:

- **purchase** — successful offer purchase / first payment
- **payment_succeeded** — later subscription or payment-plan charges, cart payments

Track both for complete revenue visibility.

## Redaction policy

- Raw emails → `email_hash` + `email_domain` only in canonical output
- Names omitted from connector snapshots by default (`omitNames: true`)
- Raw payloads never appear in `connector_sync/` files

## Mapper version

All events include `metadata.mapper_version: "v1"`. Bump when breaking mapping changes occur and re-process only if explicitly required.
