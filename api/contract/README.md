# Contracts

Machine-readable contracts this backend serves. Each folder holds an
`openapi.yaml` and its `SHA256SUMS`; the tests fail if they drift apart.

| Contract | Served at | Source |
|---|---|---|
| `internal-commercial/v1` | `/internal/commercial/v1/` | Vendored byte-identical from mikairo-back. OKroot answers `capability_not_supported` for `plans`, `subscriptions` and `payments`. |
| `catalog/v1` | `/api/v1/public/`, `/internal/catalog/v1/` | Adopted from mikairo-back `contract/catalog/v1` 1.1.0. Every internal operation and shared schema is identical; only the description, servers and `PublicParameters` are OKroot's. |

Change a vendored contract upstream first, then copy it here with its checksum.
