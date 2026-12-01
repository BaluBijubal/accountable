"""Made-up names for the sample data: organizations, people, industries, deals and activities.

Every name is invented (SD1). Organization and people's names are combined from these
lists, so even the large data set's 3,000 of each stay unique. None use accented letters,
since SQLite's case-insensitive search only folds A to Z.
"""

# Place-like first words for organization names.
ORG_WORDS = [
    "Alder", "Ashford", "Aspen", "Bayview", "Beacon", "Birchwood", "Bluefin", "Brightwater", "Brookside", "Calder",
    "Cedar", "Clearwater", "Cobalt", "Copperleaf", "Crestline", "Cypress", "Driftwood", "Eastfield", "Elmstead", "Evergreen",
    "Fairhaven", "Fernhill", "Foxglove", "Garnet", "Glenmore", "Granite Peak", "Greystone", "Halden", "Harborview", "Hawthorn",
    "Heathrow", "Highgate", "Hollis", "Ironwood", "Juniper", "Kestrel", "Kingsley", "Lakeside", "Larkspur", "Linden",
    "Lockwood", "Maple Ridge", "Marlow", "Meadowbrook", "Meridian", "Millbrook", "Moorfield", "Northgate", "Oakridge", "Orchard",
    "Ortega", "Palisade", "Pinecrest", "Prairie", "Quarry", "Ravenwood", "Redwood Valley", "Ridgeline", "Riverbend", "Rosewood",
    "Saltmarsh", "Sandstone", "Seabrook", "Silverlake", "Southport", "Stonebridge", "Summit Line", "Sutton", "Tamarack", "Thornbury",
    "Timberline", "Trailhead", "Upland", "Valemont", "Westbrook", "Whitfield", "Willowmere", "Windham", "Wrenfield", "Yarrow",
    "Amberly", "Bellhaven", "Canyon", "Dunmore", "Emberly", "Falcon", "Galloway", "Hartwell", "Islington", "Jasper",
    "Kirkwood", "Lowell", "Mistral", "Newbury", "Oldfield", "Pemberton", "Quinton", "Rockport", "Sterling", "Tidewater",
]

# Industries and the nouns that name a business in each.
INDUSTRIES = {
    "Healthcare": ["Clinics", "Health Partners", "Medical Group", "Family Practice", "Care Centers", "Dental Group"],
    "Logistics": ["Freight", "Logistics", "Couriers", "Transit", "Shipping", "Distribution"],
    "Retail": ["Retail", "Home Goods", "Outfitters", "Market", "Supply Co", "Boutiques"],
    "Manufacturing": ["Manufacturing", "Fabrication", "Foods", "Plastics", "Components", "Machine Works"],
    "Financial services": ["Credit Union", "Insurance", "Accounting", "Capital", "Wealth Partners", "Savings Bank"],
    "Education": ["Schools", "Community College", "Academy", "Learning Trust", "Institute", "Prep School"],
    "Hospitality": ["Hotels", "Hospitality Group", "Resorts", "Inns", "Restaurant Group", "Suites"],
    "Construction": ["Builders", "Construction", "Contractors", "Homes", "Civil Works", "Roofing"],
    "Real estate": ["Property Management", "Realty", "Estates", "Commercial Property", "Land Trust", "Housing"],
    "Professional services": ["Legal", "Architecture", "Consulting", "Engineering", "Design Studio", "Advisors"],
}

ORG_NOTES = [
    "Prefers quarterly invoicing. Procurement signs off on anything over $25,000.",
    "Met at the regional trade show. Interested in replacing three spreadsheets with one system.",
    "Their operations lead runs the evaluation. Finance joins for pricing calls.",
    "Long buying cycle. Wants references from companies of a similar size.",
    "Growing fast: two new sites opening next year.",
    "Security review needed before any contract. They send a questionnaire.",
    "Budget is set each January. Best to have a proposal in by mid-December.",
    "Happy with the pilot. Next step is a wider rollout across teams.",
    "Uses a competitor today and the contract ends in the spring.",
    "Small team, quick decisions. The owner signs everything.",
]

FIRST_NAMES = [
    "Maya", "Priya", "Owen", "Hannah", "Daniel", "Grace", "Tomas", "Elena", "Marcus", "Aisha",
    "Liam", "Sofia", "Noah", "Chloe", "Ethan", "Zara", "Lucas", "Amara", "Julian", "Nora",
    "Caleb", "Leah", "Isaac", "Ruby", "Mateo", "Ivy", "Felix", "Hazel", "Adrian", "Mila",
    "Gabriel", "Iris", "Samuel", "Clara", "Henry", "Naomi", "Oscar", "Alice", "Theo", "Esther",
    "Victor", "Lena", "Rafael", "Jade", "Simon", "Eva", "Wesley", "Freya", "Desmond", "Yara",
    "Kofi", "Mei", "Arjun", "Sana", "Diego", "Anya", "Ravi", "Ines", "Kenji", "Talia",
    "Bruno", "Celia", "Damon", "Fiona", "Gideon", "Helena", "Ivan", "Joanna", "Karl", "Lydia",
    "Mason", "Nadia", "Omar", "Paige", "Quentin", "Rosa", "Stefan", "Tessa", "Umar", "Vera",
    "Wyatt", "Xavier", "Yusuf", "Zoe", "Abigail", "Benedict", "Camila", "Dorian", "Eliza", "Farid",
    "Greta", "Hugo", "Imani", "Jonah", "Keira", "Leon", "Marisol", "Nikhil", "Olive", "Pavel",
    "Rhea", "Silas", "Tamsin", "Uriel", "Violet", "Wade", "Yasmin", "Zane", "Beatrix", "Cyrus",
    "Delia", "Emil", "Flora", "Gavin", "Harriet", "Idris", "Juno", "Kai", "Lorna", "Milo",
]

LAST_NAMES = [
    "Chen", "Raman", "Park", "Brooks", "Weiss", "Okafor", "Ibarra", "Novak", "Hale", "Bennett",
    "Patel", "Moreau", "Kim", "Lindqvist", "Garcia", "Osei", "Fischer", "Nakamura", "Doyle", "Reyes",
    "Sullivan", "Adeyemi", "Kowalski", "Haddad", "Larsen", "Mendes", "Quinn", "Rossi", "Tanaka", "Walsh",
    "Abbott", "Barker", "Castillo", "Dunn", "Ellis", "Foster", "Gupta", "Hughes", "Iyer", "Jensen",
    "Kaur", "Lambert", "Morgan", "Nguyen", "Ortiz", "Price", "Ramirez", "Shah", "Turner", "Underwood",
    "Vance", "Ward", "Young", "Zimmer", "Alvarez", "Banerjee", "Coleman", "Dalton", "Evans", "Ferreira",
    "Grant", "Holloway", "Ingram", "Jacobs", "Keller", "Lowe", "Mercer", "Nash", "Olsen", "Pruitt",
    "Ramsey", "Santos", "Thornton", "Upton", "Vargas", "Whitaker", "Yates", "Ashby", "Bishop", "Carver",
    "Delgado", "Easton", "Fleming", "Gallagher", "Hartley", "Ishikawa", "Jordan", "Kemp", "Lucero", "Malik",
    "Norris", "Odom", "Pearce", "Rowe", "Sato", "Tate", "Vaughn", "Winters", "Achebe", "Bose",
    "Cruz", "Diaz", "Eriksen", "Fong", "Ghosh", "Hayes", "Jovanovic", "Kerr", "Lopez", "Munro",
    "Nolan", "Pike", "Reid", "Sharma", "Tran", "Varga", "Webb", "Xu", "Yilmaz", "Zhou",
]

JOB_TITLES = [
    "Operations Director", "Head of Finance", "Chief Executive", "IT Manager", "Practice Manager",
    "Procurement Lead", "Office Manager", "Head of Operations", "Finance Manager", "Chief Operating Officer",
    "Systems Administrator", "General Manager", "Purchasing Manager", "Head of IT", "Managing Partner",
    "Regional Manager", "Facilities Manager", "Controller", "Project Manager", "Owner",
]

AREA_CODES = ["206", "312", "415", "503", "512", "617", "646", "702", "720", "919"]

# Deal names: (kind, pattern). Subscriptions are $5,000 to $60,000, setup projects $20,000 to $150,000.
SUBSCRIPTION_DEALS = [
    "{org} annual subscription",
    "{org} {seats}-seat subscription",
    "{org} renewal",
    "{org} expansion, {seats} seats",
    "{org} starter subscription",
    "{org} pilot, {seats} seats",
    "{org} team subscription",
]
PROJECT_DEALS = [
    "{org} setup project",
    "{org} onboarding project",
    "{org} rollout",
    "{org} data migration",
    "{org} integration project",
    "{org} reporting setup",
    "{org} multi-site rollout",
]

CALLS = [
    "Walked through pricing for {seats} seats. Wants the proposal by Friday.",
    "Asked for references from two customers in their industry.",
    "Discussed the rollout timeline with the operations team.",
    "Called about renewal terms. Happy to sign for another year.",
    "Went through the security questions with their IT lead.",
    "Quick check-in. The budget is still being finalized.",
    "Demo for the finance team. Good questions about reporting.",
    "Talked through the setup plan and who does what.",
]
EMAILS = [
    "Sent the setup project scope and timeline.",
    "Shared the security overview and data processing terms.",
    "Sent the revised quote with the multi-year discount.",
    "Followed up with the case study they asked for.",
    "Sent the order form for signature.",
    "Shared the onboarding checklist.",
    "Replied with answers to their procurement questions.",
    "Sent a summary of the call and next steps.",
]
NOTES = [
    "Budget approved for the first quarter. Decision expected mid-January.",
    "They're comparing us with two other vendors.",
    "Champion is the operations director. Finance is cautious.",
    "Pilot went well. Usage is up every week.",
    "Contract with their current provider ends in March.",
    "Wants to start small and add seats over the year.",
    "Legal review takes about two weeks on their side.",
    "Asked for a discount in exchange for a case study.",
]
FOLLOW_UPS = [
    "Send the revised quote",
    "Call about renewal terms",
    "Email the onboarding plan",
    "Answer the security questionnaire",
    "Book a demo for the operations team",
    "Chase the signed order form",
    "Confirm the seat count",
    "Send two case studies",
    "Review the contract changes",
    "Agree the start date",
    "Send pricing for more seats",
    "Check in after the pilot",
    "Send figures for the board meeting",
    "Email the rollout timeline",
    "Set up the kickoff call",
    "Share the reference customer list",
]
