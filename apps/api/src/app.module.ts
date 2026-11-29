import { type DynamicModule, Module } from "@nestjs/common";
import { API_ENV, type ApiEnv } from "./config/env.js";
import { HealthModule } from "./health/health.module.js";
import { IndexerModule } from "./indexer/indexer.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProjectionsModule } from "./projections/projections.module.js";

@Module({})
export class AppModule {
  static forRoot(env: ApiEnv): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [PrismaModule, HealthModule, IndexerModule, ProjectionsModule],
      providers: [{ provide: API_ENV, useValue: env }],
      exports: [API_ENV],
    };
  }
}
