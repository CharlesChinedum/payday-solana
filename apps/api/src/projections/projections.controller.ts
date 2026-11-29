import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { type Json, toJson } from "../common/serialize.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { ProjectionsService } from "./projections.service.js";
import { addressParamSchema, type EventsQuery, eventsQuerySchema } from "./schemas.js";

const addressPipe = new ZodValidationPipe(addressParamSchema);
const eventsQueryPipe = new ZodValidationPipe(eventsQuerySchema);

@Controller("organizations")
export class OrganizationsController {
  constructor(private readonly projections: ProjectionsService) {}

  @Get(":address")
  async organization(@Param("address", addressPipe) address: string): Promise<Json> {
    const organization = await this.projections.findOrganization(address);
    if (!organization) throw new NotFoundException("Organization not indexed");
    return toJson(organization);
  }

  @Get(":address/streams")
  async streams(@Param("address", addressPipe) address: string): Promise<Json> {
    return toJson({ streams: await this.projections.findStreams({ organization: address }) });
  }

  @Get(":address/events")
  async events(
    @Param("address", addressPipe) address: string,
    @Query(eventsQueryPipe) query: EventsQuery,
  ): Promise<Json> {
    return toJson(await this.projections.findEvents({ organization: address }, query));
  }
}

@Controller("employees")
export class EmployeesController {
  constructor(private readonly projections: ProjectionsService) {}

  @Get(":wallet/streams")
  async streams(@Param("wallet", addressPipe) wallet: string): Promise<Json> {
    return toJson({ streams: await this.projections.findStreams({ employee: wallet }) });
  }

  @Get(":wallet/events")
  async events(
    @Param("wallet", addressPipe) wallet: string,
    @Query(eventsQueryPipe) query: EventsQuery,
  ): Promise<Json> {
    return toJson(await this.projections.findEvents({ employee: wallet }, query));
  }
}
