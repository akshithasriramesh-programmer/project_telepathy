export interface TimeSlot {
  id: string;
  label: string;
  start: string;
  end: string;
}

export type RoomType = 'Lecture Hall' | 'Computer Lab' | 'Design Studio' | 'Seminar Room' | 'Hardware Lab';
export type AccountType = 'student' | 'staff';

export interface Classroom {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  capacity: number;
  roomType: RoomType;
  equipment: string[];
  description: string;
  imageUrl: string;
  isActive: boolean;
}

export interface Booking {
  id: string;
  classroomId: string;
  date: string;
  slotId: string;
  bookedByUid: string;
  bookedByName: string;
  requesterType: AccountType;
  title: string;
  department: string;
  attendeeCount: number;
  notes: string;
  phoneVerified: boolean;
  verificationRef: string;
  status: 'confirmed';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  department: string;
  role: 'member' | 'admin';
  accountType: AccountType;
  campusId: string;
  academicYearOrTitle: string;
  phoneNumber: string;
  registrationComplete: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export type SecurityEventType =
  | 'registration_completed'
  | 'profile_updated'
  | 'call_verified'
  | 'booking_created'
  | 'booking_updated'
  | 'booking_cancelled';

export interface SecurityEvent {
  id: string;
  userId: string;
  userName: string;
  accountType: AccountType;
  eventType: SecurityEventType;
  summary: string;
  resourceRef: string;
  createdAt: unknown;
}

export interface BookingValidationRequest {
  classroomId: string;
  date: string;
  slotId: string;
  title: string;
  department: string;
  attendeeCount: number;
  notes?: string;
}

export interface BookingValidationResponse {
  valid: boolean;
  errors: Record<string, string>;
  slotKey?: string;
  normalized?: {
    classroomId: string;
    date: string;
    slotId: string;
    title: string;
    department: string;
    attendeeCount: number;
    notes: string;
  };
}

export interface RegistrationValidationRequest {
  accountType: AccountType;
  displayName: string;
  campusId: string;
  department: string;
  academicYearOrTitle: string;
  phoneNumber: string;
}

export interface RegistrationValidationResponse {
  valid: boolean;
  errors: Record<string, string>;
  normalized?: {
    accountType: AccountType;
    displayName: string;
    campusId: string;
    department: string;
    academicYearOrTitle: string;
    phoneNumber: string;
  };
}

export interface CallChallengeResponse {
  challengeId: string;
  maskedPhone: string;
  expiresAt: string;
  resendAfterSeconds: number;
  deliveryMode: 'simulated_preview' | 'provider';
  campusDeskNumber: string;
  previewCode?: string;
}

export interface CallConfirmResponse {
  verified: boolean;
  verificationRef?: string;
  verificationToken?: string;
  error?: string;
  attemptsRemaining?: number;
}

export const FIELD_LIMITS = {
  idMax: 128,
  displayNameMin: 2,
  displayNameMax: 80,
  emailMax: 120,
  departmentMax: 80,
  campusIdMin: 3,
  campusIdMax: 32,
  academicYearOrTitleMax: 60,
  phoneMin: 7,
  phoneMax: 24,
  roomCodeMax: 24,
  roomNameMax: 80,
  buildingMax: 60,
  floorMax: 24,
  roomDescriptionMax: 280,
  imageUrlMax: 240,
  equipmentMaxItems: 8,
  bookingTitleMin: 3,
  bookingTitleMax: 90,
  bookingNotesMax: 300,
  verificationRefMin: 6,
  verificationRefMax: 32,
  eventSummaryMax: 180,
  maxCapacity: 500,
} as const;

export const FIELD_PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  campusId: /^[a-zA-Z0-9\-/]+$/,
  phone: /^\+?[0-9\s\-()]{7,24}$/,
} as const;

export const DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Industrial Design',
  'Mathematics',
  'Business & Economics',
  'Physics',
  'General Administration',
] as const;

export const STUDENT_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'Postgraduate',
] as const;

export const STAFF_DESIGNATIONS = [
  'Professor',
  'Assistant Professor',
  'Lecturer',
  'Lab Coordinator',
  'Research Fellow',
  'Department Administrator',
] as const;

export const SAMPLE_SLOT_IDS = [
  'slot-0800',
  'slot-0900',
  'slot-1000',
  'slot-1100',
  'slot-1200',
  'slot-1300',
  'slot-1400',
  'slot-1500',
  'slot-1600',
  'slot-1700',
] as const;

export const SAMPLE_CLASSROOM_IDS = [
  'hall-a101',
  'lab-b204',
  'studio-c302',
  'room-a105',
  'seminar-d110',
  'lab-b209',
] as const;

export const CAMPUS_DESK_PHONE = '+1-800-555-0199';

export function buildSlotKey(classroomId: string, date: string, slotId: string): string {
  return `${classroomId}__${date}__${slotId}`;
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return '••••';
  const last4 = digits.slice(-4);
  const prefix = phone.trim().startsWith('+') ? '+' : '';
  return `${prefix}•••-•••-${last4}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!FIELD_PATTERNS.date.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
