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

export type DemoOrder = {
  id: string;
  property: string;
  customer: string;
  dealType: "Buy" | "Sell" | "Rent" | "Lease";
  source: "Website" | "Walk-in" | "Referral" | "Agent" | "Other";
  value: number;
  commission: number;
  status: "Open" | "Closed" | "Cancelled";
  date: string;
};

export type DemoLoan = {
  id: string;
  customer: string;
  property: string;
  loanType: string;
  amount: number;
  bank: string;
  status: "Draft" | "Under review" | "Sanctioned" | "Rejected";
  notes: string;
};

export type DemoServiceProvider = {
  id: string;
  name: string;
  category: string;
  phone: string;
  email: string;
  serviceArea: string;
  address: string;
  notes: string;
  isActive: boolean;
};

export type DemoWorkspaceData = {
  version: 1;
  expiresAt: number;
  agency: DemoAgencyProfile;
  properties: DemoProperty[];
  team: DemoTeamMember[];
  enquiries: DemoEnquiry[];
  orders: DemoOrder[];
  loans: DemoLoan[];
  serviceProviders: DemoServiceProvider[];
};
