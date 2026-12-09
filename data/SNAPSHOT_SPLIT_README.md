# data/snapshot.json — split into parts

`snapshot.json` (the sealed DefiLlama snapshot, `as_of` 2026-11-14, 9,207
protocols, 9,828,546 bytes) is too large for a single upload through the
available channel, so it is stored here as 15 plain-text parts of at most
700,000 bytes each:

- `snapshot.json.part00` … `snapshot.json.part14`

## Reassemble

```sh
cat snapshot.json.part* > snapshot.json
```

## Verify

The reassembled file must match this SHA-256:

```
480c29c0d281852b4cc9c0f6bd98564deed18000cf6b1f86b0fa22b482c49694
```

Check with:

```sh
sha256sum snapshot.json
```

The parts are a byte-exact split of the original file (no re-encoding, no
re-formatting): concatenating them in numeric order reproduces it exactly.
The snapshot is the input to `main.ts` (`--input /path/to/snapshot.json`);
the board in `board.json` was built from this exact file.
