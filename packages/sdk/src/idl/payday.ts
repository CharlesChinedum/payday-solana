/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/payday.json`.
 */
export type Payday = {
  "address": "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
  "metadata": {
    "name": "payday",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Payday: continuous payroll on Solana"
  },
  "instructions": [
    {
      "name": "createOrganization",
      "discriminator": [
        60,
        173,
        177,
        39,
        122,
        23,
        68,
        185
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "platformConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "organization",
          "docs": [
            "Seeded by the creator, who is the first authority (ADR-0004)."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "arg",
                "path": "organizationId"
              }
            ]
          }
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "organization"
              }
            ]
          }
        },
        {
          "name": "vault",
          "docs": [
            "`init_if_needed` because anyone can create an ATA for any owner: plain `init` would let a",
            "front-runner block this organisation ID (threat T-26). The ATA address fixes owner and",
            "mint, and only the PDA owner could set a delegate or close authority, so a pre-existing",
            "vault is equivalent to a fresh one."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "usdcMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "organizationId",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createStream",
      "discriminator": [
        71,
        188,
        111,
        127,
        108,
        40,
        229,
        158
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "platformConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "organization",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "organization.creator",
                "account": "organization"
              },
              {
                "kind": "account",
                "path": "organization.organization_id",
                "account": "organization"
              }
            ]
          }
        },
        {
          "name": "stream",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  114,
                  101,
                  97,
                  109
                ]
              },
              {
                "kind": "account",
                "path": "organization"
              },
              {
                "kind": "account",
                "path": "organization.next_stream_id",
                "account": "organization"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "employee",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "fundTranche",
      "discriminator": [
        235,
        63,
        170,
        15,
        101,
        90,
        189,
        90
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "platformConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "organization",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "organization.creator",
                "account": "organization"
              },
              {
                "kind": "account",
                "path": "organization.organization_id",
                "account": "organization"
              }
            ]
          },
          "relations": [
            "stream"
          ]
        },
        {
          "name": "stream",
          "docs": [
            "The seeds bind the stream to this organisation; `has_one` repeats it from the stored field."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  114,
                  101,
                  97,
                  109
                ]
              },
              {
                "kind": "account",
                "path": "organization"
              },
              {
                "kind": "account",
                "path": "stream.stream_id",
                "account": "stream"
              }
            ]
          }
        },
        {
          "name": "tranche",
          "docs": [
            "`init` at the stream's next index: a tranche can never be funded twice (threat T-07)."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  110,
                  99,
                  104,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "stream"
              },
              {
                "kind": "account",
                "path": "stream.next_tranche_index",
                "account": "stream"
              }
            ]
          }
        },
        {
          "name": "source",
          "docs": [
            "Owned by the signing authority, so nobody can fund from an account they only hold a",
            "delegation over, and the vault can never be its own source (threat T-06)."
          ],
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "startTime",
          "type": "i64"
        },
        {
          "name": "endTime",
          "type": "i64"
        }
      ]
    },
    {
      "name": "initializePlatform",
      "discriminator": [
        119,
        201,
        101,
        45,
        75,
        122,
        89,
        3
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "platformConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "program",
          "address": "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi"
        },
        {
          "name": "programData"
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "setPause",
      "discriminator": [
        63,
        32,
        154,
        2,
        56,
        103,
        79,
        45
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "platformConfig"
          ]
        },
        {
          "name": "platformConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "paused",
          "type": "bool"
        }
      ]
    },
    {
      "name": "transferOrganizationAuthority",
      "discriminator": [
        63,
        139,
        42,
        119,
        77,
        128,
        98,
        50
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "newAuthority",
          "signer": true
        },
        {
          "name": "organization",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "organization.creator",
                "account": "organization"
              },
              {
                "kind": "account",
                "path": "organization.organization_id",
                "account": "organization"
              }
            ]
          }
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": []
    },
    {
      "name": "updateOrganizationStatus",
      "discriminator": [
        166,
        156,
        60,
        217,
        88,
        48,
        218,
        34
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "organization",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "organization.creator",
                "account": "organization"
              },
              {
                "kind": "account",
                "path": "organization.organization_id",
                "account": "organization"
              }
            ]
          }
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "withdraw",
      "discriminator": [
        183,
        18,
        70,
        156,
        148,
        109,
        161,
        34
      ],
      "accounts": [
        {
          "name": "employee",
          "signer": true,
          "relations": [
            "stream",
            "tranche"
          ]
        },
        {
          "name": "platformConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  108,
                  97,
                  116,
                  102,
                  111,
                  114,
                  109,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "organization",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  103,
                  97,
                  110,
                  105,
                  122,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "organization.creator",
                "account": "organization"
              },
              {
                "kind": "account",
                "path": "organization.organization_id",
                "account": "organization"
              }
            ]
          },
          "relations": [
            "stream",
            "tranche"
          ]
        },
        {
          "name": "stream",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  114,
                  101,
                  97,
                  109
                ]
              },
              {
                "kind": "account",
                "path": "organization"
              },
              {
                "kind": "account",
                "path": "stream.stream_id",
                "account": "stream"
              }
            ]
          },
          "relations": [
            "tranche"
          ]
        },
        {
          "name": "tranche",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  110,
                  99,
                  104,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "stream"
              },
              {
                "kind": "account",
                "path": "tranche.tranche_index",
                "account": "tranche"
              }
            ]
          }
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "organization"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "organization"
          ]
        },
        {
          "name": "destination",
          "docs": [
            "Any USDC account the employee owns; its ATA in practice. Never the vault, whose owner is",
            "the vault authority."
          ],
          "writable": true
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "organization",
      "discriminator": [
        145,
        38,
        152,
        251,
        91,
        57,
        118,
        160
      ]
    },
    {
      "name": "platformConfig",
      "discriminator": [
        160,
        78,
        128,
        0,
        248,
        83,
        230,
        160
      ]
    },
    {
      "name": "stream",
      "discriminator": [
        166,
        224,
        59,
        4,
        202,
        10,
        186,
        83
      ]
    },
    {
      "name": "tranche",
      "discriminator": [
        58,
        171,
        37,
        93,
        206,
        204,
        41,
        22
      ]
    }
  ],
  "events": [
    {
      "name": "organizationAuthorityTransferred",
      "discriminator": [
        49,
        234,
        6,
        123,
        189,
        42,
        114,
        166
      ]
    },
    {
      "name": "organizationCreated",
      "discriminator": [
        50,
        45,
        35,
        29,
        215,
        59,
        22,
        185
      ]
    },
    {
      "name": "organizationStatusChanged",
      "discriminator": [
        196,
        113,
        51,
        140,
        123,
        217,
        46,
        77
      ]
    },
    {
      "name": "platformPauseChanged",
      "discriminator": [
        94,
        247,
        48,
        103,
        172,
        175,
        40,
        95
      ]
    },
    {
      "name": "refundCompleted",
      "discriminator": [
        9,
        190,
        224,
        211,
        171,
        92,
        167,
        108
      ]
    },
    {
      "name": "streamCancelled",
      "discriminator": [
        91,
        215,
        29,
        237,
        194,
        6,
        184,
        92
      ]
    },
    {
      "name": "streamCreated",
      "discriminator": [
        93,
        150,
        91,
        15,
        166,
        8,
        251,
        166
      ]
    },
    {
      "name": "trancheCancelled",
      "discriminator": [
        45,
        179,
        151,
        109,
        241,
        228,
        246,
        35
      ]
    },
    {
      "name": "trancheFunded",
      "discriminator": [
        133,
        33,
        60,
        172,
        122,
        11,
        106,
        113
      ]
    },
    {
      "name": "withdrawalCompleted",
      "discriminator": [
        190,
        43,
        125,
        91,
        115,
        50,
        166,
        172
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Signer is not authorised for this action"
    },
    {
      "code": 6001,
      "name": "platformAlreadyInitialized",
      "msg": "Platform is already initialised"
    },
    {
      "code": 6002,
      "name": "platformPaused",
      "msg": "Platform is paused"
    },
    {
      "code": 6003,
      "name": "organizationInactive",
      "msg": "Organisation is inactive"
    },
    {
      "code": 6004,
      "name": "invalidOrganization",
      "msg": "Organisation account does not match"
    },
    {
      "code": 6005,
      "name": "invalidEmployee",
      "msg": "Employee does not match this stream or tranche"
    },
    {
      "code": 6006,
      "name": "invalidStream",
      "msg": "Stream account does not match"
    },
    {
      "code": 6007,
      "name": "invalidTranche",
      "msg": "Tranche account does not match"
    },
    {
      "code": 6008,
      "name": "streamCancelled",
      "msg": "Stream is cancelled"
    },
    {
      "code": 6009,
      "name": "invalidAmount",
      "msg": "Amount must be greater than zero and within limits"
    },
    {
      "code": 6010,
      "name": "invalidDuration",
      "msg": "Tranche duration is invalid"
    },
    {
      "code": 6011,
      "name": "invalidTimestamp",
      "msg": "Timestamp is invalid or outside the allowed window"
    },
    {
      "code": 6012,
      "name": "insufficientVestedBalance",
      "msg": "Amount exceeds the vested, unwithdrawn balance"
    },
    {
      "code": 6013,
      "name": "insufficientVaultBacking",
      "msg": "Vault does not hold enough to back outstanding liabilities"
    },
    {
      "code": 6014,
      "name": "insufficientFunds",
      "msg": "Source account has insufficient funds"
    },
    {
      "code": 6015,
      "name": "invalidMint",
      "msg": "Token mint is not the approved settlement mint"
    },
    {
      "code": 6016,
      "name": "invalidTokenProgram",
      "msg": "Token program is not the approved token program"
    },
    {
      "code": 6017,
      "name": "invalidTokenAccount",
      "msg": "Token account is invalid"
    },
    {
      "code": 6018,
      "name": "trancheAlreadyCancelled",
      "msg": "Tranche is already cancelled"
    },
    {
      "code": 6019,
      "name": "trancheAlreadyRefunded",
      "msg": "Tranche has nothing left to refund"
    },
    {
      "code": 6020,
      "name": "accountingInvariantViolation",
      "msg": "Accounting invariant violated"
    },
    {
      "code": 6021,
      "name": "arithmeticOverflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6022,
      "name": "invalidPda",
      "msg": "Account address does not match its expected PDA"
    },
    {
      "code": 6023,
      "name": "invalidDestination",
      "msg": "Destination token account is invalid"
    },
    {
      "code": 6024,
      "name": "trancheOverlap",
      "msg": "Tranche starts before the previous tranche in this stream ends"
    }
  ],
  "types": [
    {
      "name": "organization",
      "docs": [
        "Seeds: `[\"organization\", creator, organization_id.to_le_bytes()]`.",
        "",
        "`creator` is immutable and seeds the PDA so ownership can move (ADR-0004);",
        "`authority` is the current owner."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "organizationId",
            "type": "u64"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "totalFunded",
            "type": "u64"
          },
          {
            "name": "totalWithdrawn",
            "type": "u64"
          },
          {
            "name": "totalRefunded",
            "type": "u64"
          },
          {
            "name": "nextStreamId",
            "type": "u64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultAuthorityBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "organizationAuthorityTransferred",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "previousAuthority",
            "type": "pubkey"
          },
          {
            "name": "newAuthority",
            "type": "pubkey"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "organizationCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "organizationId",
            "type": "u64"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "organizationStatusChanged",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "platformConfig",
      "docs": [
        "Seeds: `[\"platform_config\"]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "usdcMint",
            "type": "pubkey"
          },
          {
            "name": "tokenProgram",
            "type": "pubkey"
          },
          {
            "name": "paused",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "platformPauseChanged",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "paused",
            "type": "bool"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "refundCompleted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "tranche",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "trancheRefunded",
            "type": "u64"
          },
          {
            "name": "organizationTotalRefunded",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "stream",
      "docs": [
        "Seeds: `[\"stream\", organization, stream_id.to_le_bytes()]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "streamId",
            "type": "u64"
          },
          {
            "name": "nextTrancheIndex",
            "type": "u64"
          },
          {
            "name": "lastTrancheEndTime",
            "docs": [
              "A new tranche must start at or after this; prevents overlapping tranches."
            ],
            "type": "i64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "cancelledAt",
            "type": {
              "option": "i64"
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "streamCancelled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "streamId",
            "type": "u64"
          },
          {
            "name": "cancelledAt",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "streamCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "streamId",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "tranche",
      "docs": [
        "Seeds: `[\"tranche\", stream, tranche_index.to_le_bytes()]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "trancheIndex",
            "type": "u64"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "withdrawn",
            "type": "u64"
          },
          {
            "name": "refunded",
            "type": "u64"
          },
          {
            "name": "startTime",
            "type": "i64"
          },
          {
            "name": "endTime",
            "type": "i64"
          },
          {
            "name": "cancelledAt",
            "type": {
              "option": "i64"
            }
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "trancheCancelled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "tranche",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "vestedAtCancellation",
            "type": "u64"
          },
          {
            "name": "cancelledAt",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "trancheFunded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "tranche",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "trancheIndex",
            "type": "u64"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "startTime",
            "type": "i64"
          },
          {
            "name": "endTime",
            "type": "i64"
          },
          {
            "name": "organizationTotalFunded",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "withdrawalCompleted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organization",
            "type": "pubkey"
          },
          {
            "name": "stream",
            "type": "pubkey"
          },
          {
            "name": "tranche",
            "type": "pubkey"
          },
          {
            "name": "employee",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "trancheWithdrawn",
            "type": "u64"
          },
          {
            "name": "organizationTotalWithdrawn",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "maxTrancheBackdateSeconds",
      "docs": [
        "366 days."
      ],
      "type": "i64",
      "value": "31622400"
    },
    {
      "name": "maxTrancheDurationSeconds",
      "docs": [
        "Four years of 365.25 days."
      ],
      "type": "i64",
      "value": "126230400"
    },
    {
      "name": "maxTrancheStartDelaySeconds",
      "docs": [
        "366 days."
      ],
      "type": "i64",
      "value": "31622400"
    },
    {
      "name": "minTrancheDurationSeconds",
      "docs": [
        "Tranche schedule bounds (ADR-0012). Exported in the IDL so clients do not copy them."
      ],
      "type": "i64",
      "value": "60"
    },
    {
      "name": "organizationSeed",
      "type": "bytes",
      "value": "[111, 114, 103, 97, 110, 105, 122, 97, 116, 105, 111, 110]"
    },
    {
      "name": "platformConfigSeed",
      "type": "bytes",
      "value": "[112, 108, 97, 116, 102, 111, 114, 109, 95, 99, 111, 110, 102, 105, 103]"
    },
    {
      "name": "streamSeed",
      "type": "bytes",
      "value": "[115, 116, 114, 101, 97, 109]"
    },
    {
      "name": "trancheSeed",
      "type": "bytes",
      "value": "[116, 114, 97, 110, 99, 104, 101]"
    },
    {
      "name": "usdcDecimals",
      "docs": [
        "USDC has six decimals; the program refuses a mint with any other precision."
      ],
      "type": "u8",
      "value": "6"
    },
    {
      "name": "vaultAuthoritySeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116, 95, 97, 117, 116, 104, 111, 114, 105, 116, 121]"
    }
  ]
};
