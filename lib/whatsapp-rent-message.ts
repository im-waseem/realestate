export type RentalShareProperty = {
  title: string;
  intent: string;
  price: number;
  beds: number;
  area: number;
  locality: string;
  city: string;
  security_deposit: number;
  maintenance_fee: number;
  available_from: string | null;
};

function cleanLine(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function rupees(value: number) {
  return `₹${Math.max(0, Number(value) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function buildWhatsAppRentMessage(customerName: string, agencyName: string, property: RentalShareProperty) {
  const location = [cleanLine(property.locality), cleanLine(property.city)].filter(Boolean).join(", ");
  const available = property.available_from
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(`${property.available_from}T00:00:00`))
    : "Please ask us";
  const agreement = property.intent === "lease" ? "Lease details" : "Rental details";
  return [
    `Hi ${cleanLine(customerName) || "there"}, here are ${agreement.toLowerCase()} from ${cleanLine(agencyName) || "our agency"}:`,
    "",
    cleanLine(property.title),
    `${property.intent === "lease" ? "Lease amount" : "Monthly rent"}: ${rupees(property.price)}${property.intent === "lease" ? "" : " / month"}`,
    `Location: ${location}`,
    `${property.beds} bedrooms · ${Number(property.area).toLocaleString("en-IN")} sq ft`,
    ...(property.security_deposit > 0 ? [`Security deposit: ${rupees(property.security_deposit)}`] : []),
    ...(property.maintenance_fee > 0 ? [`Monthly maintenance: ${rupees(property.maintenance_fee)}`] : []),
    `Available from: ${available}`,
    "",
    "Reply here if you would like to arrange a visit or ask a question.",
  ].join("\n");
}
