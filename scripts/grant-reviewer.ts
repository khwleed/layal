// Grant (or revoke with --revoke) the site reviewer role from the server console:
//   npm run grant:reviewer -- someone@example.org
// Reviewer rights are never derived from an email address alone, because signup does not verify email ownership.
import { db } from '../src/server/db.server'

const args = process.argv.slice(2)
const revoke = args.includes('--revoke')
const email = args.find((a) => !a.startsWith('--'))
if (!email) {
  console.error('Usage: npm run grant:reviewer -- <email> [--revoke]')
  process.exit(1)
}
const row = db().prepare('SELECT id, is_demo FROM users WHERE email = ?').get(email) as { id: number; is_demo: number } | undefined
if (!row) {
  console.error('No account with that email. Ask them to sign up first.')
  process.exit(1)
}
if (row.is_demo) {
  console.error('Demo accounts cannot be reviewers.')
  process.exit(1)
}
db().prepare('UPDATE users SET site_role = ? WHERE id = ?').run(revoke ? '' : 'reviewer', row.id)
console.log(revoke ? 'Reviewer role removed.' : 'Reviewer role granted.')
export {}
