// Starting data for the match, from the WhatsApp announcement.
// The scorer can change squads and overs in the app; this is only used the first time.

const daxers = [
  ['Dax Patel', 'C'],
  ['Satish Thummar', 'VC'],
  ['Faisal'],
  ['Nirav Bhadani'],
  ['Nikunj Devani'],
  ['Jigesh Gohil'],
  ['Ashish Kakadiya'],
  ['Nitin Suvagia'],
  ['Jeel Suvagia'],
  ['Nikunj Gajera'],
  ['Izhar Khan'],
  ['Hasti Gondaliya'],
  ['Rinkal Khatri'],
];

const rajus = [
  ['Raj Patel', 'C'],
  ['Jigar Makwana', 'VC'],
  ['Meet Ghadiya'],
  ['Avadh'],
  ['Palash'],
  ['Keneth'],
  ['Rutvik Mohite'],
  ['Dhruv Patel'],
  ['Nisit Patel'],
  ['Mohan Prajapati'],
  ['Kavan Gami'],
  ['Ravi'],
  ['Shivani'],
];

const squad = (list, prefix) =>
  list.map(([name, tag], i) => ({ id: `${prefix}${i + 1}`, name, tag: tag || '' }));

export function seedMatch() {
  return {
    title: 'Softqube Premier League',
    date: 'Saturday, 12 December 2026',
    time: '8:00 AM',
    venue: 'Khodaldham Ground, Nikol',
    map: 'https://maps.app.goo.gl/xmv4impckSxm963v5',
    umpire: 'Divyesh Suvagia',
    overs: 16,
    ppOvers: 4,
    maxBowlerOvers: 4,
    teams: {
      A: { name: 'Dashing Daxers', short: 'DD', dress: 'Black', players: squad(daxers, 'a') },
      B: { name: 'Mighty Rajus', short: 'MR', dress: 'White', players: squad(rajus, 'b') },
    },
    // The overs rule is added by the page from the overs setting, so it stays correct if overs change.
    rules: [
      'Powerplay: first 4 overs. Only 2 fielders outside the 30-yard circle.',
      'Each bowler can bowl a maximum of 4 overs.',
      'No-balls and wides count as 1 extra run. A no-ball gives a free hit on the next delivery.',
      'On a free hit, the batter can only be out run out.',
      'Bowled: if the ball hits the stumps directly and the impact point is below the batter’s chest, the batter is out.',
      'Overthrows count as normal runs.',
      'The umpire’s decision is final.',
    ],
    events: [],
    rev: 0,
    updatedAt: Date.now(),
  };
}
