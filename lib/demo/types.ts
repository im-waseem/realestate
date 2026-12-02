export type DemoAgencyProfile = {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  address: string;
  city: string;
  about: string;
};

export type DemoProperty = {
  id: string;
  title: string;
  intent: "Sale" | "Rent" | "Lease";
  type: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  locality: string;
  city: string;
  status: "Active" | "Draft" | "Sold" | "Rented";
  description: string;
  image: string;
};

export type DemoTeamMember = {
  id: string;
  name: string;
  email: string;
  role: "Agency admin" | "Property agent" | "Sales agent";
  phone: string;
  status: "Active" | "Away";
};

export type DemoEnquiry = {
  id: string;
  name: string;
  phone: string;
  email: string;
  property: string;
  requirements: string;
  status: "New" | "Contacted" | "Visit scheduled" | "Negotiating" | "Closed" | "Lost";
};

export type DemoWorkspaceData = {
  version: 1;
  expiresAt: number;
  agency: DemoAgencyProfile;
  properties: DemoProperty[];
  team: DemoTeamMember[];
  enquiries: DemoEnquiry[];
};
