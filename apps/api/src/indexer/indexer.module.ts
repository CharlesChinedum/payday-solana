import { Module } from "@nestjs/common";
import { API_ENV, type ApiEnv } from "../config/env.js";
import { createIndexerRpc, INDEXER_RPC, IndexerService } from "./indexer.service.js";

@Module({
  providers: [
    {
      provide: INDEXER_RPC,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => createIndexerRpc(env.SOLANA_RPC_URL),
    },
    IndexerService,
  ],
  exports: [IndexerService],
})
export class IndexerModule {}
