# keys/

Local keypairs. Everything here except this file is ignored by git.

- `payday-program-keypair.json`: the program ID keypair. `scripts/program.sh build` copies it to `target/deploy/payday-keypair.json`. Whoever deploys to Devnet must keep this file: losing it means a new program ID.
