export const customers = [
  {
    id: 1,
    number: "10001",
    name: "Muster Industrie GmbH",
    street: "Industriestraße 12",
    zip: "67059",
    city: "Ludwigshafen",
    country: "Deutschland",
    phone: "0621 000001",
    email: "info@example.com",
    status: "Aktiv",
    revenue: 125000,
    contacts: [
      {
        name: "Max Mustermann",
        position: "Geschäftsführer",
        email: "max@example.com",
        phone: "0621 000011"
      }
    ]
  },
  {
    id: 2,
    number: "10002",
    name: "Beispiel Automation AG",
    street: "Werkstraße 5",
    zip: "68159",
    city: "Mannheim",
    country: "Deutschland",
    phone: "0621 000002",
    email: "info@example.org",
    status: "Aktiv",
    revenue: 87500,
    contacts: [
      {
        name: "Thomas Beispiel",
        position: "Technischer Leiter",
        email: "thomas@example.org",
        phone: "0621 000022"
      }
    ]
  },
  {
    id: 3,
    number: "10003",
    name: "Demo Maschinenbau GmbH",
    street: "Hauptstraße 20",
    zip: "69115",
    city: "Heidelberg",
    country: "Deutschland",
    phone: "06221 000003",
    email: "info@example.net",
    status: "Interessent",
    revenue: 0,
    contacts: []
  }
];

export const salesData = [
  { month: "Jan", revenue: 42000 },
  { month: "Feb", revenue: 56000 },
  { month: "Mär", revenue: 48000 },
  { month: "Apr", revenue: 71000 },
  { month: "Mai", revenue: 62000 },
  { month: "Jun", revenue: 89000 },
  { month: "Jul", revenue: 76000 },
  { month: "Aug", revenue: 94000 },
  { month: "Sep", revenue: 81000 },
  { month: "Okt", revenue: 105000 },
  { month: "Nov", revenue: 98000 }
];

export const activities = [
  {
    id: 1,
    title: "Kundengespräch dokumentiert",
    customer: "Muster Industrie GmbH",
    date: "26.11.2026"
  },
  {
    id: 2,
    title: "Angebot erstellt",
    customer: "Beispiel Automation AG",
    date: "25.11.2026"
  },
  {
    id: 3,
    title: "Neuer Interessent angelegt",
    customer: "Demo Maschinenbau GmbH",
    date: "24.11.2026"
  }
];
