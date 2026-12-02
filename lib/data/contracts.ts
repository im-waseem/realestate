import type { DemoAgencyProfile, DemoEnquiry, DemoProperty, DemoTeamMember, DemoWorkspaceData } from "@/lib/demo/types";

export type CrudRepository<T extends { id: string }> = {
  list(): Promise<T[]>;
  create(value: Omit<T, "id"> & { id?: string }): Promise<T>;
  update(id: string, value: Partial<T>): Promise<T | undefined>;
  delete(id: string): Promise<void>;
};

export type RealtyRepository = {
  loadWorkspace(): Promise<DemoWorkspaceData>;
  saveWorkspace(value: DemoWorkspaceData): Promise<void>;
  properties: CrudRepository<DemoProperty>;
  agencyProfile: { get(): Promise<DemoAgencyProfile>; update(value: Partial<DemoAgencyProfile>): Promise<DemoAgencyProfile> };
  teamMembers: CrudRepository<DemoTeamMember>;
  enquiries: CrudRepository<DemoEnquiry>;
};
