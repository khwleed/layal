export {}
// Adds (or refreshes) the demo: simulated Taraweeh schedules on 13 real central London masajid on a fixed date (night 15, 21 Feb 2027).
// Run: npm run seed:demo
//
// Non-destructive: only rows marked is_demo are replaced; real masajid, users and attendance are untouched.
// Refuses to run with NODE_ENV=production unless ALLOW_DEMO_SEED=1.
//
// Demo accounts (password ramadan123):
//   imam@demo.test   admin of every simulated masjid
//   bilal@demo.test  imam at every simulated masjid
//   aisha@demo.test  follower who has prayed at five different masajid
const { seedDemo, DEMO_USERS, DEMO_PASSWORD } = await import('../src/server/demo.server')
const { DB_FILE } = await import('../src/server/db.server')

const r = seedDemo()
console.log(`Seeded ${r.masjids} simulated masajid into ${DB_FILE} (demo date 21 Feb 2027, night 15).`)
console.log(`Accounts (password ${DEMO_PASSWORD}): ${Object.values(DEMO_USERS).map((u) => u.email).join(', ')}`)
