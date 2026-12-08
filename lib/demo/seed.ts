import type { DemoWorkspaceData } from "./types";

const images = ["/images/interior.jpg", "/images/architecture.jpg"];

export function createDemoSeed(now = Date.now()): DemoWorkspaceData {
  return {
    version: 1,
    expiresAt: now + 24 * 60 * 60 * 1000,
    agency: {
      id: "demo-agency",
      name: "NammaBhoomi",
      contact: "NammaBhoomi Team",
      email: "demo@nammabhoomi.com",
      phone: "+91 98765 43210",
      whatsapp: "+91 98765 43210",
      website: "https://nammabhoomi.com",
      address: "100 Feet Road, Indiranagar",
      city: "Bengaluru",
      about: "Local property guidance with a personal touch. Helping people find a place to call home across Bengaluru.",
    },
    properties: [
      { id: "demo-property-01", title: "Sunlit 3 BHK Garden Apartment", intent: "Sale", type: "Apartment", price: 18500000, beds: 3, baths: 2, sqft: 1480, locality: "Indiranagar", city: "Bengaluru", status: "Active", description: "A bright family apartment with a private balcony, practical storage and a landscaped shared garden, close to metro access, schools and local shopping.", image: images[0] },
      { id: "demo-property-02", title: "Courtyard Villa with Home Office", intent: "Rent", type: "Villa", price: 95000, beds: 4, baths: 3, sqft: 2650, locality: "Whitefield", city: "Bengaluru", status: "Active", description: "Furnished independent villa with a shaded courtyard and flexible study, near schools and technology parks.", image: images[1] },
      { id: "demo-property-03", title: "Quiet 2 BHK Builder Floor", intent: "Lease", type: "Builder floor", price: 42000, beds: 2, baths: 2, sqft: 1180, locality: "Jayanagar", city: "Bengaluru", status: "Active", description: "Well-maintained upper floor home with natural light, a balcony and convenient access to shops and transit.", image: images[0] },
      { id: "demo-property-04", title: "Modern 2 BHK near the Metro", intent: "Sale", type: "Apartment", price: 12800000, beds: 2, baths: 2, sqft: 1160, locality: "JP Nagar", city: "Bengaluru", status: "Active", description: "Move-in ready apartment with a practical layout, clubhouse access and metro connectivity.", image: images[1] },
      { id: "demo-property-05", title: "Family Home with a Garden", intent: "Sale", type: "Independent house", price: 27500000, beds: 4, baths: 3, sqft: 2400, locality: "Sarjapur Road", city: "Bengaluru", status: "Active", description: "Independent family home on a quiet street with a private garden, covered parking and generous living spaces.", image: images[0] },
      { id: "demo-property-06", title: "Bright 1 BHK City Apartment", intent: "Rent", type: "Apartment", price: 28000, beds: 1, baths: 1, sqft: 680, locality: "HSR Layout", city: "Bengaluru", status: "Active", description: "Well-kept apartment for professionals, close to cafes, offices and daily conveniences.", image: images[1] },
      { id: "demo-property-07", title: "Premium 3 BHK Corner Residence", intent: "Sale", type: "Apartment", price: 22400000, beds: 3, baths: 3, sqft: 1760, locality: "Koramangala", city: "Bengaluru", status: "Active", description: "Corner home with excellent daylight, a large kitchen and a generous balcony in a secure community.", image: images[0] },
      { id: "demo-property-08", title: "Compact Studio for Professionals", intent: "Rent", type: "Studio", price: 22000, beds: 1, baths: 1, sqft: 480, locality: "Marathahalli", city: "Bengaluru", status: "Active", description: "Efficient furnished studio with quick access to the Outer Ring Road and public transport.", image: images[1] },
      { id: "demo-property-09", title: "Elegant 3 BHK Family Apartment", intent: "Sale", type: "Apartment", price: 16800000, beds: 3, baths: 2, sqft: 1520, locality: "Banashankari", city: "Bengaluru", status: "Active", description: "Spacious family home close to parks, schools, local markets and the metro line.", image: images[0] },
      { id: "demo-property-10", title: "Furnished 2 BHK Executive Home", intent: "Rent", type: "Apartment", price: 52000, beds: 2, baths: 2, sqft: 1240, locality: "Bellandur", city: "Bengaluru", status: "Active", description: "Tastefully furnished apartment with security, power backup and easy access to major offices.", image: images[1] },
      { id: "demo-property-11", title: "Spacious Duplex with Terrace", intent: "Sale", type: "Duplex", price: 31500000, beds: 4, baths: 4, sqft: 2900, locality: "Hebbal", city: "Bengaluru", status: "Draft", description: "A contemporary duplex with a private terrace, family lounge and panoramic neighbourhood views.", image: images[0] },
      { id: "demo-property-12", title: "Peaceful 2 BHK near the Park", intent: "Lease", type: "Apartment", price: 36000, beds: 2, baths: 2, sqft: 1050, locality: "Malleshwaram", city: "Bengaluru", status: "Active", description: "Calm residential location, tree-lined streets and a short walk to a neighbourhood park.", image: images[1] },
      { id: "demo-property-13", title: "Contemporary 3 BHK Sky Home", intent: "Sale", type: "Apartment", price: 19800000, beds: 3, baths: 3, sqft: 1690, locality: "Yelahanka", city: "Bengaluru", status: "Active", description: "High-floor residence with open views, a well-planned kitchen and amenities for the whole family.", image: images[0] },
      { id: "demo-property-14", title: "Charming 2 BHK Garden Flat", intent: "Rent", type: "Apartment", price: 34000, beds: 2, baths: 2, sqft: 1100, locality: "Basavanagudi", city: "Bengaluru", status: "Rented", description: "Ground-floor home with a small private sit-out in one of Bengaluru's established neighbourhoods.", image: images[1] },
    ],
    team: [
      { id: "demo-team-01", name: "NammaBhoomi Admin", email: "admin@nammabhoomi.com", role: "Agency admin", phone: "+91 98765 43210", status: "Active" },
      { id: "demo-team-02", name: "Sumaira Khan", email: "sumaira@example.test", role: "Property agent", phone: "+91 98765 43211", status: "Active" },
      { id: "demo-team-03", name: "Arjun Rao", email: "arjun@example.test", role: "Sales agent", phone: "+91 98765 43212", status: "Active" },
      { id: "demo-team-04", name: "Nisha Shetty", email: "nisha@example.test", role: "Property agent", phone: "+91 98765 43213", status: "Away" },
    ],
    enquiries: [
      { id: "demo-enquiry-01", name: "Ananya Rao", phone: "+91 90000 10001", email: "ananya@example.test", property: "Sunlit 3 BHK Garden Apartment", requirements: "Would like to schedule a visit this weekend.", status: "New" },
      { id: "demo-enquiry-02", name: "Rahul Menon", phone: "+91 90000 10002", email: "rahul@example.test", property: "Courtyard Villa with Home Office", requirements: "Looking for a furnished family rental from next month.", status: "Contacted" },
      { id: "demo-enquiry-03", name: "Fatima Noor", phone: "+91 90000 10003", email: "fatima@example.test", property: "Quiet 2 BHK Builder Floor", requirements: "Interested in a long-term lease; prefers a morning viewing.", status: "Visit scheduled" },
      { id: "demo-enquiry-04", name: "Karan Shah", phone: "+91 90000 10004", email: "karan@example.test", property: "Modern 2 BHK near the Metro", requirements: "Checking loan options and possession timeline.", status: "Negotiating" },
      { id: "demo-enquiry-05", name: "Divya Iyer", phone: "+91 90000 10005", email: "divya@example.test", property: "Family Home with a Garden", requirements: "Needs more details about the garden and parking.", status: "New" },
      { id: "demo-enquiry-06", name: "Rohan Das", phone: "+91 90000 10006", email: "rohan@example.test", property: "Bright 1 BHK City Apartment", requirements: "Moving for work and available to visit after 6 PM.", status: "Closed" },
      { id: "demo-enquiry-07", name: "Meera Nair", phone: "+91 90000 10007", email: "meera@example.test", property: "Premium 3 BHK Corner Residence", requirements: "Interested in a resale home in Koramangala.", status: "Contacted" },
      { id: "demo-enquiry-08", name: "Vikram Joshi", phone: "+91 90000 10008", email: "vikram@example.test", property: "Furnished 2 BHK Executive Home", requirements: "Corporate tenant, would like to discuss lease terms.", status: "Visit scheduled" },
      { id: "demo-enquiry-09", name: "Pooja Reddy", phone: "+91 90000 10009", email: "pooja@example.test", property: "Peaceful 2 BHK near the Park", requirements: "Looking for a quiet neighbourhood near family.", status: "Lost" },
    ],
    orders: [
      { id: "demo-order-01", property: "Sunlit 3 BHK Garden Apartment", customer: "Ananya Rao", dealType: "Buy", source: "Website", value: 18500000, commission: 2, status: "Open", date: new Date(now).toISOString().slice(0, 10) },
      { id: "demo-order-02", property: "Courtyard Villa with Home Office", customer: "Rahul Menon", dealType: "Rent", source: "Referral", value: 95000, commission: 5, status: "Closed", date: new Date(now - 86400000 * 8).toISOString().slice(0, 10) },
    ],
    loans: [
      { id: "demo-loan-01", customer: "Karan Shah", property: "Modern 2 BHK near the Metro", loanType: "Home loan", amount: 9500000, bank: "HDFC Bank", status: "Under review", notes: "Income documents received; waiting for property valuation." },
      { id: "demo-loan-02", customer: "Meera Nair", property: "Premium 3 BHK Corner Residence", loanType: "Home loan", amount: 14000000, bank: "State Bank of India", status: "Sanctioned", notes: "Indicative sample record for demo only." },
    ],
    serviceProviders: [
      { id: "demo-service-01", name: "Ravi Electricals", category: "Electrician", phone: "+91 90000 20001", email: "ravi@example.test", serviceArea: "Indiranagar, Domlur", address: "Indiranagar, Bengaluru", notes: "Residential repairs and safety checks.", isActive: true },
      { id: "demo-service-02", name: "Greenline Plumbing", category: "Plumber", phone: "+91 90000 20002", email: "greenline@example.test", serviceArea: "Whitefield, Marathahalli", address: "Whitefield, Bengaluru", notes: "Leak repair and bathroom fittings.", isActive: true },
      { id: "demo-service-03", name: "Fresh Coat Painters", category: "Painter", phone: "+91 90000 20003", email: "paint@example.test", serviceArea: "South Bengaluru", address: "JP Nagar, Bengaluru", notes: "Demo contact. Confirm availability before booking.", isActive: false },
    ],
  };
}
