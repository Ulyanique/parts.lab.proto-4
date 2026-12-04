# One bolt pair v1 — explicit native projections

`profile.json`: one ISO 4017 M10×40 white-zinc steel preset, native parameter/slot
mapping, five matching dimensions, density and selected PBR fields.
`provenance.json`: pinned proto-3 source hashes and CPU dependencies.
`observed-proto3.json`: actual original peer URL/inheritance/parameter/scope API
replay with local input hashes. MIT notice retained in `LICENSE.proto3`.

```sh
npm run standards:bolt-pair
npm run standards:bolt-pair -- --peer-dir out/labs-bolt/proto3
npx vitest run src/interop/__tests__/boltPair.test.ts
npm run test:browser
```

Local mode is offline; peer mode explicitly executes reviewed pinned foreign code
only after hash/dependency checks. No source patch, alias shim or copied parser.
Peer geometry/UI suite was not run. This sandbox's two API implementations do not
constitute independent adoption. Native peer writer drops defaults; dedicated pair
inspector requires explicit grade/finish and rejects its abbreviated output.

[User flow, reproduction, evidence boundaries](../../../docs/labs/BOLT-PAIR.md).
Not a global alloy alias, full geometric/material equivalence, strength certificate,
normative certification, or a replacement for the normal query writer.
