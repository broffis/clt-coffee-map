# Service provisioning checklist

Use this as a running inventory of environment setup and verification. The
[GitHub Project](https://github.com/users/broffis/projects/1) and linked issues
remain authoritative for work status. Update this checklist as resources are
created or verified; record evidence in the relevant issue without secrets.
An unchecked box means setup or verification remains, not necessarily that
the resource does not exist.

Development and production must have isolated data and credentials. Decide
the Atlas deployment topology and tiers before provisioning; this checklist
does not require a separate cluster per database or authorize paid upgrades.
Use non-production data for development and tests. Do not copy production
visitor contact details into development.

## MongoDB Atlas

| Dev | Prod | Setup or verification |
| --- | --- | --- |
| [ ] | [ ] | Choose and verify environment isolation, tier, network access, costs, and backup/restore strategy. |
| [ ] | [ ] | Provision or verify curated shop/location and access/audit data stores; configure separate least-privilege public read, admin access-read, and editor-write credentials. |
| [x] | [ ] | Provision a private suggestions database, separate from curated data; configure distinct public submission and admin inbox credentials. |
| [x] | [ ] | With writes stopped, provision and verify the suggestion and rate-limit TTL indexes using a temporary setup credential; revoke it afterward. |
| [ ] | [ ] | Verify database permissions, majority-acknowledged submission writes, TTL behavior and monitoring, concurrent rate limiting, backup retention, and recovery using isolated test data. |
| [ ] | [ ] | Establish and verify the initial owner using the guarded bootstrap procedure; document secure recovery without overriding existing access decisions. |

Development Clerk and Atlas were used for the limited owner/access checks
recorded in [README](../README.md#development-verification-2026-11-18).
Development suggestion roles, index definitions, synthetic writes, concurrent
rate limiting, and rate-record TTL deletion were also checked; broader permission,
backup, recovery, and deployment verification remain outstanding. A separate
unintended empty development database requires review before cleanup.
Suggestion setup and its empty-collection guard are documented in
[README](../README.md#private-visitor-suggestions).
Track suggestions in [#56](https://github.com/broffis/clt-coffee-map/issues/56)
and launch verification in [#57](https://github.com/broffis/clt-coffee-map/issues/57).

### Backup planning

The provisional recovery target is at most one week of shop-data changes.
The current preference is to keep the Free cluster and develop portable
encrypted exports to an encrypted external drive, retaining four weekly copies;
no paid Atlas upgrade has been approved. A drive and its encryption, separate
storage and recoverable key have not yet been verified. Four weekly copies
normally span approximately three weeks from the newest to the oldest, not
four full weeks of history. Recovery-time target, backup owner, and restore-test
cadence remain open. Weekly backups alone do not guarantee the recovery target
if backups fail; monitoring and a failure response are also needed.

The recovery inventory includes `shops`, `locations`, `importBatches`,
`adminAccess`, `adminAccessAudit`, and potentially `shopCandidates`. The
separately configured suggestions database contains `visitorSuggestions` and
`suggestionRateLimits`; decide their retention and recovery separately because
suggestions may contain visitor contact details. Private and public photo
objects require a separate media backup and recovery plan. Do not copy
production private records to a test environment.

MongoDB's [Database Tools](https://www.mongodb.com/docs/database-tools/mongodump/)
can export documents, collection metadata, and indexes, but consistency during
writes and destination compatibility require an explicit, tested procedure.
Atlas Free does not support `mongodump --oplog` or `mongorestore --oplogReplay`;
stop all relevant writes while exporting and verify the resulting copy before
relying on it. Atlas database users and roles need a separate recovery plan.
The existing application snapshot covers only shops and locations and its
restore is not atomic; it is not a complete recovery solution.

As documented on 2026-12-08, [Atlas Free cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)
are an optional private preview costing up to $3 per month per cluster, with
daily snapshots and only four retained; availability depends on the account.
Cancelling the subscription or deleting the cluster deletes its snapshots,
so these snapshots are not an independent copy. A separately synchronized
cluster would need retained historical copies, not just a latest-state mirror,
to protect against unnoticed deletions or corruption.
[Flex backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/flex-cluster-backup/)
retain eight daily snapshots. Verify the actual tier, current prices, retention,
restore permissions, and portability before selecting or enabling a service.
Never enable a paid feature without discussing the cost. Track the recovery
procedure and isolated restore rehearsal in [#121](https://github.com/broffis/clt-coffee-map/issues/121).

On 2026-12-08, a disposable Docker container without network access ran MongoDB
8.0.38 and Database Tools 100.20.1. Separate synthetic curated and suggestions
databases were exported with `mongodump` and restored under new names on the
same standalone server using `mongorestore`. All eight synthetic documents,
collection inventories, indexes including a TTL index, shop/location and
access/audit relationships, and unpublished status matched after restoration.
The container and its temporary archives were removed. This was not an Atlas,
permission, encryption, concurrent-write, production-data, media, or recovery
time test. It does not establish an operational backup procedure.

## Clerk

| Dev | Prod | Setup or verification |
| --- | --- | --- |
| [ ] | [ ] | Configure separate Clerk environments and server credentials, invite-only enrollment, email-code sign-in, and allowed admin origins. |
| [ ] | [ ] | Verify email delivery, invitation restrictions, unapproved-user denial, application approval/revocation, and owner recovery; preserve the only owner. |
| [ ] | [ ] | Verify live session revocation and timing, billing eligibility, usage limits, and cost controls before launch. |

Development sign-in and invitation checks were partially exercised on
2026-11-18; live revocation and recovery remain unverified. See
[#93](https://github.com/broffis/clt-coffee-map/issues/93) and
[ADR 0010](decisions/0010-email-code-admin-access.md). Never store credentials,
codes, invitation URLs, or user identifiers in this checklist.

## Tigris photo storage

| Dev | Prod | Setup or verification |
| --- | --- | --- |
| [ ] | [ ] | Provision or verify isolated private upload/draft and public delivery buckets, with appropriately scoped credentials. |
| [ ] | [ ] | Configure the admin server and public photo origin; verify upload, publication, public delivery, deletion/recovery, and Vercel image-processing runtime with test data. |
| [ ] | [ ] | Establish media backups, cost/usage monitoring, and a reviewed cleanup procedure. |

Authenticated read-only bucket checks succeeded for two existing buckets;
environment isolation and write/copy/delete flows remain unverified. Do not
assume those buckets are suitable for both environments. Track remaining work
in [#108](https://github.com/broffis/clt-coffee-map/issues/108).

## Vercel and publication

| Dev | Prod | Setup or verification |
| --- | --- | --- |
| [ ] | [ ] | Configure separate public and admin projects/environments, domains, server-only secrets, and correct admin origin. |
| [ ] | [ ] | Configure and verify the public regeneration hook and publication/cache freshness; keep public discovery statically hostable. |
| [ ] | [ ] | Configure the suggestion HMAC secret and trusted proxy only after verifying Vercel's client-IP behavior; test failure modes and deployment boundaries. |
| [ ] | [ ] | Verify deployment, published-only output, private-data isolation, monitoring, recovery, and critical browser/accessibility flows. |

See [#96](https://github.com/broffis/clt-coffee-map/issues/96),
[#57](https://github.com/broffis/clt-coffee-map/issues/57), and
[ADR 0006](decisions/0006-vercel-prerendered-hosting.md).

## Stadia Maps and GitHub

| Dev | Prod | Setup or verification |
| --- | --- | --- |
| [ ] | [ ] | Verify Stadia eligibility, authentication/domain restrictions, tile style, attribution, usage limits, and fallback behavior. |
| [ ] | [ ] | Verify GitHub CI, release App authentication, and required-check/review enforcement appropriate to the repository. |

See [ADR 0005](decisions/0005-stadia-map-tiles.md) and
[#50](https://github.com/broffis/clt-coffee-map/issues/50). Recheck pricing and
discuss recurring costs before enabling paid services.
