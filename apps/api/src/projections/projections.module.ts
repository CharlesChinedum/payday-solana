import { Module } from "@nestjs/common";
import { EmployeesController, OrganizationsController } from "./projections.controller.js";
import { ProjectionsService } from "./projections.service.js";

@Module({
  controllers: [OrganizationsController, EmployeesController],
  providers: [ProjectionsService],
})
export class ProjectionsModule {}
