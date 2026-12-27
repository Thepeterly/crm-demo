// Made-up demo data. Dates are relative to today so the demo never looks stale.
const STAGES = ['New', 'Contacted', 'Viewing', 'Offer', 'Under contract', 'Closed', 'Lost'];
const ODDS = { New: .1, Contacted: .2, Viewing: .4, Offer: .65, 'Under contract': .9, Closed: 1, Lost: 0 };
const ROT_DAYS = { New: 1, Contacted: 4, Viewing: 5, Offer: 3, 'Under contract': 7 };
const SOURCES = ['Website', 'Instagram', 'Referral', 'Zillow', 'Open house'];
const AGENTS = ['Dana Cole', 'Marcus Reed', 'Priya Shah'];
const COMMISSION = .025;
const HOMES = [
  { id: 1, name: '14 Harbour View', area: 'Waterfront', type: 'Apartment', price: 425000, beds: 2, baths: 2, sqft: 1080, status: 'Available', days: 12, hue: 196 },
  { id: 2, name: '8 Maple Court', area: 'Oakridge', type: 'Family house', price: 610000, beds: 4, baths: 3, sqft: 2450, status: 'Under offer', days: 31, hue: 28 },
  { id: 3, name: '22 King Street Loft', area: 'Old Town', type: 'Loft', price: 355000, beds: 1, baths: 1, sqft: 860, status: 'Available', days: 5, hue: 262 },
  { id: 4, name: 'Willow Farm', area: 'North Fields', type: 'Country home', price: 940000, beds: 5, baths: 4, sqft: 3900, status: 'Available', days: 64, hue: 96 },
  { id: 5, name: '3 Orchard Lane', area: 'Oakridge', type: 'Townhouse', price: 515000, beds: 3, baths: 2, sqft: 1720, status: 'Available', days: 9, hue: 344 },
  { id: 6, name: '41 Beacon Road', area: 'Waterfront', type: 'Penthouse', price: 780000, beds: 3, baths: 3, sqft: 1990, status: 'Available', days: 18, hue: 220 },
];
const TEMPLATES = {
  'First reply': 'Hi {first}, thanks for asking about {home}. Are you free this week for a viewing?',
  'Viewing reminder': 'Hi {first}, a reminder about your viewing at {home}. Reply if you need another time.',
  'After viewing': 'Hi {first}, what did you think of {home}? I can answer questions or show you similar homes.',
  'Check in': 'Hi {first}, are you still looking? A few homes in your budget have come up.',
};
const PLANS = [
  { id: 'speed', name: 'New enquiry: reply fast', when: 'A web enquiry arrives', steps: [['At once', 'Send the "First reply" message'], ['At once', 'Give the lead to the agent with the fewest open leads'], ['Same day', 'Create a call task']] },
  { id: 'after', name: 'After a viewing', when: 'A lead moves to Viewing', steps: [['Next day', 'Create a task to ask for feedback'], ['Day 4', 'Suggest similar homes']] },
  { id: 'cold', name: 'Win back quiet leads', when: 'No contact for 10 days', steps: [['Day 10', 'Send the "Check in" message'], ['Day 17', 'Ask the agent to call']] },
];

const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };

function seed() {
  const names = ['Olivia Grant', 'Noah Bennett', 'Amara Okafor', 'Liam Carter', 'Sofia Alvarez', 'Ethan Brooks', 'Maya Patel', 'James Whitfield', 'Chloe Martin', 'Daniel Kim', 'Grace Turner', 'Henry Walsh', 'Isla Novak', 'Lucas Moreau', 'Zara Ahmed', 'Owen Price', 'Nina Kowalski', 'Theo Ramirez'];
  const stage = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6];
  const quiet = [0, 2, 0, 1, 8, 2, 12, 1, 7, 0, 1, 5, 2, 3, 4, 9, 13, 11];
  const people = names.map((name, i) => {
    const home = HOMES[i % HOMES.length], first = name.split(' ')[0], s = STAGES[stage[i]];
    const q = quiet[i], events = [{ day: addDays(i > 2 ? -Math.min(13, q + 6 + i % 4) : -q), type: 'enquiry', dir: 'in', text: `Is ${home.name} still available?` }];
    if (i > 2) {
      events.push({ day: addDays(-Math.min(12, q + 4)), type: 'email', dir: 'out', text: `Hi ${first}, yes it is. When would you like to see it?` });
      events.push({ day: addDays(-q - (i % 2)), type: i % 3 ? 'call' : 'text', dir: i % 2 ? 'in' : 'out', text: i % 3 ? 'Spoke about timing and budget. Mortgage agreement in progress.' : 'Saturday morning works for me.' });
    }
    return {
      id: i + 1, name, email: `${name.toLowerCase().replace(' ', '.')}@example.com`, phone: `(555) 010-${1200 + i * 37}`,
      home: home.id, budget: home.price + (i % 3 - 1) * 25000, beds: home.beds, source: SOURCES[(i * 3) % 5], agent: AGENTS[i % 3], stage: s,
      events, unread: i < 3,
    };
  });
  const tasks = [[1, 'Call about the enquiry', 0], [2, 'Call about the enquiry', -1], [4, 'Send floor plan', 0], [5, 'Chase mortgage agreement', -2], [8, 'Confirm viewing time', 0], [11, 'Present the offer to the seller', 0], [13, 'Book the survey', 1], [9, 'Send similar homes', 3]]
    .map(([person, text, d], i) => ({ id: i + 1, person, text, day: addDays(d), done: false }));
  const visits = [[8, 1, '10:00'], [9, 0, '15:00'], [10, 0, '17:30'], [7, 2, '11:00'], [1, 3, '09:30'], [15, 4, '14:00'], [5, 5, '12:00']]
    .map(([person, d, time], i) => ({ id: i + 1, person, day: addDays(d), time }));
  return { people, tasks, visits, plans: { speed: true, after: true, cold: false }, log: [] };
}
