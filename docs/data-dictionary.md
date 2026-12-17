# Data dictionary

This describes the current persisted domain records and their important
fields, not every request, response, or temporary UI type. For product
terminology, see the [project glossary](glossary.md). The linked source is
authoritative for validation and can change independently of this summary.
These descriptions do not establish that production services are provisioned
or verified.

## Reading the tables

- `?` means a property may be absent; `| null` means it is present in the
  modeled shape but can have no value. `[]` is an array, and an empty array
  is distinct from `null`. Do not infer a confirmed absence from an unknown
  value. Whether an empty array means a confirmed absence depends on the
  field and the available evidence.
- Domain objects use `id`; the corresponding MongoDB documents use `_id`.
  IDs are strings, not display names. `shopId` on a location refers to its
  shop, not to that location.
- A field described as *public* is eligible for the public projection from
  a published snapshot. It does not expose a draft or guarantee that a
  public page has refreshed. Other fields and private records are not part
  of that projection.
- Date-only strings use `YYYY-MM-DD`; timestamp strings and MongoDB `Date`
  values are different representations. Check each record below rather
  than assuming all dates have the same meaning.

## Shops and locations

Sources: [shop](../apps/admin/src/domain/shop.ts),
[location](../apps/admin/src/domain/location.ts),
[MongoDB mapping](../apps/admin/src/persistence/mongo-repositories.ts),
and [public reader](../apps/public/src/public-data/public-reader.ts).

### Shop record

| Field | Type | Meaning and exposure |
| --- | --- | --- |
| `id` / `_id` | string | Stable shop ID; public as `id`. |
| `draft` | `ShopDetails` | Editable working details; private. |
| `published` | `ShopDetails \| null` | Published snapshot; `null` means no shop snapshot. Only allowlisted fields are public. |

### Shop details (`draft` or `published`)

| Field | Type | Meaning and exposure |
| --- | --- | --- |
| `name` | string | Nonblank shop name; public. |
| `links` | `ContactLinks \| null` | Shared website and other links; public. |
| `sources` | `SourceReference[] \| null` | Sources for `name` and/or `links`; private, including in the stored snapshot. |
| `photos?` | `ShopPhoto[]` | Photo references and variants; public when published. An absent property means no photos for compatibility with older records. |
| `logoPhotoId?` | string | ID of the photo selected as the shop logo; public. When set, it must reference an attached photo. |

### Location record

| Field | Type | Meaning and exposure |
| --- | --- | --- |
| `id` / `_id` | string | Stable location ID; public as `id`. |
| `shopId` | string | ID of the owning shop; public. |
| `draft` | `LocationDetails` | Editable working details; private. |
| `published` | `LocationDetails \| null` | Published snapshot; `null` means the location is unpublished. Only allowlisted fields are public. |

A shop appears in public reads only if it and at least one of its locations
have published snapshots. A retained shop snapshot alone is not public
visibility.

### Location details (`draft` or `published`)

All fields in this table except `sources` are eligible for the public
projection when published. A nullable field can be returned as `null`.

| Field | Type | Meaning |
| --- | --- | --- |
| `regionId`, `cityId` | string | Explicit geographic IDs; the city belongs to the region relationship, not to a display label. |
| `neighborhoodId` | string \| null | Curated neighborhood or community label ID, if assigned. |
| `type` | enum | `cafe`, `bakery`, `mobile coffee`, or `coffee roaster`. The type/format distinction is open in [#124](https://github.com/broffis/clt-coffee-map/issues/124). |
| `coordinates` | object \| null | `latitude` and `longitude` numbers; valid ranges are -90 to 90 and -180 to 180, respectively. |
| `address` | object \| null | `streetLine1`, `streetLine2`, and `postalCode` are each string or `null`; a non-null address has at least one value. |
| `links` | `ContactLinks \| null` | Location website and other links. |
| `hoursInfoUrl` | string \| null | HTTPS link to hours information; separate from a structured regular schedule. |
| `regularHours` | `RegularHours \| null` | Sourced weekly schedule, described below. |
| `roasters` | string[] \| null | Recorded coffee roasters. |
| `coffeeOptions` | enum[] \| null | `espresso`, `drip`, `pour-over`, `cold brew`, and/or `milk drinks`. |
| `nonCoffeeDrinks` | boolean \| null | Recorded availability; `null` is unknown, not `false`. |
| `food` | enum[] \| null | `baked goods`, `sandwiches`, `full menu`, `breakfast items`, and/or `salads`. |
| `sources` | `SourceReference[] \| null` | Field-level source information; private, including in the stored snapshot. |

For `roasters`, `coffeeOptions`, and `food`, `null` represents unknown or
unrecorded information; an empty array is a separate value. Entries must be
unique and nonblank. Do not populate an empty array as a claim of absence
without evidence.

### Shared structures

| Structure / field | Type | Meaning |
| --- | --- | --- |
| `ContactLinks.website` | string \| null | HTTPS website URL. |
| `ContactLinks.other` | `{ label: string, url: string }[]` | Labeled HTTPS links; labels must be unique. |
| `ShopPhoto.id` | string | Photo ID, distinct from shop and location IDs. |
| `ShopPhoto.alt` | string | Nonblank alternative text for the photo. |
| `ShopPhoto.variants` | `ShopPhotoVariant[]` | One or more stored image variants. |
| `ShopPhotoVariant.width`, `height` | number | Positive whole-number dimensions in pixels; widths are unique within a photo. |
| `ShopPhotoVariant.key` | string | Object-storage key derived from the photo ID and variant width; not image bytes. |

Photo details are defined in [photo.ts](../apps/admin/src/domain/photo.ts);
link validation is in [links.ts](../apps/admin/src/domain/links.ts).

### Regular hours

Source: [hours.ts](../apps/admin/src/domain/hours.ts). The structured
schedule, including its source URL and verification date, is eligible for
the public projection when published.

| Field | Type | Meaning |
| --- | --- | --- |
| `timeZone` | string | Valid time-zone identifier for the local schedule. |
| `days` | object | `monday` through `sunday`, each a `DayHours` value. |
| `days.<day>.status` | enum | `unknown`, `closed`, or `open`; unknown and closed are distinct. |
| `days.<day>.periods` | period[] | Present for an open day; at least one opening period. |
| `periods[].opensAt`, `closesAt` | string | Local 24-hour times in `HH:MM` format. |
| `periods[].closesNextDay` | boolean | Whether closing occurs the day after opening. |
| `source.url` | string | HTTPS source for the hours. |
| `source.verifiedOn` | date string | Date the schedule was verified; not a live-status indicator. |

Periods cannot overlap. Existing split and overnight periods are preserved,
but the current editor does not offer controls to add them. The public UI
does not yet display regular hours; see the
[README](../README.md#dependencies-and-environments).

### Source reference

Source: [sources.ts](../apps/admin/src/domain/sources.ts). These references
are private in the shop/location public projection. Regular hours have their
own public-eligible `source` structure as described above.

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | string | Nonblank source name. |
| `url` | string \| null | HTTPS source URL, when recorded. |
| `recordId` | string \| null | Referenced source record identifier. |
| `release` | string \| null | Source release label. |
| `license` | string \| null | Recorded license information; not proof of compliance. |
| `verifiedOn` | date string \| null | Date the source information was verified. |
| `fields` | string[] | Nonempty, unique list of fields this reference supports; allowed names depend on shop or location. |
| `providerRecordId?` | string | Additional provider-side record identifier. |
| `sourceProperty?` | string | Source property associated with the reference. |
| `sourceUpdatedAt?`, `sourceVersion?` | string | Provider update/version metadata when recorded. |
| `verificationStatus?`, `verificationNote?` | string | Recorded review status or note; not an independent verification guarantee. |
| `attribution?` | string | Recorded attribution text. |

## Private review records

### Verification event

Source: [verification repository](../apps/admin/src/persistence/verification-mongo.ts).
Events are private append-only confirmations, not updates to source
references or publication state.

| Field | Type | Meaning |
| --- | --- | --- |
| `_id` | string | Event ID. |
| `kind` | `shop-open` \| `location` | Kind of confirmation. |
| `shopId` | string | Shop being confirmed. |
| `name` | string | Reviewed shop name; `shop-open` events only. |
| `locationId`, `cityId` | string | Reviewed location and city IDs; `location` events only. |
| `address`, `coordinates` | object | Reviewed location values; `location` events only. |
| `basis` | `personal knowledge` | Recorded basis for these confirmations. |
| `verifiedOn` | date string | Date the reviewer says the check occurred. |
| `recordedAt` | timestamp string | When the event was recorded, which can differ from `verifiedOn`. |
| `reviewerId` | string | Authenticated reviewer's user ID. |

### Shop candidate

Source: [candidates.ts](../apps/admin/src/domain/candidates.ts). Candidates
are private review data in `shopCandidates`, not published shops.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` / `_id` | string | Candidate ID. |
| `source` | `overture` | Currently modeled candidate provider. |
| `sourceRecordId`, `release` | string | Provider record identifier and source release. |
| `name` | string | Candidate name. |
| `type` | location type \| null | Proposed primary type, if known. |
| `address` | object \| null | Candidate `streetLine1`, `city`, and `postalCode`, each string or `null`. |
| `coordinates` | object \| null | Candidate latitude and longitude. |
| `website` | string \| null | Candidate HTTPS website. |
| `importedAt` | string | Recorded import time. |
| `status` | `pending` \| `reviewed` \| `dismissed` | Review state. |
| `reviewedBy`, `reviewedAt` | string \| null | Reviewer ID and review time; both null for pending and both present otherwise. |

### Visitor suggestion

Source: [shared suggestion types](../packages/suggestions/src/index.ts).
Stored in `visitorSuggestions`, separate from curated shops; the inbox and
its contact information are private. The admin representation uses `id`
instead of `_id` and serializes dates as strings.

| Field | Type | Meaning |
| --- | --- | --- |
| `_id` | string | Submission ID. |
| `name`, `details`, `email` | string | Suggested shop name, visitor's message, and contact email; required. |
| `address`, `link` | string \| null | Optional submitted address and HTTPS link. |
| `createdAt` | MongoDB Date | Server-recorded submission time. |
| `reviewedAt` | MongoDB Date \| null | Review time; null before review. |
| `reviewedBy` | string \| null | Reviewer's user ID; null before review. |
| `retained` | boolean | Whether automatic expiration is disabled for this submission. |
| `expiresAt?` | MongoDB Date | TTL eligibility time for an unretained submission, 30 days after creation; absent when retained. Deletion can lag. |

## Private access and operational records

Sources: [access model](../apps/admin/src/domain/access.ts),
[access mapping](../apps/admin/src/persistence/access-mongo.ts),
[audit mapping](../apps/admin/src/persistence/access-audit-mongo.ts),
[import reservation](../apps/admin/src/imports/reviewed-import-mongo.ts),
and [suggestion rate limit](../apps/public/src/suggestions/suggestion-mongo.ts).
These records are not part of public shop reads.

| Record / field | Type | Meaning |
| --- | --- | --- |
| `adminAccess._id` | string | Clerk user ID; exposed in the domain model as `userId`. |
| `adminAccess.role` | `owner` \| `editor` | Application role; only owners manage access. |
| `adminAccess.status` | `approved` \| `revoked` \| `blocked` | Only approved records grant access; a missing record also denies access. |
| `adminAccess.updatedAt` | timestamp string | Last access-record update time. |
| `adminAccessAudit._id` | string | Audit record identifier. |
| `adminAccessAudit.actorUserId`, `targetUserId` | string | User IDs for the actor and affected account. |
| `adminAccessAudit.action` | enum | `bootstrap-owner`, `approve`, `revoke`, `block`, or `restore`. |
| `adminAccessAudit.occurredAt` | timestamp string | When the action was recorded. |
| `importBatches._id` | string | Fixed initial-import reservation ID `initial-curated-import`. |
| `importBatches.createdAt` | MongoDB Date | Reservation creation time. |
| `suggestionRateLimits._id` | string | HMAC-derived client identity, not a raw IP address. |
| `suggestionRateLimits.attempts` | MongoDB Date[] | Recent submission-attempt times used for rate limiting. |
| `suggestionRateLimits.expiresAt` | MongoDB Date | TTL eligibility time for the rate-limit record. |
