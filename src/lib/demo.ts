// The demo runs on a fixed date so judges and testers always see the same Ramadan night.
// Demo masajid (is_demo = 1) use this date as "today"; real masajid use the real date in their timezone.
export const DEMO_TODAY = '2027-02-21' // night 15 for masajid whose first Taraweeh was 7 Feb 2027
export const DEMO_TIME = '19:30' // early evening, before Taraweeh, so "tonight" is upcoming
export const DEMO_AREA = { name: 'UCL, Bloomsbury', lat: 51.5246, lng: -0.134 }
// Where distances are measured from before someone shares a location or saves an area (real listings are in London).
export const DEFAULT_AREA = { name: 'central London', lat: 51.5246, lng: -0.134 }
// The one simulated masjid everyone can see and follow through the normal flow. It is fictional (no real listing).
export const PUBLIC_DEMO_SLUG = 'al-demo-masjid'
