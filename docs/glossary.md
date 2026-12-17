# Project glossary

This glossary explains how the project uses common product, data, and
technical terms. It is a reference for contributors and administrators, not
a promise that every planned feature is live. The [roadmap](../ROADMAP.md)
sets product scope; the linked documentation and decisions give the details.
Update definitions when those sources or the implementation change.
For record fields, types, and visibility, see the
[data dictionary](data-dictionary.md).

## Directory and geography

**Shop**: A coffee business in the directory. A shop has shared details, such
as its name, links, and photos, and can have multiple locations.

**Location**: A shop's individual place or mobile operation, with its own
geography and other details. A location has a stable ID distinct from its
shop's ID. A mobile business without a fixed location is intended to appear
in the list without a map marker.

**Location type**: The current model's single primary category for a
location: `cafe`, `bakery`, `mobile coffee`, or `coffee roaster`. The
distinction between business type and location format is still under review
in [#124](https://github.com/broffis/clt-coffee-map/issues/124); these labels
do not settle that decision.

**Region**: A geographic relationship used to organize directory content.
A region is not necessarily one city, a tenant, or an authorization
boundary. See [ADR 0012](decisions/0012-region-and-branding-portability.md).

**City**: The municipality associated with a location within a region. A
community or neighborhood display label must not silently change this
relationship.

**Neighborhood label**: A curated discovery label assigned to a location
after administrator review. It can be a town or community label where that
is more useful. It is not necessarily an official boundary or a polygon.
See [ADR 0007](decisions/0007-curated-neighborhood-labels.md).

**Regular hours**: A location's manually maintained usual weekly schedule,
with a time zone, shop-controlled source, and verification date. A day can
be open, closed, or unknown; unknown does not mean closed. Regular hours are
not a guarantee of current or holiday hours.
See [ADR 0008](decisions/0008-manually-maintained-opening-hours.md).

**Candidate**: A potential directory entry from an external source, such as
Overture Places, awaiting administrator review. A candidate is not itself a
published shop.

**Visitor suggestion**: A visitor's proposed shop or correction, submitted
through a separate private inbox. It may contain contact information; review
does not automatically create or publish a shop.
See [private visitor suggestions](../README.md#private-visitor-suggestions).

## Curation and publication

**Draft**: The editable working version of a shop or location. Saving a
draft does not publish its changes.

**Published snapshot**: The saved version of shop or location details used
for public reads, separate from the current draft. Later draft edits do not
change that snapshot until a publication action updates it.

**Publish / republish**: Validate and copy draft details into a published
snapshot. Publishing a location also creates its shop snapshot if needed;
republishing shared shop details updates that shop snapshot. Bulk publish
replaces all shop and location snapshots after validating all drafts.

**Unpublish**: Remove a location's published snapshot so it is no longer
included in public reads. The shop snapshot is retained. Bulk unpublish
clears published location snapshots across the dataset.

**Publicly visible**: Eligible for the public directory because the shop has
a published snapshot and at least one of its locations has a published
snapshot. This database state does not guarantee that a deployed page or
cache has already refreshed.

**Source**: The origin recorded for particular information, such as a
shop-controlled website or a data provider. Source references can record
which fields they support, attribution, license, and verification metadata.

**Provenance**: The recorded origin and history of information, including
whether a value came from an imported source or manual review. Provenance is
not proof that the value is correct or that all license obligations are met.

**Verification**: A human check of a specific fact against available
evidence. A verification date describes when that check happened, not a
promise that the fact remains current.

**Verification confirmation / event**: A private, append-only record of an
approved editor's confirmation of specified shop or location values.
Confirmations record what was reviewed and can become stale; they do not
replace attribution or publish a draft. Confirming that a shop is open does
not verify every location. See
[private verification confirmations](../README.md#private-verification-confirmations).

## Access and technical operations

**Authentication**: Establishing who a user is, such as through a Clerk
email-code session. Signing in or accepting an invitation does not itself
grant private access.

**Authorization**: The server-side decision that an identified user
currently has permission to perform a particular private operation. Access
is denied by default; the owner manages approvals and revocations. See
[ADR 0010](decisions/0010-email-code-admin-access.md).

**Public read / projection**: A read-only view of published shop and location
data, restricted to fields allowed for public use. Drafts, visitor
submissions, and private access records are not public shop data.

**Prerendering**: Generating page HTML ahead of a visitor's request. The
current build prerenders the public homepage and data-licenses page; this
does not mean all shop detail pages are prerendered.

**Public regeneration**: A requested build, deployment, or revalidation to
refresh public output after a publication change. The admin app sends a
webhook event; delivery, deployment behavior, and cache freshness must be
verified separately.

**Bulk publication preview**: The proposed dataset-wide publish or
unpublish operation shown before confirmation, including records hidden by
filters. Confirmation checks the preview against current data, but it does
not lock out other writers. The
[bulk-operation guidance](../README.md#bulk-publication)
describes the required precautions and recovery limits.

**Transaction**: A database operation that commits its included changes
together or aborts them together. Bulk publication's transaction does not
include photo delivery or public regeneration; those can fail after database
changes are saved.

**Photo delivery**: Copying published photo variants from private storage to
public storage for use by the directory. Photo delivery and cleanup have
their own failure and recovery steps; publication alone does not prove that
all photos are available.

**Atlas / Tigris / Clerk**: The selected services for MongoDB databases,
S3-compatible photo storage, and admin authentication, respectively.
Configuration and production verification remain separate from selecting a
service. See the [service provisioning checklist](service-provisioning.md).
