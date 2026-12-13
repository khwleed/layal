// Shared, client-safe types for data passed between server functions and pages.
import type { PresetId } from './schedule'
import type { SnapUnit } from './quran'

export type MasjidInfo = {
  id: number
  slug: string
  name: string
  city: string
  address: string
  timezone: string
  taraweehTime: string
  rakaat: number
  witr: number
  ramadanYear: number
  firstNightDate: string
  preset: PresetId
  snap: SnapUnit
  startAyah: number
  lat: number | null
  lng: number | null
  postcode: string
  /** HH:MM, 24h. Empty when unknown. */
  startTime: string
  durationMin: number | null
  sisters: Tri
  sistersNote: string
  wheelchair: Tri
  parking: Tri
  capacity: number | null
  typicalAttendance: number | null
  attendanceBasis: AttendanceBasis
  attendanceNote: string
  attendanceUpdatedAt: string | null
  website: string
  affiliation: string
  listing: 'participating' | 'directory'
  verification: 'unverified' | 'pending' | 'verified'
  verifiedAt: string | null
  infoUpdatedAt: string | null
  scheduleUpdatedAt: string | null
  isDemo: boolean
  sandbox: boolean
}

export type Tri = 'yes' | 'no' | 'unknown'
export type AttendanceBasis = '' | 'masjid-estimate' | 'headcount' | 'historical'
export const ATTENDANCE_BASIS_LABEL: Record<AttendanceBasis, string> = {
  '': 'Source not given',
  'masjid-estimate': 'Estimate provided by the masjid',
  headcount: 'Headcount reported by the masjid',
  historical: 'Typical attendance in previous years, reported by the masjid',
}

export type NightRow = {
  n: number
  plannedEnd: number | null
  actualEnd: number | null
  cancelled: boolean
  rakaat: number | null
  imamName: string | null
  note: string | null
  noteAuthor: string | null
  noteUpdatedAt: string | null
}

export type Announcement = { id: number; body: string; author: string; createdAt: string }
export type Change = { id: number; author: string; summary: string; public: boolean; createdAt: string }

export type Viewer = { id: number; name: string; email: string } | null

export type MasjidView = {
  masjid: MasjidInfo
  nights: NightRow[]
  announcements: Announcement[]
  updates: Change[] // public schedule-change notices
  /** Night number whose Taraweeh is today in the masjid's timezone (may be < 1 or > 30). */
  todayNight: number
  viewer: {
    signedIn: boolean
    role: 'admin' | 'imam' | null
    following: boolean
    attended: number[]
    /** Partial attendance: night -> last ayah heard. */
    partial: Record<number, number>
  }
}

export type MasjidSummary = { slug: string; name: string; city: string; ramadanYear: number }
